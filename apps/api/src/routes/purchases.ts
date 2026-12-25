import type { FastifyInstance } from 'fastify';
import {
  getStoreTodayIso,
  GoodsReceiptSchema,
  normalizeExpiryDate,
  PurchaseOrderCreateSchema,
  roundDiv,
  SupplierPaymentSchema,
  SupplierSchema,
} from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { randomId } from '../auth/security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

export function registerPurchaseRoutes(app: FastifyInstance, db: DbInstance): void {
  app.get('/api/v1/purchases/summary', async (request) => {
    const auth = requirePermission(request, 'purchases:read');
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const monthStart = `${todayIso.slice(0, 7)}-01`;

    const monthly = (
      db.raw
        .prepare("SELECT COALESCE(SUM(total_paise), 0) AS total FROM purchase_orders WHERE store_id = ? AND status != 'cancelled' AND order_date >= ?")
        .get(auth.storeId, monthStart) as { total: number }
    ).total;
    const activeSuppliers = (
      db.raw.prepare('SELECT COUNT(*) AS cnt FROM suppliers WHERE store_id = ? AND is_active = 1').get(auth.storeId) as { cnt: number }
    ).cnt;
    const pendingOrders = (
      db.raw.prepare("SELECT COUNT(*) AS cnt FROM purchase_orders WHERE store_id = ? AND status IN ('draft', 'ordered', 'in_transit', 'partial')")
        .get(auth.storeId) as { cnt: number }
    ).cnt;
    const payables = (
      db.raw.prepare("SELECT COALESCE(SUM(total_paise - paid_paise), 0) AS due FROM purchase_orders WHERE store_id = ? AND status != 'cancelled'")
        .get(auth.storeId) as { due: number }
    ).due;

    return {
      monthlyPurchasesPaise: monthly,
      activeSuppliers,
      pendingOrders,
      outstandingPayablesPaise: Math.max(0, payables),
    };
  });

  // Suppliers
  app.get('/api/v1/suppliers', async (request) => {
    const auth = requirePermission(request, 'purchases:read');
    const rows = db.raw
      .prepare(`
        SELECT
          s.*,
          COUNT(DISTINCT po.id) AS order_count,
          MAX(po.po_number) AS recent_po_number,
          MAX(po.order_date) AS recent_order_date,
          COALESCE(SUM(CASE WHEN po.status != 'cancelled' THEN po.total_paise - po.paid_paise ELSE 0 END), 0) AS outstanding_paise
        FROM suppliers s
        LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.store_id = s.store_id
        WHERE s.store_id = ? AND s.is_active = 1
        GROUP BY s.id
        ORDER BY s.name ASC
      `)
      .all(auth.storeId);
    return { suppliers: rows };
  });

  app.post('/api/v1/suppliers', async (request, reply) => {
    const auth = requirePermission(request, 'purchases:write');
    const body = SupplierSchema.parse(request.body);
    const id = randomId('sup');
    const now = new Date().toISOString();
    db.raw
      .prepare(`
        INSERT INTO suppliers (id, store_id, name, contact_person, phone, email, address, gstin, payment_terms_days, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `)
      .run(id, auth.storeId, body.name.trim(), body.contactPerson.trim(), body.phone.trim(), body.email ?? '', body.address.trim(), body.gstin.trim(), body.paymentTermsDays, now, now);

    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'supplier.created', entityType: 'supplier', entityId: id, metadata: { name: body.name },
    });
    reply.status(201);
    return { id, ...body };
  });

  // Purchase Orders
  app.get('/api/v1/purchase-orders', async (request) => {
    const auth = requirePermission(request, 'purchases:read');
    const q = request.query as { search?: string; supplierId?: string; status?: string };
    let sql = `
      SELECT
        po.*,
        s.name AS supplier_name,
        (SELECT COALESCE(SUM(ordered_qty), 0) FROM purchase_order_lines WHERE po_id = po.id) AS total_items,
        (SELECT COALESCE(SUM(received_qty), 0) FROM purchase_order_lines WHERE po_id = po.id) AS received_items
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      WHERE po.store_id = ?
    `;
    const params: unknown[] = [auth.storeId];
    if (q.search?.trim()) {
      const like = `%${q.search.trim()}%`;
      sql += ' AND (po.po_number LIKE ? OR s.name LIKE ?)';
      params.push(like, like);
    }
    if (q.supplierId && q.supplierId !== 'all') {
      sql += ' AND po.supplier_id = ?';
      params.push(q.supplierId);
    }
    if (q.status && q.status !== 'all') {
      sql += ' AND po.status = ?';
      params.push(q.status);
    }
    sql += ' ORDER BY po.order_date DESC, po.po_number DESC LIMIT 100';
    return { purchaseOrders: db.raw.prepare(sql).all(...(params as string[])) };
  });

  app.get('/api/v1/purchase-orders/:id', async (request) => {
    const auth = requirePermission(request, 'purchases:read');
    const { id } = request.params as { id: string };
    const po = db.raw
      .prepare('SELECT po.*, s.name AS supplier_name, s.phone AS supplier_phone, s.gstin AS supplier_gstin FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ? AND po.store_id = ?')
      .get(id, auth.storeId);
    if (!po) throw new AppError(404, 'NOT_FOUND', 'Purchase order not found.');
    const lines = db.raw.prepare('SELECT * FROM purchase_order_lines WHERE po_id = ?').all(id);
    const receipts = db.raw.prepare('SELECT * FROM goods_receipts WHERE po_id = ? ORDER BY received_at DESC').all(id);
    return { po, lines, receipts };
  });

  app.post('/api/v1/purchase-orders', async (request, reply) => {
    const auth = requirePermission(request, 'purchases:write');
    const body = PurchaseOrderCreateSchema.parse(request.body);
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      const sup = db.raw.prepare('SELECT id FROM suppliers WHERE id = ? AND store_id = ?').get(body.supplierId, auth.storeId);
      if (!sup) throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.');

      const store = db.raw.prepare('SELECT po_seq FROM stores WHERE id = ?').get(auth.storeId) as { po_seq: number };
      const nextSeq = store.po_seq + 1;
      const poNumber = `PO-${nextSeq}`;
      const poId = randomId('po');
      db.raw.prepare('UPDATE stores SET po_seq = ?, updated_at = ? WHERE id = ?').run(nextSeq, now, auth.storeId);

      let subtotal = 0;
      let tax = 0;
      const prepared = body.lines.map((l) => {
        const prod = db.raw
          .prepare('SELECT id, name FROM products WHERE id = ? AND store_id = ?')
          .get(l.productId, auth.storeId) as { id: string; name: string } | undefined;
        if (!prod) throw new AppError(404, 'PRODUCT_NOT_FOUND', `Medicine ${l.productId} not found.`);
        const lineSub = l.orderedQty * l.unitCostPaise;
        const lineTax = roundDiv(lineSub * l.gstRateBps, 10000);
        subtotal += lineSub;
        tax += lineTax;
        return { ...l, name: prod.name, lineTotal: lineSub + lineTax };
      });
      const total = subtotal + tax;

      db.raw
        .prepare(`
          INSERT INTO purchase_orders (
            id, store_id, po_number, supplier_id, order_date, expected_date, status, payment_status,
            subtotal_paise, tax_paise, total_paise, paid_paise, notes, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'due', ?, ?, ?, 0, ?, ?, ?, ?)
        `)
        .run(poId, auth.storeId, poNumber, body.supplierId, todayIso, body.expectedDate, body.status, subtotal, tax, total, body.notes, auth.userId, now, now);

      for (const l of prepared) {
        db.raw
          .prepare(`
            INSERT INTO purchase_order_lines (id, po_id, product_id, product_name_snapshot, ordered_qty, received_qty, rejected_qty, unit_cost_paise, gst_rate_bps, line_total_paise)
            VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
          `)
          .run(randomId('pol'), poId, l.productId, l.name, l.orderedQty, l.unitCostPaise, l.gstRateBps, l.lineTotal);
      }

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'po.created', entityType: 'purchase_order', entityId: poId, metadata: { poNumber, totalPaise: total },
      });

      return { id: poId, poNumber, totalPaise: total };
    });

    reply.status(201);
    return result;
  });

  // Receive Stock against PO (partial or final receipt, atomic batch + movement creation)
  app.post('/api/v1/purchase-orders/:id/receive', async (request, reply) => {
    const auth = requirePermission(request, 'purchases:receive');
    const { id } = request.params as { id: string };
    const body = GoodsReceiptSchema.parse(request.body);
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      const po = db.raw
        .prepare('SELECT id, po_number, supplier_id, status FROM purchase_orders WHERE id = ? AND store_id = ?')
        .get(id, auth.storeId) as { id: string; po_number: string; supplier_id: string; status: string } | undefined;
      if (!po) throw new AppError(404, 'NOT_FOUND', 'Purchase order not found.');
      if (po.status === 'cancelled' || po.status === 'received') {
        throw new AppError(409, 'PO_CLOSED', `Cannot receive stock on a ${po.status} purchase order.`);
      }

      const receiptId = randomId('grn');
      const receiptNumber = `GRN-${Date.now().toString().slice(-6)}`;
      let receiptTotal = 0;

      // Insert receipt header first so FK passes
      db.raw
        .prepare(`
          INSERT INTO goods_receipts (id, store_id, po_id, supplier_id, receipt_number, supplier_invoice_ref, total_paise, notes, received_by, received_at)
          VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
        `)
        .run(receiptId, auth.storeId, po.id, po.supplier_id, receiptNumber, body.supplierInvoiceRef.trim(), body.notes, auth.userId, now);

      for (const line of body.lines) {
        if (line.receivedQty === 0 && line.rejectedQty === 0) continue;
        const poLine = db.raw
          .prepare('SELECT id, ordered_qty, received_qty, gst_rate_bps FROM purchase_order_lines WHERE id = ? AND po_id = ?')
          .get(line.poLineId, po.id) as { id: string; ordered_qty: number; received_qty: number; gst_rate_bps: number } | undefined;
        if (!poLine) throw new AppError(404, 'PO_LINE_NOT_FOUND', 'PO line not found.');

        const exp = normalizeExpiryDate(line.expiryDate, line.expiryPrecision);
        const isExpired = exp <= todayIso;
        const batchStatus = isExpired ? 'quarantined' : 'available';

        const batchId = randomId('batch');
        db.raw
          .prepare(`
            INSERT INTO batches (
              id, store_id, product_id, supplier_id, batch_code, expiry_date, expiry_precision,
              initial_qty, available_qty, quarantined_qty, returned_qty, cost_paise, mrp_paise,
              status, receipt_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            batchId, auth.storeId, line.productId, po.supplier_id, line.batchCode.trim(), exp, line.expiryPrecision,
            line.receivedQty, isExpired ? 0 : line.receivedQty, isExpired ? line.receivedQty : 0,
            line.unitCostPaise, line.mrpPaise, batchStatus, receiptId, now, now
          );

        const lineSub = line.receivedQty * line.unitCostPaise;
        const lineTax = roundDiv(lineSub * poLine.gst_rate_bps, 10000);
        const lineTotal = lineSub + lineTax;
        receiptTotal += lineTotal;

        db.raw
          .prepare(`
            INSERT INTO goods_receipt_lines (id, receipt_id, po_line_id, product_id, batch_id, received_qty, rejected_qty, unit_cost_paise, mrp_paise, line_total_paise)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(randomId('grnl'), receiptId, poLine.id, line.productId, batchId, line.receivedQty, line.rejectedQty, line.unitCostPaise, line.mrpPaise, lineTotal);

        db.raw
          .prepare('UPDATE purchase_order_lines SET received_qty = received_qty + ?, rejected_qty = rejected_qty + ? WHERE id = ?')
          .run(line.receivedQty, line.rejectedQty, poLine.id);

        if (line.receivedQty > 0) {
          db.raw
            .prepare(`
              INSERT INTO inventory_movements (
                id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after,
                unit_cost_paise, source_type, source_id, reason, actor_id, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'goods_receipt', ?, ?, ?, ?)
            `)
            .run(
              randomId('mov'), auth.storeId, line.productId, batchId,
              isExpired ? 'quarantine' : 'purchase_receipt',
              line.receivedQty, line.receivedQty, line.unitCostPaise, receiptId,
              isExpired ? `Expired lot quarantined on receipt (${po.po_number})` : `Received against ${po.po_number}`,
              auth.userId, now
            );
        }
      }

      db.raw.prepare('UPDATE goods_receipts SET total_paise = ? WHERE id = ?').run(receiptTotal, receiptId);

      // Determine PO status (received vs partial)
      const poLines = db.raw
        .prepare('SELECT ordered_qty, received_qty FROM purchase_order_lines WHERE po_id = ?')
        .all(po.id) as Array<{ ordered_qty: number; received_qty: number }>;
      const allReceived = poLines.every((l) => l.received_qty >= l.ordered_qty);
      const anyReceived = poLines.some((l) => l.received_qty > 0);
      const nextStatus = allReceived ? 'received' : anyReceived ? 'partial' : po.status;
      db.raw.prepare('UPDATE purchase_orders SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, po.id);

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'po.received', entityType: 'goods_receipt', entityId: receiptId,
        metadata: { poNumber: po.po_number, receiptNumber, nextStatus, receiptTotal },
      });

      return { receiptId, receiptNumber, poStatus: nextStatus, totalPaise: receiptTotal };
    });

    reply.status(201);
    return result;
  });

  // Supplier Payments
  app.get('/api/v1/supplier-payments', async (request) => {
    const auth = requirePermission(request, 'purchases:read');
    const rows = db.raw
      .prepare(`
        SELECT sp.*, s.name AS supplier_name, po.po_number
        FROM supplier_payments sp
        JOIN suppliers s ON s.id = sp.supplier_id
        LEFT JOIN purchase_orders po ON po.id = sp.po_id
        WHERE sp.store_id = ?
        ORDER BY sp.paid_at DESC LIMIT 100
      `)
      .all(auth.storeId);
    return { payments: rows };
  });

  app.post('/api/v1/supplier-payments', async (request, reply) => {
    const auth = requirePermission(request, 'purchases:pay');
    const body = SupplierPaymentSchema.parse(request.body);
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      if (body.poId) {
        const po = db.raw
          .prepare('SELECT id, total_paise, paid_paise FROM purchase_orders WHERE id = ? AND store_id = ?')
          .get(body.poId, auth.storeId) as { id: string; total_paise: number; paid_paise: number } | undefined;
        if (!po) throw new AppError(404, 'PO_NOT_FOUND', 'Purchase order not found.');
        const remaining = po.total_paise - po.paid_paise;
        if (body.amountPaise > remaining) {
          throw new AppError(400, 'OVERPAYMENT', `Payment exceeds remaining PO balance (${remaining} paise).`);
        }
        const nextPaid = po.paid_paise + body.amountPaise;
        const payStatus = nextPaid >= po.total_paise ? 'paid' : 'partial';
        db.raw
          .prepare('UPDATE purchase_orders SET paid_paise = ?, payment_status = ?, updated_at = ? WHERE id = ?')
          .run(nextPaid, payStatus, now, po.id);
      }

      const id = randomId('spay');
      db.raw
        .prepare(`
          INSERT INTO supplier_payments (id, store_id, supplier_id, po_id, amount_paise, payment_mode, reference_no, notes, paid_by, paid_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(id, auth.storeId, body.supplierId, body.poId ?? null, body.amountPaise, body.paymentMode, body.referenceNo, body.notes, auth.userId, now);

      writeAudit(db, {
        storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
        action: 'supplier.payment_recorded', entityType: 'supplier_payment', entityId: id,
        metadata: { amountPaise: body.amountPaise, poId: body.poId },
      });

      return { id, ok: true };
    });

    reply.status(201);
    return result;
  });
}
