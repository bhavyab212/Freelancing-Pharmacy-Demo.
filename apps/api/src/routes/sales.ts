import type { FastifyInstance } from 'fastify';
import {
  allocateFefo,
  calculateInvoiceLine,
  calculateInvoiceTotals,
  CustomerPaymentSchema,
  getStoreTodayIso,
  hasPermission,
  isBatchExpired,
  SaleDraftSchema,
  SaleFinalizeSchema,
} from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { randomId, sha256Hex } from '../auth/security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

export function registerSalesRoutes(app: FastifyInstance, db: DbInstance): void {
  // KPIs for Sales & Billing header
  app.get('/api/v1/sales/summary', async (request) => {
    const auth = requirePermission(request, 'sales:read');
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const todayRow = db.raw
      .prepare(`
        SELECT COALESCE(SUM(net_total_paise), 0) AS sales_paise, COUNT(*) AS bills
        FROM invoices
        WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') = ?
      `)
      .get(auth.storeId, todayIso) as { sales_paise: number; bills: number };
    const todayItems = (
      db.raw
        .prepare(`
          SELECT COALESCE(SUM(il.quantity - il.returned_qty), 0) AS qty
          FROM invoice_lines il
          JOIN invoices i ON i.id = il.invoice_id
          WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') = ?
        `)
        .get(auth.storeId, todayIso) as { qty: number }
    ).qty;
    const pendingDue = (
      db.raw.prepare('SELECT COALESCE(SUM(due_paise), 0) AS due_paise FROM invoices WHERE store_id = ? AND due_paise > 0')
        .get(auth.storeId) as { due_paise: number }
    ).due_paise;
    const storeRow = db.raw
      .prepare('SELECT invoice_prefix, invoice_seq, default_tax_mode, round_to_rupee FROM stores WHERE id = ?')
      .get(auth.storeId) as { invoice_prefix: string; invoice_seq: number; default_tax_mode: string; round_to_rupee: number };

    return {
      todaySalesPaise: todayRow.sales_paise,
      billsGenerated: todayRow.bills,
      itemsSold: todayItems,
      pendingPaymentsPaise: pendingDue,
      nextInvoiceNumber: `${storeRow.invoice_prefix}-${storeRow.invoice_seq + 1}`,
      defaultTaxMode: storeRow.default_tax_mode,
      roundToRupee: Boolean(storeRow.round_to_rupee),
    };
  });

  // Drafts CRUD
  app.get('/api/v1/sales/drafts', async (request) => {
    const auth = requirePermission(request, 'sales:read');
    const drafts = db.raw
      .prepare('SELECT * FROM sale_drafts WHERE store_id = ? ORDER BY updated_at DESC LIMIT 20')
      .all(auth.storeId) as Array<Record<string, unknown>>;
    return {
      drafts: drafts.map((d) => ({ ...d, lines: JSON.parse(String(d.lines_json ?? '[]')) })),
    };
  });

  app.post('/api/v1/sales/drafts', async (request, reply) => {
    const auth = requirePermission(request, 'sales:create');
    const body = SaleDraftSchema.parse(request.body);
    const now = new Date().toISOString();
    const id = body.id || randomId('drft');

    const existing = db.raw
      .prepare('SELECT id FROM sale_drafts WHERE id = ? AND store_id = ?')
      .get(id, auth.storeId);

    if (existing) {
      db.raw
        .prepare(`
          UPDATE sale_drafts SET customer_id = ?, prescription_ref = ?, tax_mode = ?,
          invoice_discount_paise = ?, payment_mode = ?, notes = ?, lines_json = ?, updated_at = ?
          WHERE id = ? AND store_id = ?
        `)
        .run(
          body.customerId ?? null, body.prescriptionRef, body.taxMode ?? 'exclusive',
          body.invoiceDiscountPaise, body.paymentMode, body.notes, JSON.stringify(body.lines),
          now, id, auth.storeId
        );
    } else {
      db.raw
        .prepare(`
          INSERT INTO sale_drafts (
            id, store_id, customer_id, prescription_ref, tax_mode, invoice_discount_paise,
            payment_mode, notes, lines_json, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id, auth.storeId, body.customerId ?? null, body.prescriptionRef, body.taxMode ?? 'exclusive',
          body.invoiceDiscountPaise, body.paymentMode, body.notes, JSON.stringify(body.lines),
          auth.userId, now, now
        );
      reply.status(201);
    }
    return { id, savedAt: now };
  });

  app.delete('/api/v1/sales/drafts/:id', async (request) => {
    const auth = requirePermission(request, 'sales:create');
    const { id } = request.params as { id: string };
    db.raw.prepare('DELETE FROM sale_drafts WHERE id = ? AND store_id = ?').run(id, auth.storeId);
    return { ok: true };
  });

  // Finalize sale atomically with FEFO, idempotency, strict expiry/quarantine/recall blocking
  app.post('/api/v1/sales/finalize', async (request, reply) => {
    const auth = requirePermission(request, 'sales:create');
    const body = SaleFinalizeSchema.parse(request.body);
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const now = new Date().toISOString();
    const payloadHash = sha256Hex(JSON.stringify({
      customerId: body.customerId ?? null,
      lines: body.lines,
      invoiceDiscountPaise: body.invoiceDiscountPaise,
      paymentMode: body.paymentMode,
      payments: body.payments ?? [],
    }));

    const result = db.transaction(() => {
      // 1. Idempotency check
      const prevInv = db.raw
        .prepare('SELECT id, invoice_number, payload_hash, net_total_paise, paid_paise, due_paise, status FROM invoices WHERE store_id = ? AND idempotency_key = ?')
        .get(auth.storeId, body.idempotencyKey) as
        | { id: string; invoice_number: string; payload_hash: string; net_total_paise: number; paid_paise: number; due_paise: number; status: string }
        | undefined;
      if (prevInv) {
        if (prevInv.payload_hash && prevInv.payload_hash !== payloadHash) {
          throw new AppError(409, 'IDEMPOTENCY_MISMATCH', 'Idempotency key already used with a different sale payload.');
        }
        return { replayed: true, invoiceId: prevInv.id, invoiceNumber: prevInv.invoice_number, netTotalPaise: prevInv.net_total_paise, paidPaise: prevInv.paid_paise, duePaise: prevInv.due_paise, status: prevInv.status };
      }

      // 2. Store config
      const store = db.raw
        .prepare('SELECT invoice_prefix, invoice_seq, default_tax_mode, round_to_rupee, max_cashier_discount_bps, require_rx_approval FROM stores WHERE id = ?')
        .get(auth.storeId) as {
          invoice_prefix: string; invoice_seq: number; default_tax_mode: 'exclusive' | 'inclusive';
          round_to_rupee: number; max_cashier_discount_bps: number; require_rx_approval: number;
        };
      const taxMode = body.taxMode ?? store.default_tax_mode;

      // 3. Validate customer if provided
      let customerName = 'Walk-in Customer';
      let customerCreditLimit = 0;
      let customerCurrentDue = 0;
      if (body.customerId) {
        const cust = db.raw
          .prepare('SELECT id, name, credit_limit_paise, is_active FROM customers WHERE id = ? AND store_id = ?')
          .get(body.customerId, auth.storeId) as { id: string; name: string; credit_limit_paise: number; is_active: number } | undefined;
        if (!cust || cust.is_active !== 1) {
          throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Selected customer not found or inactive.');
        }
        customerName = cust.name;
        customerCreditLimit = cust.credit_limit_paise;
        customerCurrentDue = (
          db.raw.prepare('SELECT COALESCE(SUM(due_paise), 0) AS due FROM invoices WHERE store_id = ? AND customer_id = ?')
            .get(auth.storeId, cust.id) as { due: number }
        ).due;
      }

      // 4. Allocate eligible FEFO batches & compute authoritative line totals
      const expandedLines: Array<{
        productId: string;
        productName: string;
        saleUnit: string;
        batchId: string;
        batchCode: string;
        expiryDate: string;
        quantity: number;
        unitPricePaise: number;
        mrpPaise: number;
        unitCostPaise: number;
        gstRateBps: number;
        discountPaise: number;
        calc: ReturnType<typeof calculateInvoiceLine>;
      }> = [];

      // Track decrements within this single invoice to prevent double-allocating same batch across duplicate lines
      const reservedByBatch = new Map<string, number>();

      for (const reqLine of body.lines) {
        const product = db.raw
          .prepare('SELECT id, name, sale_unit, gst_rate_bps, rx_required, is_active FROM products WHERE id = ? AND store_id = ?')
          .get(reqLine.productId, auth.storeId) as
          | { id: string; name: string; sale_unit: string; gst_rate_bps: number; rx_required: number; is_active: number }
          | undefined;
        if (!product || product.is_active !== 1) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', 'One or more medicines in the cart no longer exist.');
        }

        // Check restricted/Rx rule
        if (product.rx_required === 1 && store.require_rx_approval === 1) {
          const canApprove = hasPermission(auth.role, 'sales:restricted_approve') || body.rxApprovedByPharmacist;
          if (!body.prescriptionRef?.trim() && !canApprove) {
            throw new AppError(
              403,
              'RX_APPROVAL_REQUIRED',
              `${product.name} requires a prescription reference or pharmacist review before finalizing.`
            );
          }
        }

        let allocations: Array<{ batchId: string; quantity: number }>;
        if (reqLine.batchId) {
          const b = db.raw
            .prepare('SELECT id, batch_code, expiry_date, available_qty, status, cost_paise, mrp_paise FROM batches WHERE id = ? AND product_id = ? AND store_id = ?')
            .get(reqLine.batchId, product.id, auth.storeId) as
            | { id: string; batch_code: string; expiry_date: string; available_qty: number; status: string; cost_paise: number; mrp_paise: number }
            | undefined;
          if (!b) throw new AppError(404, 'BATCH_NOT_FOUND', `Selected batch for ${product.name} not found.`);
          if (b.status !== 'available') {
            throw new AppError(409, 'BATCH_BLOCKED', `Batch ${b.batch_code} is ${b.status} and cannot be sold.`);
          }
          if (isBatchExpired(b.expiry_date, todayIso)) {
            throw new AppError(409, 'BATCH_EXPIRED', `Batch ${b.batch_code} expired on ${b.expiry_date} and is blocked from sale.`);
          }
          const already = reservedByBatch.get(b.id) ?? 0;
          if (b.available_qty - already < reqLine.quantity) {
            throw new AppError(409, 'INSUFFICIENT_STOCK', `Insufficient stock in batch ${b.batch_code}. Available: ${b.available_qty - already}.`);
          }
          reservedByBatch.set(b.id, already + reqLine.quantity);
          allocations = [{ batchId: b.id, quantity: reqLine.quantity }];
        } else {
          const candidates = db.raw
            .prepare(`
              SELECT id, expiry_date AS expiryDate, available_qty AS availableQty, status, created_at AS createdAt
              FROM batches WHERE store_id = ? AND product_id = ?
            `)
            .all(auth.storeId, product.id) as Array<{ id: string; expiryDate: string; availableQty: number; status: string; createdAt: string }>;
          const adjusted = candidates.map((c) => ({
            ...c,
            availableQty: Math.max(0, c.availableQty - (reservedByBatch.get(c.id) ?? 0)),
          }));
          try {
            allocations = allocateFefo(adjusted, reqLine.quantity, todayIso);
          } catch (err) {
            throw new AppError(409, 'INSUFFICIENT_STOCK', `${product.name}: ${(err as Error).message}`);
          }
          for (const a of allocations) {
            reservedByBatch.set(a.batchId, (reservedByBatch.get(a.batchId) ?? 0) + a.quantity);
          }
        }

        // Distribute line discount proportionally across split lots
        let remainingDisc = reqLine.discountPaise ?? 0;
        for (let ai = 0; ai < allocations.length; ai++) {
          const alloc = allocations[ai];
          const b = db.raw
            .prepare('SELECT id, batch_code, expiry_date, cost_paise, mrp_paise FROM batches WHERE id = ?')
            .get(alloc.batchId) as { id: string; batch_code: string; expiry_date: string; cost_paise: number; mrp_paise: number };

          const unitPrice = reqLine.unitPricePaise !== undefined ? reqLine.unitPricePaise : b.mrp_paise;
          if (unitPrice !== b.mrp_paise && !hasPermission(auth.role, 'sales:override_price')) {
            throw new AppError(403, 'PRICE_OVERRIDE_DENIED', `Price override for ${product.name} requires owner authorization.`);
          }
          if (unitPrice > b.mrp_paise) {
            throw new AppError(400, 'ABOVE_MRP', `Unit price cannot exceed MRP for ${product.name}.`);
          }

          const lineDisc = ai === allocations.length - 1 ? remainingDisc : Math.min(remainingDisc, unitPrice * alloc.quantity);
          remainingDisc -= lineDisc;

          const calc = calculateInvoiceLine({
            quantity: alloc.quantity,
            unitPricePaise: unitPrice,
            discountPaise: lineDisc,
            gstRateBps: product.gst_rate_bps,
            taxMode,
          });

          expandedLines.push({
            productId: product.id,
            productName: product.name,
            saleUnit: product.sale_unit,
            batchId: b.id,
            batchCode: b.batch_code,
            expiryDate: b.expiry_date,
            quantity: alloc.quantity,
            unitPricePaise: unitPrice,
            mrpPaise: b.mrp_paise,
            unitCostPaise: b.cost_paise,
            gstRateBps: product.gst_rate_bps,
            discountPaise: lineDisc,
            calc,
          });
        }
      }

      const totals = calculateInvoiceTotals(
        expandedLines.map((l) => l.calc),
        body.invoiceDiscountPaise,
        Boolean(store.round_to_rupee)
      );

      // Cashier discount guard
      if (totals.grossPaise > 0 && auth.role === 'cashier') {
        const discBps = Math.round((totals.totalDiscountPaise * 10000) / totals.grossPaise);
        if (discBps > store.max_cashier_discount_bps) {
          throw new AppError(403, 'DISCOUNT_LIMIT_EXCEEDED', 'Discount exceeds cashier limit. Owner approval required.');
        }
      }

      // 5. Payments & credit validation
      let paidPaise = 0;
      let creditPaise = 0;
      const paymentRows: Array<{ mode: 'cash' | 'upi' | 'card'; amountPaise: number; referenceNo: string }> = [];

      if (body.payments && body.payments.length > 0) {
        for (const p of body.payments) {
          if (p.mode === 'credit') {
            creditPaise += p.amountPaise;
          } else if (p.amountPaise > 0) {
            paidPaise += p.amountPaise;
            paymentRows.push({ mode: p.mode, amountPaise: p.amountPaise, referenceNo: p.referenceNo ?? '' });
          }
        }
        if (paidPaise + creditPaise < totals.netTotalPaise) {
          throw new AppError(400, 'UNDERPAYMENT', 'Total payment plus credit is less than invoice total.');
        }
        if (paidPaise > totals.netTotalPaise) {
          paidPaise = totals.netTotalPaise;
          creditPaise = 0;
        }
      } else if (body.paymentMode === 'credit') {
        creditPaise = totals.netTotalPaise;
      } else {
        paidPaise = totals.netTotalPaise;
        paymentRows.push({
          mode: body.paymentMode === 'mixed' ? 'cash' : body.paymentMode,
          amountPaise: totals.netTotalPaise,
          referenceNo: '',
        });
      }

      const duePaise = totals.netTotalPaise - paidPaise;
      if (duePaise > 0) {
        if (!body.customerId) {
          throw new AppError(400, 'CUSTOMER_REQUIRED_FOR_CREDIT', 'Please select a registered customer to record a credit balance.');
        }
        if (customerCurrentDue + duePaise > customerCreditLimit) {
          throw new AppError(409, 'CREDIT_LIMIT_EXCEEDED', 'This credit sale exceeds the customer credit limit.');
        }
      }

      // 6. Persist invoice sequence, invoice, lines, stock movements, payments & audit atomically
      const nextSeq = store.invoice_seq + 1;
      const invoiceNumber = `${store.invoice_prefix}-${nextSeq}`;
      const invoiceId = randomId('inv');
      const totalCogs = expandedLines.reduce((acc, l) => acc + l.quantity * l.unitCostPaise, 0);
      const invStatus = duePaise === 0 ? 'paid' : paidPaise > 0 ? 'partial' : 'credit_due';

      db.raw.prepare('UPDATE stores SET invoice_seq = ?, updated_at = ? WHERE id = ?').run(nextSeq, now, auth.storeId);

      db.raw
        .prepare(`
          INSERT INTO invoices (
            id, store_id, invoice_number, customer_id, customer_name_snapshot, prescription_ref,
            tax_mode, gross_paise, line_discount_paise, invoice_discount_paise,
            taxable_paise, tax_paise, cgst_paise, sgst_paise, round_off_paise,
            net_total_paise, paid_paise, due_paise, cogs_paise,
            payment_mode, status, idempotency_key, payload_hash, notes, sold_by, issued_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          invoiceId, auth.storeId, invoiceNumber, body.customerId ?? null, customerName, body.prescriptionRef ?? '',
          taxMode, totals.grossPaise, totals.lineDiscountPaise, totals.invoiceDiscountPaise,
          totals.taxablePaise, totals.taxPaise, totals.cgstPaise, totals.sgstPaise, totals.roundOffPaise,
          totals.netTotalPaise, paidPaise, duePaise, totalCogs,
          body.paymentMode, invStatus, body.idempotencyKey, payloadHash, body.notes ?? '', auth.userId, now
        );

      for (const line of expandedLines) {
        const lineId = randomId('invl');
        const cogsPaise = line.quantity * line.unitCostPaise;

        // Atomically decrement batch with guard
        const batchNow = db.raw
          .prepare('SELECT available_qty FROM batches WHERE id = ? AND store_id = ?')
          .get(line.batchId, auth.storeId) as { available_qty: number };
        const balanceAfter = batchNow.available_qty - line.quantity;
        if (balanceAfter < 0) {
          throw new AppError(409, 'STOCK_RACE_CONFLICT', `Stock changed concurrently for ${line.productName}. Please retry.`);
        }
        db.raw
          .prepare("UPDATE batches SET available_qty = ?, status = CASE WHEN ? = 0 THEN 'depleted' ELSE status END, updated_at = ? WHERE id = ? AND store_id = ?")
          .run(balanceAfter, balanceAfter, now, line.batchId, auth.storeId);

        db.raw
          .prepare(`
            INSERT INTO invoice_lines (
              id, invoice_id, product_id, batch_id, product_name_snapshot, batch_code_snapshot,
              expiry_date_snapshot, sale_unit_snapshot, quantity, returned_qty,
              unit_price_paise, mrp_paise_snapshot, discount_paise, gst_rate_bps,
              taxable_paise, tax_paise, total_paise, unit_cost_paise_snapshot, cogs_paise
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            lineId, invoiceId, line.productId, line.batchId, line.productName, line.batchCode,
            line.expiryDate, line.saleUnit, line.quantity,
            line.unitPricePaise, line.mrpPaise, line.discountPaise, line.gstRateBps,
            line.calc.taxablePaise, line.calc.taxPaise, line.calc.totalPaise, line.unitCostPaise, cogsPaise
          );

        db.raw
          .prepare(`
            INSERT INTO inventory_movements (
              id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after,
              unit_cost_paise, source_type, source_id, reason, actor_id, idempotency_key, created_at
            ) VALUES (?, ?, ?, ?, 'sale', ?, ?, ?, 'invoice', ?, ?, ?, ?, ?)
          `)
          .run(
            randomId('mov'), auth.storeId, line.productId, line.batchId, -line.quantity, balanceAfter,
            line.unitCostPaise, invoiceId, `Sale ${invoiceNumber}`, auth.userId, `${body.idempotencyKey}:${lineId}`, now
          );
      }

      for (const p of paymentRows) {
        db.raw
          .prepare(`
            INSERT INTO customer_payments (
              id, store_id, invoice_id, customer_id, amount_paise, payment_mode, reference_no, notes, received_by, received_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Sale payment', ?, ?)
          `)
          .run(randomId('cpay'), auth.storeId, invoiceId, body.customerId ?? null, p.amountPaise, p.mode, p.referenceNo, auth.userId, now);
      }

      if (body.id) {
        db.raw.prepare('DELETE FROM sale_drafts WHERE id = ? AND store_id = ?').run(body.id, auth.storeId);
      }

      writeAudit(db, {
        storeId: auth.storeId,
        actorId: auth.userId,
        actorName: auth.name,
        action: 'sale.finalized',
        entityType: 'invoice',
        entityId: invoiceId,
        metadata: { invoiceNumber, netTotalPaise: totals.netTotalPaise, duePaise, paymentMode: body.paymentMode },
      });

      const changePaise =
        body.tenderedPaise !== undefined && body.tenderedPaise > paidPaise
          ? body.tenderedPaise - paidPaise
          : 0;

      return {
        replayed: false,
        invoiceId,
        invoiceNumber,
        netTotalPaise: totals.netTotalPaise,
        paidPaise,
        duePaise,
        changePaise,
        status: invStatus,
      };
    });

    reply.status(result.replayed ? 200 : 201);
    return result;
  });

  // Invoices list
  app.get('/api/v1/invoices', async (request) => {
    const auth = requirePermission(request, 'sales:read');
    const q = request.query as { search?: string; status?: string; paymentMode?: string; limit?: string };
    const limit = Math.min(200, Math.max(10, Number(q.limit ?? 50) || 50));

    let sql = `
      SELECT
        i.*,
        (SELECT COALESCE(SUM(quantity), 0) FROM invoice_lines WHERE invoice_id = i.id) AS item_count
      FROM invoices i
      WHERE i.store_id = ?
    `;
    const params: unknown[] = [auth.storeId];
    if (q.search?.trim()) {
      const like = `%${q.search.trim()}%`;
      sql += ' AND (i.invoice_number LIKE ? OR i.customer_name_snapshot LIKE ?)';
      params.push(like, like);
    }
    if (q.status && q.status !== 'all') {
      sql += ' AND i.status = ?';
      params.push(q.status);
    }
    if (q.paymentMode && q.paymentMode !== 'all') {
      sql += ' AND i.payment_mode = ?';
      params.push(q.paymentMode);
    }
    sql += ' ORDER BY i.issued_at DESC LIMIT ?';
    params.push(limit);

    return { invoices: db.raw.prepare(sql).all(...(params as (string | number)[])) };
  });

  // Single invoice detail (for printable invoice & returns)
  app.get('/api/v1/invoices/:id', async (request) => {
    const auth = requirePermission(request, 'sales:read');
    const { id } = request.params as { id: string };
    const invoice = db.raw
      .prepare('SELECT * FROM invoices WHERE (id = ? OR invoice_number = ?) AND store_id = ?')
      .get(id, id, auth.storeId) as Record<string, unknown> | undefined;
    if (!invoice) throw new AppError(404, 'NOT_FOUND', 'Invoice not found.');

    const lines = db.raw
      .prepare('SELECT * FROM invoice_lines WHERE invoice_id = ? ORDER BY id ASC')
      .all(String(invoice.id));
    const payments = db.raw
      .prepare('SELECT * FROM customer_payments WHERE invoice_id = ? ORDER BY received_at ASC')
      .all(String(invoice.id));
    const store = db.raw
      .prepare('SELECT name, subtitle, owner_name, phone, email, address, pin_code, drug_licence_no, gstin, logo_url, print_format FROM stores WHERE id = ?')
      .get(auth.storeId);

    return { invoice, lines, payments, store };
  });

  // Settle invoice due payment
  app.post('/api/v1/invoices/:id/payments', async (request) => {
    const auth = requirePermission(request, 'sales:create');
    const { id } = request.params as { id: string };
    const body = CustomerPaymentSchema.parse(request.body);
    const now = new Date().toISOString();

    return db.transaction(() => {
      const inv = db.raw
        .prepare('SELECT id, invoice_number, customer_id, net_total_paise, paid_paise, due_paise FROM invoices WHERE id = ? AND store_id = ?')
        .get(id, auth.storeId) as
        | { id: string; invoice_number: string; customer_id: string | null; net_total_paise: number; paid_paise: number; due_paise: number }
        | undefined;
      if (!inv) throw new AppError(404, 'NOT_FOUND', 'Invoice not found.');
      if (inv.due_paise <= 0) throw new AppError(409, 'ALREADY_PAID', 'This invoice has no outstanding balance.');
      if (body.amountPaise > inv.due_paise) {
        throw new AppError(400, 'OVERPAYMENT', 'Payment exceeds remaining invoice balance.');
      }

      const newPaid = inv.paid_paise + body.amountPaise;
      const newDue = inv.due_paise - body.amountPaise;
      const status = newDue === 0 ? 'paid' : 'partial';
      db.raw
        .prepare('UPDATE invoices SET paid_paise = ?, due_paise = ?, status = ? WHERE id = ?')
        .run(newPaid, newDue, status, inv.id);

      db.raw
        .prepare(`
          INSERT INTO customer_payments (id, store_id, invoice_id, customer_id, amount_paise, payment_mode, reference_no, notes, received_by, received_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(randomId('cpay'), auth.storeId, inv.id, inv.customer_id, body.amountPaise, body.paymentMode, body.referenceNo, body.notes, auth.userId, now);

      writeAudit(db, {
        storeId: auth.storeId,
        actorId: auth.userId,
        actorName: auth.name,
        action: 'invoice.payment_recorded',
        entityType: 'invoice',
        entityId: inv.id,
        metadata: { amountPaise: body.amountPaise, remainingDue: newDue },
      });

      return { ok: true, paidPaise: newPaid, duePaise: newDue, status };
    });
  });
}
