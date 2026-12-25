import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import {
  getStoreTodayIso,
  mapAndValidateImportRows,
  normalizeExpiryDate,
  ProductCreateSchema,
  ProductUpdateSchema,
  StockAdjustmentSchema,
  StockIntakeSchema,
  toCsv,
  type ImportProfile,
} from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { randomId } from '../auth/security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

function addDaysIso(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export function registerInventoryRoutes(app: FastifyInstance, db: DbInstance): void {
  // List products with aggregated batch stats and pagination
  app.get('/api/v1/products', async (request) => {
    const auth = requirePermission(request, 'inventory:read');
    const q = request.query as {
      search?: string;
      category?: string;
      status?: string;
      sort?: string;
      dir?: string;
      page?: string;
      pageSize?: string;
    };

    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const nearExpiryIso = addDaysIso(todayIso, 90);
    const page = Math.max(1, Number(q.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(5, Number(q.pageSize ?? 12) || 12));
    const search = String(q.search ?? '').trim().toLowerCase();
    const category = String(q.category ?? '').trim();
    const statusFilter = String(q.status ?? 'all').trim();

    const rows = db.raw
      .prepare(`
        SELECT
          p.id, p.sku, p.barcode, p.name, p.generic_name, p.strength, p.dosage_form,
          p.category, p.manufacturer, p.pack_size, p.sale_unit, p.base_unit,
          p.reorder_level, p.gst_rate_bps, p.rx_required, p.storage_notes, p.is_active,
          COALESCE(SUM(CASE WHEN b.status = 'available' AND b.expiry_date > ? THEN b.available_qty ELSE 0 END), 0) AS sellable_qty,
          COALESCE(SUM(b.available_qty + b.quarantined_qty), 0) AS physical_qty,
          MIN(CASE WHEN b.status = 'available' AND b.available_qty > 0 AND b.expiry_date > ? THEN b.expiry_date ELSE NULL END) AS earliest_expiry,
          (SELECT b2.batch_code FROM batches b2 WHERE b2.product_id = p.id AND b2.status = 'available' AND b2.expiry_date > ? ORDER BY b2.expiry_date ASC LIMIT 1) AS primary_batch_code,
          (SELECT b2.id FROM batches b2 WHERE b2.product_id = p.id AND b2.status = 'available' AND b2.expiry_date > ? ORDER BY b2.expiry_date ASC LIMIT 1) AS primary_batch_id,
          (SELECT b2.mrp_paise FROM batches b2 WHERE b2.product_id = p.id ORDER BY (CASE WHEN b2.status = 'available' THEN 0 ELSE 1 END), b2.expiry_date ASC LIMIT 1) AS mrp_paise,
          (SELECT b2.cost_paise FROM batches b2 WHERE b2.product_id = p.id ORDER BY (CASE WHEN b2.status = 'available' THEN 0 ELSE 1 END), b2.expiry_date ASC LIMIT 1) AS cost_paise,
          (SELECT COUNT(*) FROM batches b3 WHERE b3.product_id = p.id AND b3.available_qty > 0) AS batch_count
        FROM products p
        LEFT JOIN batches b ON b.product_id = p.id AND b.store_id = p.store_id
        WHERE p.store_id = ? AND p.is_active = 1
        GROUP BY p.id
      `)
      .all(todayIso, todayIso, todayIso, todayIso, auth.storeId) as Array<Record<string, unknown>>;

    const enriched: Array<Record<string, any>> = rows.map((r) => {
      const sellable = Number(r.sellable_qty ?? 0);
      const reorder = Number(r.reorder_level ?? 0);
      const earliestExpiry = r.earliest_expiry ? String(r.earliest_expiry) : null;
      let status: 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'reorder_soon' = 'in_stock';
      if (sellable === 0) status = 'out_of_stock';
      else if (sellable <= reorder) status = 'low_stock';
      else if (earliestExpiry && earliestExpiry <= nearExpiryIso) status = 'expiring_soon';
      else if (sellable <= Math.round(reorder * 1.2)) status = 'reorder_soon';

      return {
        ...r,
        sellable_qty: sellable,
        physical_qty: Number(r.physical_qty ?? 0),
        mrp_paise: Number(r.mrp_paise ?? 0),
        cost_paise: Number(r.cost_paise ?? 0),
        status,
        has_expiring_soon: Boolean(earliestExpiry && earliestExpiry <= nearExpiryIso && sellable > 0),
      };
    });

    // Counts across all active SKUs (before filter)
    const counts = {
      all: enriched.length,
      inStock: enriched.filter((e) => e.sellable_qty > Number(e.reorder_level)).length,
      lowStock: enriched.filter((e) => e.sellable_qty > 0 && e.sellable_qty <= Number(e.reorder_level)).length,
      outOfStock: enriched.filter((e) => e.sellable_qty === 0).length,
      expiringSoon: enriched.filter((e) => e.has_expiring_soon).length,
    };

    let filtered = enriched;
    if (search) {
      filtered = filtered.filter((e) =>
        String(e.name).toLowerCase().includes(search) ||
        String(e.sku).toLowerCase().includes(search) ||
        String(e.barcode ?? '').toLowerCase().includes(search) ||
        String(e.generic_name ?? '').toLowerCase().includes(search) ||
        String(e.primary_batch_code ?? '').toLowerCase().includes(search)
      );
    }
    if (category && category !== 'all') {
      filtered = filtered.filter((e) => e.category === category);
    }
    if (statusFilter && statusFilter !== 'all') {
      if (statusFilter === 'low_stock') filtered = filtered.filter((e) => e.sellable_qty > 0 && e.sellable_qty <= Number(e.reorder_level));
      else if (statusFilter === 'out_of_stock') filtered = filtered.filter((e) => e.sellable_qty === 0);
      else if (statusFilter === 'expiring_soon') filtered = filtered.filter((e) => e.has_expiring_soon);
      else if (statusFilter === 'in_stock') filtered = filtered.filter((e) => e.sellable_qty > Number(e.reorder_level));
    }

    const dir = q.dir === 'desc' ? -1 : 1;
    const sortKey = q.sort ?? 'name';
    filtered.sort((a, b) => {
      if (sortKey === 'available') return (Number(a.sellable_qty) - Number(b.sellable_qty)) * dir;
      if (sortKey === 'expiry') return String(a.earliest_expiry ?? '9999-12-31').localeCompare(String(b.earliest_expiry ?? '9999-12-31')) * dir;
      if (sortKey === 'mrp') return (Number(a.mrp_paise) - Number(b.mrp_paise)) * dir;
      return String(a.name).localeCompare(String(b.name)) * dir;
    });

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    const categories = Array.from(new Set(enriched.map((e) => String(e.category)))).sort();

    return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)), counts, categories };
  });

  // Get single product + batches + recent movements
  app.get('/api/v1/products/:id', async (request) => {
    const auth = requirePermission(request, 'inventory:read');
    const { id } = request.params as { id: string };
    const product = db.raw
      .prepare('SELECT * FROM products WHERE id = ? AND store_id = ?')
      .get(id, auth.storeId);
    if (!product) throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');

    const batches = db.raw
      .prepare(`
        SELECT b.*, s.name AS supplier_name
        FROM batches b
        LEFT JOIN suppliers s ON s.id = b.supplier_id
        WHERE b.product_id = ? AND b.store_id = ?
        ORDER BY b.expiry_date ASC
      `)
      .all(id, auth.storeId);

    const movements = db.raw
      .prepare(`
        SELECT m.*, b.batch_code, u.name AS actor_name
        FROM inventory_movements m
        JOIN batches b ON b.id = m.batch_id
        LEFT JOIN users u ON u.id = m.actor_id
        WHERE m.product_id = ? AND m.store_id = ?
        ORDER BY m.created_at DESC
        LIMIT 30
      `)
      .all(id, auth.storeId);

    return { product, batches, movements };
  });

  app.post('/api/v1/products', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:write');
    const body = ProductCreateSchema.parse(request.body);
    const id = randomId('prod');
    const now = new Date().toISOString();
    db.raw
      .prepare(`
        INSERT INTO products (
          id, store_id, sku, barcode, name, generic_name, strength, dosage_form,
          category, manufacturer, pack_size, sale_unit, base_unit, reorder_level,
          gst_rate_bps, rx_required, storage_notes, is_active, version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
      `)
      .run(
        id, auth.storeId, body.sku.trim(), body.barcode.trim(), body.name.trim(), body.genericName.trim(),
        body.strength.trim(), body.dosageForm.trim(), body.category.trim(), body.manufacturer.trim(),
        body.packSize, body.saleUnit.trim(), body.baseUnit.trim(), body.reorderLevel,
        body.gstRateBps, body.rxRequired ? 1 : 0, body.storageNotes.trim(), now, now
      );
    writeAudit(db, {
      storeId: auth.storeId,
      actorId: auth.userId,
      actorName: auth.name,
      action: 'product.created',
      entityType: 'product',
      entityId: id,
      metadata: { sku: body.sku, name: body.name },
    });
    reply.status(201);
    return { id, ...body };
  });

  app.patch('/api/v1/products/:id', async (request) => {
    const auth = requirePermission(request, 'inventory:write');
    const { id } = request.params as { id: string };
    const body = ProductUpdateSchema.parse(request.body);
    const existing = db.raw.prepare('SELECT id FROM products WHERE id = ? AND store_id = ?').get(id, auth.storeId);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');

    const updates: string[] = [];
    const params: unknown[] = [];
    const map: Record<string, string> = {
      name: 'name', genericName: 'generic_name', strength: 'strength', dosageForm: 'dosage_form',
      sku: 'sku', barcode: 'barcode', category: 'category', manufacturer: 'manufacturer',
      packSize: 'pack_size', saleUnit: 'sale_unit', baseUnit: 'base_unit',
      reorderLevel: 'reorder_level', gstRateBps: 'gst_rate_bps', storageNotes: 'storage_notes',
    };
    for (const [k, col] of Object.entries(map)) {
      const val = (body as Record<string, unknown>)[k];
      if (val !== undefined) {
        updates.push(`${col} = ?`);
        params.push(val);
      }
    }
    if (body.rxRequired !== undefined) {
      updates.push('rx_required = ?');
      params.push(body.rxRequired ? 1 : 0);
    }
    if (body.isActive !== undefined) {
      updates.push('is_active = ?');
      params.push(body.isActive ? 1 : 0);
    }
    if (updates.length > 0) {
      updates.push('version = version + 1', 'updated_at = ?');
      params.push(new Date().toISOString(), id, auth.storeId);
      db.raw.prepare(`UPDATE products SET ${updates.join(', ')} WHERE id = ? AND store_id = ?`).run(...(params as string[]));
    }
    writeAudit(db, {
      storeId: auth.storeId,
      actorId: auth.userId,
      actorName: auth.name,
      action: 'product.updated',
      entityType: 'product',
      entityId: id,
    });
    return { ok: true };
  });

  // List batches (with optional search/product/eligibleOnly for POS)
  app.get('/api/v1/batches', async (request) => {
    const auth = requirePermission(request, 'inventory:read');
    const q = request.query as { productId?: string; eligibleOnly?: string; search?: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);

    let sql = `
      SELECT b.*, p.name AS product_name, p.sku, p.barcode, p.sale_unit, p.gst_rate_bps, p.rx_required,
             s.name AS supplier_name
      FROM batches b
      JOIN products p ON p.id = b.product_id
      LEFT JOIN suppliers s ON s.id = b.supplier_id
      WHERE b.store_id = ?
    `;
    const params: unknown[] = [auth.storeId];

    if (q.productId) {
      sql += ' AND b.product_id = ?';
      params.push(q.productId);
    }
    if (q.eligibleOnly === 'true') {
      sql += " AND b.status = 'available' AND b.available_qty > 0 AND b.expiry_date > ?";
      params.push(todayIso);
    }
    if (q.search?.trim()) {
      const like = `%${q.search.trim()}%`;
      sql += ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR b.batch_code LIKE ?)';
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY b.expiry_date ASC LIMIT 200';
    const batches = db.raw.prepare(sql).all(...(params as string[]));
    return { batches, todayIso };
  });

  // Stock intake (new batch receipt / opening stock)
  app.post('/api/v1/inventory/intake', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:write');
    const body = StockIntakeSchema.parse(request.body);
    const normalizedExpiry = normalizeExpiryDate(body.expiryDate, body.expiryPrecision);
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const isExpired = normalizedExpiry <= todayIso;
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      const product = db.raw
        .prepare('SELECT id, name FROM products WHERE id = ? AND store_id = ?')
        .get(body.productId, auth.storeId) as { id: string; name: string } | undefined;
      if (!product) throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');

      const batchId = randomId('batch');
      const status = isExpired ? 'expired' : 'available';
      db.raw
        .prepare(`
          INSERT INTO batches (
            id, store_id, product_id, supplier_id, batch_code, expiry_date, expiry_precision,
            initial_qty, available_qty, quarantined_qty, returned_qty, cost_paise, mrp_paise,
            status, receipt_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, NULL, ?, ?)
        `)
        .run(
          batchId, auth.storeId, body.productId, body.supplierId ?? null, body.batchCode.trim(),
          normalizedExpiry, body.expiryPrecision, body.quantity, body.quantity,
          body.costPaise, body.mrpPaise, status, now, now
        );

      db.raw
        .prepare(`
          INSERT INTO inventory_movements (
            id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after,
            unit_cost_paise, source_type, source_id, reason, actor_id, idempotency_key, created_at
          ) VALUES (?, ?, ?, ?, 'purchase_receipt', ?, ?, ?, 'manual_intake', ?, ?, ?, NULL, ?)
        `)
        .run(
          randomId('mov'), auth.storeId, body.productId, batchId, body.quantity, body.quantity,
          body.costPaise, batchId, body.reason, auth.userId, now
        );

      writeAudit(db, {
        storeId: auth.storeId,
        actorId: auth.userId,
        actorName: auth.name,
        action: 'inventory.intake',
        entityType: 'batch',
        entityId: batchId,
        reason: body.reason,
        metadata: { productId: body.productId, batchCode: body.batchCode, qty: body.quantity, status },
      });

      return { batchId, status };
    });

    reply.status(201);
    return result;
  });

  // Authorized signed stock adjustment / quarantine
  app.post('/api/v1/inventory/adjustments', async (request) => {
    const auth = requirePermission(request, 'inventory:adjust');
    const body = StockAdjustmentSchema.parse(request.body);
    const now = new Date().toISOString();

    return db.transaction(() => {
      const batch = db.raw
        .prepare('SELECT id, product_id, available_qty, quarantined_qty, cost_paise, status, expiry_date FROM batches WHERE id = ? AND store_id = ?')
        .get(body.batchId, auth.storeId) as
        | { id: string; product_id: string; available_qty: number; quarantined_qty: number; cost_paise: number; status: string; expiry_date: string }
        | undefined;
      if (!batch) throw new AppError(404, 'NOT_FOUND', 'Batch not found.');

      const nextAvail = batch.available_qty + body.deltaQty;
      if (nextAvail < 0) {
        throw new AppError(409, 'NEGATIVE_STOCK', `Adjustment would result in negative stock (${nextAvail}).`);
      }

      let nextStatus = batch.status;
      if (body.movementType === 'quarantine') nextStatus = 'quarantined';
      else if (body.movementType === 'expired') nextStatus = 'expired';
      else if (body.movementType === 'restock_verified') {
        const todayIso = getStoreTodayIso(config.defaultTimezone);
        if (batch.expiry_date <= todayIso) {
          throw new AppError(409, 'CANNOT_RESTOCK_EXPIRED', 'Expired batches cannot be restored to sellable stock.');
        }
        nextStatus = nextAvail > 0 ? 'available' : 'depleted';
      } else if (nextAvail === 0 && batch.status === 'available') {
        nextStatus = 'depleted';
      }

      db.raw
        .prepare('UPDATE batches SET available_qty = ?, status = ?, updated_at = ? WHERE id = ? AND store_id = ?')
        .run(nextAvail, nextStatus, now, batch.id, auth.storeId);

      db.raw
        .prepare(`
          INSERT INTO inventory_movements (
            id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after,
            unit_cost_paise, source_type, source_id, reason, actor_id, idempotency_key, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'adjustment', ?, ?, ?, NULL, ?)
        `)
        .run(
          randomId('mov'), auth.storeId, batch.product_id, batch.id, body.movementType,
          body.deltaQty, nextAvail, batch.cost_paise, batch.id, body.reason, auth.userId, now
        );

      writeAudit(db, {
        storeId: auth.storeId,
        actorId: auth.userId,
        actorName: auth.name,
        action: 'inventory.adjusted',
        entityType: 'batch',
        entityId: batch.id,
        reason: body.reason,
        metadata: { before: batch.available_qty, delta: body.deltaQty, after: nextAvail, status: nextStatus },
      });

      return { ok: true, batchId: batch.id, availableQty: nextAvail, status: nextStatus };
    });
  });

  // Inventory movement ledger
  app.get('/api/v1/inventory/movements', async (request) => {
    const auth = requirePermission(request, 'inventory:read');
    const q = request.query as { productId?: string; limit?: string };
    const limit = Math.min(200, Math.max(10, Number(q.limit ?? 50) || 50));
    let sql = `
      SELECT m.*, p.name AS product_name, b.batch_code, u.name AS actor_name
      FROM inventory_movements m
      JOIN products p ON p.id = m.product_id
      JOIN batches b ON b.id = m.batch_id
      LEFT JOIN users u ON u.id = m.actor_id
      WHERE m.store_id = ?
    `;
    const params: unknown[] = [auth.storeId];
    if (q.productId) {
      sql += ' AND m.product_id = ?';
      params.push(q.productId);
    }
    sql += ' ORDER BY m.created_at DESC LIMIT ?';
    params.push(limit);
    return { movements: db.raw.prepare(sql).all(...(params as (string | number)[])) };
  });

  // Downloadable starter template (Excel / CSV / Marg / Busy)
  app.get('/api/v1/inventory/import/template', async (request, reply) => {
    requirePermission(request, 'inventory:import');
    const q = request.query as { format?: string; profile?: string };
    const format = (q.format ?? 'xlsx').toLowerCase();
    const profile = (q.profile ?? 'standard').toLowerCase();

    const headers =
      profile === 'marg'
        ? ['Item Code', 'Item Name', 'Group', 'B.No', 'Exp', 'Cl. Qty', 'P.Rate', 'MRP']
        : profile === 'busy'
        ? ['Item Code', 'Particulars', 'Group', 'Batch No', 'Expiry', 'Closing Stock', 'Pur. Rate', 'MRP']
        : ['sku', 'name', 'category', 'batch_code', 'expiry_date', 'quantity', 'cost_rs', 'mrp_rs'];

    const sampleRows = [
      ['MED-901', 'Paracetamol 650 mg Demo', 'Tablets', 'PCM27A01', profile === 'standard' ? '2027-08-31' : '08/27', 50, 22.5, 36.0],
      ['MED-902', 'Vitamin C Chewable Demo', 'Tablets', 'VTC27B09', profile === 'standard' ? '2027-11-30' : '11/27', 30, 48.0, 85.0],
    ];

    if (format === 'csv') {
      const csv = toCsv(headers, sampleRows);
      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="stock-template-${profile}.csv"`);
      return reply.send(csv);
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Stock Import');
    ws.addRow(headers).font = { bold: true };
    sampleRows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((c) => { c.width = 20; });
    const buf = await wb.xlsx.writeBuffer();
    reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    reply.header('Content-Disposition', `attachment; filename="stock-template-${profile}.xlsx"`);
    return reply.send(Buffer.from(buf));
  });

  // File Upload Import Preview supporting Excel (.xlsx), CSV, TXT, Marg ERP & Busy
  app.post('/api/v1/inventory/import/upload', async (request) => {
    requirePermission(request, 'inventory:import');
    const q = request.query as { profile?: ImportProfile };
    const profile: ImportProfile = q.profile && ['auto', 'standard', 'marg', 'busy'].includes(q.profile) ? q.profile : 'auto';
    const file = await request.file();
    if (!file) throw new AppError(400, 'NO_FILE', 'Please select an Excel (.xlsx) or CSV file.');

    const filename = (file.filename ?? '').toLowerCase();
    const buf = await file.toBuffer();
    if (buf.length > 5 * 1024 * 1024) {
      throw new AppError(400, 'FILE_TOO_LARGE', 'File must be smaller than 5 MB.');
    }

    let headers: string[] = [];
    const rawRows: Array<Record<string, unknown>> = [];

    if (filename.endsWith('.xlsx')) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as any);
      const ws = wb.worksheets[0];
      if (!ws) throw new AppError(400, 'EMPTY_SHEET', 'Excel workbook contains no sheets.');
      ws.eachRow((row, rowNumber) => {
        const vals = (row.values as unknown[]).slice(1).map((v) => {
          if (v && typeof v === 'object' && 'text' in (v as any)) return (v as any).text;
          if (v && typeof v === 'object' && 'result' in (v as any)) return (v as any).result;
          return v ?? '';
        });
        if (vals.every((v) => String(v ?? '').trim() === '')) return;
        if (headers.length === 0) {
          headers = vals.map((v) => String(v ?? '').trim());
        } else {
          const obj: Record<string, unknown> = {};
          headers.forEach((h, idx) => { obj[h] = vals[idx] ?? ''; });
          rawRows.push(obj);
        }
      });
    } else {
      const text = buf.toString('utf8');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        throw new AppError(400, 'EMPTY_CSV', 'File must contain a header row and at least one data row.');
      }
      const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
      headers = lines[0].split(sep).map((h) => h.replace(/^"|"$/g, '').trim());
      for (let i = 1; i < lines.length && i <= 500; i++) {
        const cols = lines[i].split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
        const obj: Record<string, unknown> = {};
        headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
        rawRows.push(obj);
      }
    }

    if (headers.length === 0 || rawRows.length === 0) {
      throw new AppError(400, 'EMPTY_FILE', 'No readable rows found in the uploaded file.');
    }

    return {
      filename: file.filename,
      ...mapAndValidateImportRows(headers, rawRows, profile),
    };
  });

  // CSV Bulk Import preview (paste text) — now supports Standard, Marg & Busy aliases too
  app.post('/api/v1/inventory/import/preview', async (request) => {
    requirePermission(request, 'inventory:import');
    const { csvText, profile = 'auto' } = request.body as { csvText?: string; profile?: ImportProfile };
    if (!csvText || typeof csvText !== 'string' || csvText.length > 500000) {
      throw new AppError(400, 'INVALID_CSV', 'Please provide CSV content under 500 KB.');
    }
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      throw new AppError(400, 'EMPTY_CSV', 'CSV must contain a header row and at least one data row.');
    }
    const sep = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(sep).map((h) => h.replace(/^"|"$/g, '').trim());
    const rawRows: Array<Record<string, unknown>> = [];
    for (let i = 1; i < lines.length && i <= 500; i++) {
      const cols = lines[i].split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
      const row: Record<string, unknown> = {};
      headers.forEach((h, idx) => { row[h] = cols[idx] ?? ''; });
      rawRows.push(row);
    }
    return mapAndValidateImportRows(headers, rawRows, profile);
  });

  // CSV Bulk Import commit (valid rows only, inside transaction)
  app.post('/api/v1/inventory/import/commit', async (request) => {
    const auth = requirePermission(request, 'inventory:import');
    const { rows } = request.body as {
      rows: Array<{
        sku: string; name: string; category: string; batch_code: string;
        expiry_date: string; quantity: number; cost_rs: number; mrp_rs: number;
      }>;
    };
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new AppError(400, 'EMPTY_IMPORT', 'No valid rows provided.');
    }
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const now = new Date().toISOString();
    let imported = 0;

    db.transaction(() => {
      for (const row of rows) {
        let prod = db.raw
          .prepare('SELECT id FROM products WHERE store_id = ? AND sku = ?')
          .get(auth.storeId, row.sku.trim()) as { id: string } | undefined;
        let productId = prod?.id;
        if (!productId) {
          productId = randomId('prod');
          db.raw
            .prepare(`
              INSERT INTO products (
                id, store_id, sku, barcode, name, category, pack_size, sale_unit, base_unit,
                reorder_level, gst_rate_bps, rx_required, is_active, version, created_at, updated_at
              ) VALUES (?, ?, ?, '', ?, ?, 10, 'strip', 'tablet', 40, 1200, 0, 1, 1, ?, ?)
            `)
            .run(productId, auth.storeId, row.sku.trim(), row.name.trim(), row.category.trim() || 'Tablets', now, now);
        }
        const exp = normalizeExpiryDate(row.expiry_date, 'day');
        const costPaise = Math.round(Number(row.cost_rs) * 100);
        const mrpPaise = Math.round(Number(row.mrp_rs) * 100);
        const qty = Math.trunc(Number(row.quantity));
        const bid = randomId('batch');
        const status = exp <= todayIso ? 'expired' : 'available';
        db.raw
          .prepare(`
            INSERT INTO batches (
              id, store_id, product_id, batch_code, expiry_date, expiry_precision,
              initial_qty, available_qty, quarantined_qty, returned_qty, cost_paise, mrp_paise,
              status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'day', ?, ?, 0, 0, ?, ?, ?, ?, ?)
          `)
          .run(bid, auth.storeId, productId, row.batch_code.trim(), exp, qty, qty, costPaise, mrpPaise, status, now, now);
        db.raw
          .prepare(`
            INSERT INTO inventory_movements (
              id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after,
              unit_cost_paise, source_type, source_id, reason, actor_id, created_at
            ) VALUES (?, ?, ?, ?, 'purchase_receipt', ?, ?, ?, 'csv_import', ?, 'Bulk CSV import', ?, ?)
          `)
          .run(randomId('mov'), auth.storeId, productId, bid, qty, qty, costPaise, bid, auth.userId, now);
        imported++;
      }
      writeAudit(db, {
        storeId: auth.storeId,
        actorId: auth.userId,
        actorName: auth.name,
        action: 'inventory.csv_imported',
        entityType: 'inventory',
        reason: `Imported ${imported} batch rows`,
      });
    });

    return { ok: true, imported };
  });

  // Stock Analysis endpoint
  app.get('/api/v1/analytics/stock', async (request) => {
    const auth = requirePermission(request, 'analytics:read');
    const q = request.query as { from?: string; to?: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const toIso = q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : todayIso;
    const fromIso = q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : addDaysIso(toIso, -6);

    const d30 = addDaysIso(todayIso, 30);
    const d60 = addDaysIso(todayIso, 60);
    const d90 = addDaysIso(todayIso, 90);

    // Inventory valuation by cost layer (NOT MRP)
    const valRow = db.raw
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? THEN available_qty * cost_paise ELSE 0 END), 0) AS active_value_paise,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? THEN available_qty ELSE 0 END), 0) AS active_units,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty * cost_paise ELSE 0 END), 0) AS near_expiry_value_paise,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty ELSE 0 END), 0) AS b0_30_units,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty * cost_paise ELSE 0 END), 0) AS b0_30_val,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty ELSE 0 END), 0) AS b31_60_units,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty * cost_paise ELSE 0 END), 0) AS b31_60_val,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty ELSE 0 END), 0) AS b61_90_units,
          COALESCE(SUM(CASE WHEN status = 'available' AND expiry_date > ? AND expiry_date <= ? THEN available_qty * cost_paise ELSE 0 END), 0) AS b61_90_val
        FROM batches WHERE store_id = ?
      `)
      .get(
        todayIso, todayIso,
        todayIso, d30,
        todayIso, d30, todayIso, d30,
        d30, d60, d30, d60,
        d60, d90, d60, d90,
        auth.storeId
      ) as Record<string, number>;

    // COGS & sold units in period
    const periodStats = db.raw
      .prepare(`
        SELECT
          COALESCE(SUM(cogs_paise), 0) AS cogs_paise
        FROM invoices
        WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
      `)
      .get(auth.storeId, fromIso, toIso) as { cogs_paise: number };

    const periodUnitsSold = (
      db.raw
        .prepare(`
          SELECT COALESCE(SUM(il.quantity - il.returned_qty), 0) AS qty
          FROM invoice_lines il
          JOIN invoices i ON i.id = il.invoice_id
          WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        `)
        .get(auth.storeId, fromIso, toIso) as { qty: number }
    ).qty;

    const turnover =
      valRow.active_value_paise > 0
        ? Math.round((periodStats.cogs_paise * 120) / valRow.active_value_paise) / 10 // annualized approx
        : null;
    const denom = valRow.active_units + periodUnitsSold;
    const sellThroughPct = denom > 0 ? Math.round((periodUnitsSold * 100) / denom) : null;

    // Stock movement trend (by day in range)
    const moveRows = db.raw
      .prepare(`
        SELECT
          date(created_at, '+5 hours', '+30 minutes') AS day_iso,
          COALESCE(SUM(CASE WHEN qty_delta > 0 THEN qty_delta ELSE 0 END), 0) AS stock_in,
          COALESCE(SUM(CASE WHEN qty_delta < 0 THEN ABS(qty_delta) ELSE 0 END), 0) AS stock_out
        FROM inventory_movements
        WHERE store_id = ? AND date(created_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        GROUP BY day_iso
        ORDER BY day_iso ASC
      `)
      .all(auth.storeId, fromIso, toIso) as Array<{ day_iso: string; stock_in: number; stock_out: number }>;

    const moveMap = new Map(moveRows.map((m) => [m.day_iso, m]));
    const movement = [];
    let cursor = fromIso;
    let guard = 0;
    while (cursor <= toIso && guard < 40) {
      const m = moveMap.get(cursor);
      movement.push({
        date: cursor,
        label: cursor.slice(5),
        stockIn: m?.stock_in ?? 0,
        stockOut: m?.stock_out ?? 0,
      });
      cursor = addDaysIso(cursor, 1);
      guard++;
    }

    // Inventory by category (base units)
    const byCategory = db.raw
      .prepare(`
        SELECT p.category, COALESCE(SUM(CASE WHEN b.status = 'available' AND b.expiry_date > ? THEN b.available_qty ELSE 0 END), 0) AS units
        FROM products p
        LEFT JOIN batches b ON b.product_id = p.id
        WHERE p.store_id = ? AND p.is_active = 1
        GROUP BY p.category
        ORDER BY units DESC
      `)
      .all(todayIso, auth.storeId) as Array<{ category: string; units: number }>;

    // High demand
    const highDemand = db.raw
      .prepare(`
        SELECT p.id, p.name, COALESCE(SUM(il.quantity - il.returned_qty), 0) AS units_sold
        FROM invoice_lines il
        JOIN invoices i ON i.id = il.invoice_id
        JOIN products p ON p.id = il.product_id
        WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        GROUP BY p.id
        ORDER BY units_sold DESC
        LIMIT 5
      `)
      .all(auth.storeId, fromIso, toIso);

    // Slow-moving stock
    const slowMoving = db.raw
      .prepare(`
        SELECT
          p.id,
          p.name,
          COALESCE(SUM(CASE WHEN b.status = 'available' AND b.expiry_date > ? THEN b.available_qty ELSE 0 END), 0) AS stock_qty,
          MAX(date(i.issued_at, '+5 hours', '+30 minutes')) AS last_sale_date
        FROM products p
        LEFT JOIN batches b ON b.product_id = p.id
        LEFT JOIN invoice_lines il ON il.product_id = p.id
        LEFT JOIN invoices i ON i.id = il.invoice_id
        WHERE p.store_id = ? AND p.is_active = 1
        GROUP BY p.id
        HAVING stock_qty > 0
        ORDER BY COALESCE(last_sale_date, '1970-01-01') ASC, stock_qty DESC
        LIMIT 5
      `)
      .all(todayIso, auth.storeId) as Array<{ id: string; name: string; stock_qty: number; last_sale_date: string | null }>;

    return {
      period: { from: fromIso, to: toIso },
      kpis: {
        inventoryValuePaise: valRow.active_value_paise,
        turnoverRatio: turnover,
        sellThroughPct,
        nearExpiryValuePaise: valRow.near_expiry_value_paise,
      },
      movement,
      byCategory: byCategory.map((c) => ({
        category: c.category,
        units: c.units,
        pct: valRow.active_units > 0 ? Math.round((c.units * 100) / valRow.active_units) : 0,
      })),
      highDemand,
      slowMoving: slowMoving.map((s) => ({
        ...s,
        daysSinceLastSale: s.last_sale_date
          ? Math.max(0, Math.round((Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${s.last_sale_date}T00:00:00Z`)) / 86400000))
          : null,
      })),
      expiryRisk: [
        { band: '0 – 30 days', window: '30', units: valRow.b0_30_units, valuePaise: valRow.b0_30_val, tone: 'danger' },
        { band: '31 – 60 days', window: '60', units: valRow.b31_60_units, valuePaise: valRow.b31_60_val, tone: 'warning' },
        { band: '61 – 90 days', window: '90', units: valRow.b61_90_units, valuePaise: valRow.b61_90_val, tone: 'success' },
      ],
    };
  });
}
