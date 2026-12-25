import type { FastifyInstance } from 'fastify';
import {
  CustomerReturnCreateSchema,
  daysUntilExpiry,
  getStoreTodayIso,
  ReturnActionSchema,
  SupplierReturnCreateSchema,
} from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { randomId } from '../auth/security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

export function registerExpiryReturnsRoutes(app: FastifyInstance, db: DbInstance): void {
  // Expiry tracking view
  app.get('/api/v1/expiry', async (request) => {
    const auth = requirePermission(request, 'expiry:read');
    const q = request.query as { search?: string; window?: string; supplierId?: string; status?: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);

    const rows = db.raw
      .prepare(`
        SELECT b.*, p.name AS product_name, p.sale_unit, s.name AS supplier_name
        FROM batches b
        JOIN products p ON p.id = b.product_id
        LEFT JOIN suppliers s ON s.id = b.supplier_id
        WHERE b.store_id = ? AND (b.available_qty > 0 OR b.quarantined_qty > 0)
        ORDER BY b.expiry_date ASC
      `)
      .all(auth.storeId) as Array<Record<string, unknown>>;

    const enriched: Array<Record<string, any>> = rows.map((r) => {
      const exp = String(r.expiry_date);
      const daysLeft = daysUntilExpiry(exp, todayIso);
      const rawStatus = String(r.status);
      let expiryStatus: 'expired' | 'quarantined' | 'expiring_soon' | 'within_limit' = 'within_limit';
      if (rawStatus === 'quarantined') expiryStatus = 'quarantined';
      else if (daysLeft <= 0 || rawStatus === 'expired') expiryStatus = 'expired';
      else if (daysLeft <= 30) expiryStatus = 'expiring_soon';

      const stockQty = Number(r.available_qty) + Number(r.quarantined_qty);
      const stockValuePaise = stockQty * Number(r.cost_paise);

      return { ...r, daysLeft, expiryStatus, stockQty, stockValuePaise };
    });

    const expiredBatches = enriched.filter((e) => e.expiryStatus === 'expired' || e.expiryStatus === 'quarantined');
    const d0_30 = enriched.filter((e) => e.daysLeft > 0 && e.daysLeft <= 30 && e.expiryStatus !== 'quarantined');
    const d31_60 = enriched.filter((e) => e.daysLeft > 30 && e.daysLeft <= 60 && e.expiryStatus !== 'quarantined');
    const d61_90 = enriched.filter((e) => e.daysLeft > 60 && e.daysLeft <= 90 && e.expiryStatus !== 'quarantined');
    const timelineTotal = expiredBatches.length + d0_30.length + d31_60.length + d61_90.length;

    const pendingReturnsCount = (
      db.raw.prepare("SELECT COUNT(*) AS cnt FROM supplier_returns WHERE store_id = ? AND status IN ('pending', 'approved', 'sent')")
        .get(auth.storeId) as { cnt: number }
    ).cnt;
    const recoverableValuePaise = (
      db.raw.prepare("SELECT COALESCE(SUM(estimated_value_paise), 0) AS val FROM supplier_returns WHERE store_id = ? AND status IN ('pending', 'approved', 'sent')")
        .get(auth.storeId) as { val: number }
    ).val;

    let filtered = enriched;
    if (q.search?.trim()) {
      const s = q.search.trim().toLowerCase();
      filtered = filtered.filter((e) => String(e.product_name).toLowerCase().includes(s) || String(e.batch_code).toLowerCase().includes(s));
    }
    if (q.supplierId && q.supplierId !== 'all') {
      filtered = filtered.filter((e) => e.supplier_id === q.supplierId);
    }
    if (q.status && q.status !== 'all') {
      filtered = filtered.filter((e) => e.expiryStatus === q.status);
    }
    if (q.window && q.window !== 'all') {
      const w = Number(q.window);
      if (w === 0) filtered = filtered.filter((e) => e.daysLeft <= 0);
      else if (w === 30) filtered = filtered.filter((e) => e.daysLeft <= 30);
      else if (w === 60) filtered = filtered.filter((e) => e.daysLeft <= 60);
      else if (w === 90) filtered = filtered.filter((e) => e.daysLeft <= 90);
    }

    return {
      todayIso,
      kpis: {
        expiring30Batches: d0_30.length,
        expiredBatches: expiredBatches.length,
        pendingReturns: pendingReturnsCount,
        recoverableValuePaise,
      },
      timeline: [
        { label: 'Expired', batches: expiredBatches.length, pct: timelineTotal > 0 ? Math.round((expiredBatches.length * 100) / timelineTotal) : 0, color: '#D8202B' },
        { label: '0 – 30 days', batches: d0_30.length, pct: timelineTotal > 0 ? Math.round((d0_30.length * 100) / timelineTotal) : 0, color: '#EAB308' },
        { label: '31 – 60 days', batches: d31_60.length, pct: timelineTotal > 0 ? Math.round((d31_60.length * 100) / timelineTotal) : 0, color: '#22C55E' },
        { label: '61 – 90 days', batches: d61_90.length, pct: timelineTotal > 0 ? Math.round((d61_90.length * 100) / timelineTotal) : 0, color: '#86EFAC' },
      ],
      items: filtered.slice(0, 100),
    };
  });

  // Quarantine a batch
  app.post('/api/v1/batches/:id/quarantine', async (request) => {
    const auth = requirePermission(request, 'returns:create');
    const { id } = request.params as { id: string };
    const { reason } = (request.body as { reason?: string }) ?? {};
    const now = new Date().toISOString();

    return db.transaction(() => {
      const b = db.raw
        .prepare('SELECT id, product_id, available_qty, quarantined_qty, cost_paise, status FROM batches WHERE id = ? AND store_id = ?')
        .get(id, auth.storeId) as
        | { id: string; product_id: string; available_qty: number; quarantined_qty: number; cost_paise: number; status: string }
        | undefined;
      if (!b) throw new AppError(404, 'NOT_FOUND', 'Batch not found.');
      if (b.status === 'quarantined') throw new AppError(409, 'ALREADY_QUARANTINED', 'Batch is already quarantined.');

      const movedQty = b.available_qty;
      db.raw
        .prepare("UPDATE batches SET available_qty = 0, quarantined_qty = quarantined_qty + ?, status = 'quarantined', updated_at = ? WHERE id = ?")
        .run(movedQty, now, b.id);

      db.raw
        .prepare(`
          INSERT INTO inventory_movements (id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after, unit_cost_paise, source_type, source_id, reason, actor_id, created_at)
          VALUES (?, ?, ?, ?, 'quarantine', ?, 0, ?, 'batch', ?, ?, ?, ?)
        `)
        .run(randomId('mov'), auth.storeId, b.product_id, b.id, -movedQty, b.cost_paise, b.id, reason || 'Quarantined via Expiry & Returns', auth.userId, now);

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'batch.quarantined', entityType: 'batch', entityId: b.id, reason: reason || 'Expired/unsafe lot',
      });
      return { ok: true, quarantinedQty: b.quarantined_qty + movedQty };
    });
  });

  // Supplier Returns
  app.get('/api/v1/returns/supplier', async (request) => {
    const auth = requirePermission(request, 'expiry:read');
    const rows = db.raw
      .prepare(`
        SELECT sr.*, s.name AS supplier_name, p.name AS product_name, b.batch_code, b.expiry_date
        FROM supplier_returns sr
        JOIN suppliers s ON s.id = sr.supplier_id
        JOIN products p ON p.id = sr.product_id
        JOIN batches b ON b.id = sr.batch_id
        WHERE sr.store_id = ?
        ORDER BY sr.created_at DESC LIMIT 100
      `)
      .all(auth.storeId);
    return { returns: rows };
  });

  app.post('/api/v1/returns/supplier', async (request, reply) => {
    const auth = requirePermission(request, 'returns:create');
    const body = SupplierReturnCreateSchema.parse(request.body);
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      const b = db.raw
        .prepare('SELECT id, product_id, available_qty, quarantined_qty, cost_paise FROM batches WHERE id = ? AND store_id = ?')
        .get(body.batchId, auth.storeId) as
        | { id: string; product_id: string; available_qty: number; quarantined_qty: number; cost_paise: number }
        | undefined;
      if (!b) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');
      const totalHeld = b.available_qty + b.quarantined_qty;
      if (body.quantity > totalHeld) {
        throw new AppError(409, 'OVER_RETURN', `Cannot return ${body.quantity} units. Batch holds ${totalHeld} units.`);
      }

      const store = db.raw.prepare('SELECT return_seq FROM stores WHERE id = ?').get(auth.storeId) as { return_seq: number };
      const nextSeq = store.return_seq + 1;
      const returnNumber = `RTN-${nextSeq}`;
      const id = randomId('sret');
      db.raw.prepare('UPDATE stores SET return_seq = ?, updated_at = ? WHERE id = ?').run(nextSeq, now, auth.storeId);

      const estVal = body.quantity * b.cost_paise;
      db.raw
        .prepare(`
          INSERT INTO supplier_returns (
            id, store_id, return_number, supplier_id, batch_id, product_id, quantity,
            estimated_value_paise, credit_amount_paise, credit_note_ref, reason, status, notes, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, 'pending', ?, ?, ?, ?)
        `)
        .run(id, auth.storeId, returnNumber, body.supplierId, b.id, b.product_id, body.quantity, estVal, body.reason, body.notes, auth.userId, now, now);

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'supplier_return.created', entityType: 'supplier_return', entityId: id,
        metadata: { returnNumber, quantity: body.quantity, reason: body.reason },
      });

      return { id, returnNumber, estimatedValuePaise: estVal };
    });

    reply.status(201);
    return result;
  });

  app.post('/api/v1/returns/supplier/:id/actions', async (request) => {
    const { id } = request.params as { id: string };
    const body = ReturnActionSchema.parse(request.body);
    const auth = requirePermission(request, body.action === 'approve' || body.action === 'record_credit' ? 'returns:approve' : 'returns:create');
    const now = new Date().toISOString();

    return db.transaction(() => {
      const sr = db.raw
        .prepare('SELECT * FROM supplier_returns WHERE id = ? AND store_id = ?')
        .get(id, auth.storeId) as Record<string, unknown> | undefined;
      if (!sr) throw new AppError(404, 'NOT_FOUND', 'Supplier return not found.');
      const curStatus = String(sr.status);

      const allowed: Record<string, { from: string[]; to: string }> = {
        approve: { from: ['pending'], to: 'approved' },
        send: { from: ['approved'], to: 'sent' },
        acknowledge: { from: ['sent'], to: 'acknowledged' },
        record_credit: { from: ['acknowledged', 'sent'], to: 'credit_recorded' },
        cancel: { from: ['pending', 'approved'], to: 'cancelled' },
      };
      const rule = allowed[body.action];
      if (!rule || !rule.from.includes(curStatus)) {
        throw new AppError(409, 'INVALID_TRANSITION', `Cannot perform "${body.action}" on a ${curStatus} return.`);
      }

      // Deduct stock exactly once on "send" dispatch
      if (body.action === 'send') {
        const b = db.raw
          .prepare('SELECT id, available_qty, quarantined_qty, cost_paise FROM batches WHERE id = ?')
          .get(String(sr.batch_id)) as { id: string; available_qty: number; quarantined_qty: number; cost_paise: number };
        const qty = Number(sr.quantity);
        if (b.available_qty + b.quarantined_qty < qty) {
          throw new AppError(409, 'INSUFFICIENT_STOCK', 'Batch no longer holds enough stock for dispatch.');
        }
        const takeQuarantined = Math.min(qty, b.quarantined_qty);
        const takeAvail = qty - takeQuarantined;
        db.raw
          .prepare('UPDATE batches SET quarantined_qty = quarantined_qty - ?, available_qty = available_qty - ?, returned_qty = returned_qty + ?, updated_at = ? WHERE id = ?')
          .run(takeQuarantined, takeAvail, qty, now, b.id);
        db.raw
          .prepare(`
            INSERT INTO inventory_movements (id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after, unit_cost_paise, source_type, source_id, reason, actor_id, created_at)
            VALUES (?, ?, ?, ?, 'supplier_return', ?, ?, ?, 'supplier_return', ?, ?, ?, ?)
          `)
          .run(
            randomId('mov'), auth.storeId, String(sr.product_id), b.id, -qty,
            (b.available_qty - takeAvail), b.cost_paise, id, `Dispatched return ${sr.return_number}`, auth.userId, now
          );
      }

      const creditAmount = body.action === 'record_credit' ? Number(sr.estimated_value_paise) : Number(sr.credit_amount_paise);
      db.raw
        .prepare('UPDATE supplier_returns SET status = ?, credit_amount_paise = ?, credit_note_ref = ?, updated_at = ? WHERE id = ?')
        .run(rule.to, creditAmount, body.creditNoteRef || String(sr.credit_note_ref), now, id);

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: `supplier_return.${body.action}`, entityType: 'supplier_return', entityId: id,
        reason: body.notes, metadata: { from: curStatus, to: rule.to },
      });

      return { ok: true, status: rule.to };
    });
  });

  // Customer Returns
  app.get('/api/v1/returns/customer', async (request) => {
    const auth = requirePermission(request, 'expiry:read');
    const rows = db.raw
      .prepare(`
        SELECT cr.*, i.invoice_number, p.name AS product_name, b.batch_code, b.expiry_date,
               COALESCE(c.name, 'Walk-in Customer') AS customer_name
        FROM customer_returns cr
        JOIN invoices i ON i.id = cr.invoice_id
        JOIN products p ON p.id = cr.product_id
        JOIN batches b ON b.id = cr.batch_id
        LEFT JOIN customers c ON c.id = cr.customer_id
        WHERE cr.store_id = ?
        ORDER BY cr.created_at DESC LIMIT 100
      `)
      .all(auth.storeId);
    return { returns: rows };
  });

  app.post('/api/v1/returns/customer', async (request, reply) => {
    const auth = requirePermission(request, 'returns:create');
    const body = CustomerReturnCreateSchema.parse(request.body);
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      const invLine = db.raw
        .prepare(`
          SELECT il.*, i.customer_id, i.invoice_number, i.net_total_paise
          FROM invoice_lines il
          JOIN invoices i ON i.id = il.invoice_id
          WHERE il.id = ? AND il.invoice_id = ? AND i.store_id = ?
        `)
        .get(body.invoiceLineId, body.invoiceId, auth.storeId) as Record<string, unknown> | undefined;
      if (!invLine) throw new AppError(404, 'LINE_NOT_FOUND', 'Original invoice line not found.');

      const maxReturnable = Number(invLine.quantity) - Number(invLine.returned_qty);
      if (body.quantity > maxReturnable) {
        throw new AppError(409, 'OVER_RETURN', `Maximum returnable quantity is ${maxReturnable}.`);
      }

      const unitTotal = Math.round(Number(invLine.total_paise) / Number(invLine.quantity));
      const refundPaise = unitTotal * body.quantity;
      const returnNumber = `CRTN-${Date.now().toString().slice(-5)}`;
      const id = randomId('cret');

      db.raw
        .prepare('UPDATE invoice_lines SET returned_qty = returned_qty + ? WHERE id = ?')
        .run(body.quantity, String(invLine.id));

      // Returned items ALWAYS enter quarantined_qty first (never directly sellable)
      db.raw
        .prepare('UPDATE batches SET quarantined_qty = quarantined_qty + ?, updated_at = ? WHERE id = ?')
        .run(body.quantity, now, String(invLine.batch_id));

      db.raw
        .prepare(`
          INSERT INTO customer_returns (
            id, store_id, return_number, invoice_id, invoice_line_id, customer_id,
            product_id, batch_id, quantity, refund_paise, refund_mode, reason,
            disposition, status, notes, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'quarantined', 'pending', 'Held in quarantine awaiting inspection', ?, ?, ?)
        `)
        .run(
          id, auth.storeId, returnNumber, body.invoiceId, body.invoiceLineId,
          (invLine.customer_id as string | null) ?? null, String(invLine.product_id), String(invLine.batch_id),
          body.quantity, refundPaise, body.refundMode, body.reason, auth.userId, now, now
        );

      db.raw
        .prepare(`
          INSERT INTO inventory_movements (id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after, unit_cost_paise, source_type, source_id, reason, actor_id, created_at)
          VALUES (?, ?, ?, ?, 'customer_return_quarantine', ?, 0, ?, 'customer_return', ?, ?, ?, ?)
        `)
        .run(
          randomId('mov'), auth.storeId, String(invLine.product_id), String(invLine.batch_id),
          body.quantity, Number(invLine.unit_cost_paise_snapshot), id, body.reason, auth.userId, now
        );

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'customer_return.created', entityType: 'customer_return', entityId: id,
        reason: body.reason, metadata: { returnNumber, quantity: body.quantity, refundPaise },
      });

      return { id, returnNumber, refundPaise, disposition: 'quarantined' };
    });

    reply.status(201);
    return result;
  });

  app.post('/api/v1/returns/customer/:id/actions', async (request) => {
    const auth = requirePermission(request, 'returns:restock');
    const { id } = request.params as { id: string };
    const body = ReturnActionSchema.parse(request.body);
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const now = new Date().toISOString();

    return db.transaction(() => {
      const cr = db.raw
        .prepare('SELECT * FROM customer_returns WHERE id = ? AND store_id = ?')
        .get(id, auth.storeId) as Record<string, unknown> | undefined;
      if (!cr) throw new AppError(404, 'NOT_FOUND', 'Customer return not found.');
      if (cr.status !== 'pending' && cr.status !== 'inspected') {
        throw new AppError(409, 'INVALID_TRANSITION', `Cannot perform "${body.action}" on a ${cr.status} customer return.`);
      }

      const b = db.raw
        .prepare('SELECT id, expiry_date, quarantined_qty, available_qty, cost_paise FROM batches WHERE id = ?')
        .get(String(cr.batch_id)) as { id: string; expiry_date: string; quarantined_qty: number; available_qty: number; cost_paise: number };
      const qty = Number(cr.quantity);

      if (body.action === 'restock') {
        if (b.expiry_date <= todayIso) {
          throw new AppError(409, 'CANNOT_RESTOCK_EXPIRED', 'Expired returned medicine cannot be restocked. Please discard.');
        }
        const nextAvail = b.available_qty + qty;
        db.raw
          .prepare("UPDATE batches SET quarantined_qty = MAX(0, quarantined_qty - ?), available_qty = ?, status = 'available', updated_at = ? WHERE id = ?")
          .run(qty, nextAvail, now, b.id);
        db.raw
          .prepare("UPDATE customer_returns SET status = 'restocked', disposition = 'restocked', notes = ?, updated_at = ? WHERE id = ?")
          .run(body.notes || 'Inspected and verified safe to restock', now, id);
        db.raw
          .prepare(`
            INSERT INTO inventory_movements (id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after, unit_cost_paise, source_type, source_id, reason, actor_id, created_at)
            VALUES (?, ?, ?, ?, 'restock_verified', ?, ?, ?, 'customer_return', ?, 'Verified restock', ?, ?)
          `)
          .run(randomId('mov'), auth.storeId, String(cr.product_id), b.id, qty, nextAvail, b.cost_paise, id, auth.userId, now);
        return { ok: true, status: 'restocked' };
      }

      if (body.action === 'discard') {
        db.raw
          .prepare('UPDATE batches SET quarantined_qty = MAX(0, quarantined_qty - ?), updated_at = ? WHERE id = ?')
          .run(qty, now, b.id);
        db.raw
          .prepare("UPDATE customer_returns SET status = 'discarded', disposition = 'discarded', notes = ?, updated_at = ? WHERE id = ?")
          .run(body.notes || 'Discarded after inspection', now, id);
        return { ok: true, status: 'discarded' };
      }

      throw new AppError(400, 'UNSUPPORTED_ACTION', 'Use "restock" or "discard" for customer returns.');
    });
  });
}
