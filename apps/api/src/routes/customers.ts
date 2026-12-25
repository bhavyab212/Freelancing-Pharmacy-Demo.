import type { FastifyInstance } from 'fastify';
import {
  CustomerPaymentSchema,
  CustomerSchema,
  getStoreTodayIso,
  hasPermission,
  maskEmail,
  maskPhone,
  sanitizeFilename,
  toCsv,
} from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { randomId } from '../auth/security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

export function registerCustomerRoutes(app: FastifyInstance, db: DbInstance): void {
  app.get('/api/v1/customers', async (request) => {
    const auth = requirePermission(request, 'customers:read');
    const q = request.query as { search?: string; filter?: string };
    const canUnmask = hasPermission(auth.role, 'customers:unmask');
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const monthStart = `${todayIso.slice(0, 7)}-01`;

    const rows = db.raw
      .prepare(`
        SELECT
          c.*,
          COUNT(DISTINCT i.id) AS visit_count,
          MAX(i.issued_at) AS last_purchase_at,
          COALESCE(SUM(i.net_total_paise), 0) AS total_spent_paise,
          COALESCE(SUM(i.due_paise), 0) AS balance_due_paise
        FROM customers c
        LEFT JOIN invoices i ON i.customer_id = c.id AND i.store_id = c.store_id
        WHERE c.store_id = ? AND c.is_active = 1
        GROUP BY c.id
        ORDER BY last_purchase_at DESC, c.name ASC
      `)
      .all(auth.storeId) as Array<Record<string, unknown>>;

    const newThisMonth = rows.filter((r) => String(r.created_at).slice(0, 10) >= monthStart).length;
    const repeatCustomers = rows.filter((r) => Number(r.visit_count) >= 2).length;
    const outstandingCreditPaise = rows.reduce((acc, r) => acc + Number(r.balance_due_paise ?? 0), 0);

    let filtered = rows;
    if (q.search?.trim()) {
      const s = q.search.trim().toLowerCase();
      filtered = filtered.filter((r) =>
        String(r.name).toLowerCase().includes(s) ||
        String(r.customer_code).toLowerCase().includes(s) ||
        (canUnmask && String(r.phone ?? '').toLowerCase().includes(s))
      );
    }
    if (q.filter === 'repeat') filtered = filtered.filter((r) => Number(r.visit_count) >= 2);
    if (q.filter === 'credit_due') filtered = filtered.filter((r) => Number(r.balance_due_paise) > 0);

    const mapped = filtered.map((r) => ({
      ...r,
      phone: canUnmask ? r.phone : maskPhone(String(r.phone ?? '')),
      email: canUnmask ? r.email : maskEmail(String(r.email ?? '')),
      masked: !canUnmask,
    }));

    return {
      kpis: {
        registeredCustomers: rows.length,
        newThisMonth,
        repeatCustomers,
        outstandingCreditPaise,
      },
      customers: mapped,
    };
  });

  app.get('/api/v1/customers/:id', async (request) => {
    const auth = requirePermission(request, 'customers:read');
    const canUnmask = hasPermission(auth.role, 'customers:unmask');
    const { id } = request.params as { id: string };
    const cust = db.raw
      .prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?')
      .get(id, auth.storeId) as Record<string, unknown> | undefined;
    if (!cust) throw new AppError(404, 'NOT_FOUND', 'Customer not found.');

    const invoices = db.raw
      .prepare(`
        SELECT id, invoice_number, issued_at, net_total_paise, paid_paise, due_paise, payment_mode, status
        FROM invoices WHERE store_id = ? AND customer_id = ?
        ORDER BY issued_at DESC LIMIT 30
      `)
      .all(auth.storeId, id) as Array<Record<string, unknown>>;

    const totalSpentPaise = invoices.reduce((acc, i) => acc + Number(i.net_total_paise ?? 0), 0);
    const outstandingPaise = invoices.reduce((acc, i) => acc + Number(i.due_paise ?? 0), 0);

    return {
      customer: {
        ...cust,
        phone: canUnmask ? cust.phone : maskPhone(String(cust.phone ?? '')),
        email: canUnmask ? cust.email : maskEmail(String(cust.email ?? '')),
        masked: !canUnmask,
        visits: invoices.length,
        totalSpentPaise,
        outstandingPaise,
      },
      invoices,
    };
  });

  app.post('/api/v1/customers', async (request, reply) => {
    const auth = requirePermission(request, 'customers:write');
    const body = CustomerSchema.parse(request.body);
    const id = randomId('cust');
    const code = `C-${Math.floor(2000 + Math.random() * 7999)}`;
    const now = new Date().toISOString();
    db.raw
      .prepare(`
        INSERT INTO customers (id, store_id, customer_code, name, phone, email, address, credit_limit_paise, notes, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `)
      .run(id, auth.storeId, code, body.name.trim(), body.phone.trim(), body.email ?? '', body.address.trim(), body.creditLimitPaise, body.notes.trim(), now, now);

    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'customer.created', entityType: 'customer', entityId: id,
    });
    reply.status(201);
    return { id, customer_code: code, name: body.name };
  });

  app.patch('/api/v1/customers/:id', async (request) => {
    const auth = requirePermission(request, 'customers:write');
    const { id } = request.params as { id: string };
    const body = CustomerSchema.partial().parse(request.body);
    const existing = db.raw.prepare('SELECT id FROM customers WHERE id = ? AND store_id = ?').get(id, auth.storeId);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Customer not found.');

    const updates: string[] = [];
    const params: unknown[] = [];
    if (body.name !== undefined) { updates.push('name = ?'); params.push(body.name.trim()); }
    if (body.phone !== undefined) { updates.push('phone = ?'); params.push(body.phone.trim()); }
    if (body.email !== undefined) { updates.push('email = ?'); params.push(body.email); }
    if (body.address !== undefined) { updates.push('address = ?'); params.push(body.address.trim()); }
    if (body.creditLimitPaise !== undefined) { updates.push('credit_limit_paise = ?'); params.push(body.creditLimitPaise); }
    if (body.notes !== undefined) { updates.push('notes = ?'); params.push(body.notes.trim()); }
    if (updates.length > 0) {
      updates.push('updated_at = ?');
      params.push(new Date().toISOString(), id, auth.storeId);
      db.raw.prepare(`UPDATE customers SET ${updates.join(', ')} WHERE id = ? AND store_id = ?`).run(...(params as string[]));
    }
    return { ok: true };
  });

  // Settle customer credit across oldest due invoices (FIFO allocation)
  app.post('/api/v1/customers/:id/payments', async (request) => {
    const auth = requirePermission(request, 'sales:create');
    const { id } = request.params as { id: string };
    const body = CustomerPaymentSchema.parse(request.body);
    const now = new Date().toISOString();

    return db.transaction(() => {
      const dueInvoices = db.raw
        .prepare('SELECT id, paid_paise, due_paise FROM invoices WHERE store_id = ? AND customer_id = ? AND due_paise > 0 ORDER BY issued_at ASC')
        .all(auth.storeId, id) as Array<{ id: string; paid_paise: number; due_paise: number }>;

      const totalDue = dueInvoices.reduce((acc, i) => acc + i.due_paise, 0);
      if (totalDue <= 0) throw new AppError(409, 'NO_DUE', 'Customer has no outstanding balance.');
      if (body.amountPaise > totalDue) {
        throw new AppError(400, 'OVERPAYMENT', 'Payment exceeds total outstanding credit balance.');
      }

      let remaining = body.amountPaise;
      for (const inv of dueInvoices) {
        if (remaining <= 0) break;
        const apply = Math.min(remaining, inv.due_paise);
        const newPaid = inv.paid_paise + apply;
        const newDue = inv.due_paise - apply;
        const status = newDue === 0 ? 'paid' : 'partial';
        db.raw.prepare('UPDATE invoices SET paid_paise = ?, due_paise = ?, status = ? WHERE id = ?').run(newPaid, newDue, status, inv.id);
        db.raw
          .prepare(`
            INSERT INTO customer_payments (id, store_id, invoice_id, customer_id, amount_paise, payment_mode, reference_no, notes, received_by, received_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(randomId('cpay'), auth.storeId, inv.id, id, apply, body.paymentMode, body.referenceNo, body.notes || 'Credit settlement', auth.userId, now);
        remaining -= apply;
      }

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'customer.credit_settled', entityType: 'customer', entityId: id,
        metadata: { amountPaise: body.amountPaise, remainingDue: totalDue - body.amountPaise },
      });

      return { ok: true, appliedPaise: body.amountPaise, remainingDuePaise: totalDue - body.amountPaise };
    });
  });

  app.get('/api/v1/customers/export', async (request, reply) => {
    const auth = requirePermission(request, 'customers:export');
    const rows = db.raw
      .prepare(`
        SELECT c.customer_code, c.name, c.phone, c.address,
               COUNT(DISTINCT i.id) AS visits,
               COALESCE(SUM(i.net_total_paise), 0) AS total_spent,
               COALESCE(SUM(i.due_paise), 0) AS due
        FROM customers c
        LEFT JOIN invoices i ON i.customer_id = c.id
        WHERE c.store_id = ? AND c.is_active = 1
        GROUP BY c.id
        ORDER BY c.name ASC
      `)
      .all(auth.storeId) as Array<Record<string, unknown>>;

    const csv = toCsv(
      ['Code', 'Name', 'Phone (Masked)', 'Visits', 'Total Spent (INR)', 'Balance Due (INR)'],
      rows.map((r) => [
        r.customer_code,
        r.name,
        maskPhone(String(r.phone ?? '')),
        r.visits,
        (Number(r.total_spent) / 100).toFixed(2),
        (Number(r.due) / 100).toFixed(2),
      ])
    );

    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'customers.exported', entityType: 'customer', reason: 'CSV export',
    });

    const filename = sanitizeFilename('customers-summary.csv');
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return reply.send(csv);
  });
}
