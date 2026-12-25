import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { getStoreTodayIso, sanitizeFilename, toCsv } from '@sharma/shared';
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

const REPORT_TYPES = [
  { id: 'sales_summary', name: 'Sales Summary', category: 'Sales', description: 'Finalized invoices, taxes, discounts and net totals.' },
  { id: 'stock_valuation', name: 'Stock Valuation', category: 'Inventory', description: 'Remaining eligible batch quantities valued at cost.' },
  { id: 'purchase_register', name: 'Purchase Register', category: 'Purchases', description: 'Purchase orders, statuses, totals and payables.' },
  { id: 'gst_summary', name: 'GST Summary', category: 'Tax & Returns', description: 'Informational internal GST breakdown (not for statutory filing).' },
  { id: 'expiry_returns', name: 'Expiry & Returns', category: 'Inventory', description: 'Expired/near-expiry batches and pending returns.' },
  { id: 'supplier_outstanding', name: 'Supplier Outstanding', category: 'Purchases', description: 'Payable balances per supplier.' },
  { id: 'customer_credit', name: 'Customer Credit Aging', category: 'Sales', description: 'Receivable balances for named customers.' },
  { id: 'stock_movements', name: 'Stock Movement Ledger', category: 'Inventory', description: 'Append-only inventory audit ledger.' },
];

function buildReportData(db: DbInstance, storeId: string, type: string, fromIso: string, toIso: string): {
  title: string; headers: string[]; rows: Array<Array<string | number>>;
} {
  const todayIso = getStoreTodayIso(config.defaultTimezone);
  switch (type) {
    case 'sales_summary': {
      const data = db.raw
        .prepare(`
          SELECT invoice_number, date(issued_at, '+5 hours', '+30 minutes') AS inv_date, customer_name_snapshot,
                 payment_mode, status, taxable_paise, tax_paise, net_total_paise, due_paise
          FROM invoices
          WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
          ORDER BY issued_at DESC
        `)
        .all(storeId, fromIso, toIso) as Array<Record<string, unknown>>;
      return {
        title: `Sales Summary (${fromIso} to ${toIso})`,
        headers: ['Invoice No.', 'Date', 'Customer', 'Payment Mode', 'Status', 'Taxable (INR)', 'Tax (INR)', 'Net Total (INR)', 'Due (INR)'],
        rows: data.map((r) => [
          String(r.invoice_number), String(r.inv_date), String(r.customer_name_snapshot),
          String(r.payment_mode), String(r.status),
          Number((Number(r.taxable_paise) / 100).toFixed(2)),
          Number((Number(r.tax_paise) / 100).toFixed(2)),
          Number((Number(r.net_total_paise) / 100).toFixed(2)),
          Number((Number(r.due_paise) / 100).toFixed(2)),
        ]),
      };
    }
    case 'stock_valuation': {
      const data = db.raw
        .prepare(`
          SELECT p.sku, p.name, p.category, b.batch_code, b.expiry_date, b.available_qty, b.cost_paise, b.mrp_paise, b.status
          FROM batches b
          JOIN products p ON p.id = b.product_id
          WHERE b.store_id = ? AND b.available_qty > 0
          ORDER BY p.name ASC, b.expiry_date ASC
        `)
        .all(storeId) as Array<Record<string, unknown>>;
      return {
        title: `Stock Valuation (as of ${todayIso})`,
        headers: ['SKU', 'Medicine', 'Category', 'Batch', 'Expiry', 'Qty', 'Cost/Unit (INR)', 'Valuation (INR)', 'MRP (INR)', 'Status'],
        rows: data.map((r) => [
          String(r.sku), String(r.name), String(r.category), String(r.batch_code), String(r.expiry_date),
          Number(r.available_qty),
          Number((Number(r.cost_paise) / 100).toFixed(2)),
          Number(((Number(r.available_qty) * Number(r.cost_paise)) / 100).toFixed(2)),
          Number((Number(r.mrp_paise) / 100).toFixed(2)),
          String(r.status),
        ]),
      };
    }
    case 'purchase_register': {
      const data = db.raw
        .prepare(`
          SELECT po.po_number, po.order_date, s.name AS supplier_name, po.status, po.payment_status,
                 po.subtotal_paise, po.tax_paise, po.total_paise, po.paid_paise
          FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
          WHERE po.store_id = ? AND po.order_date BETWEEN ? AND ?
          ORDER BY po.order_date DESC
        `)
        .all(storeId, fromIso, toIso) as Array<Record<string, unknown>>;
      return {
        title: `Purchase Register (${fromIso} to ${toIso})`,
        headers: ['PO No.', 'Order Date', 'Supplier', 'Status', 'Payment', 'Subtotal (INR)', 'Tax (INR)', 'Total (INR)', 'Paid (INR)'],
        rows: data.map((r) => [
          String(r.po_number), String(r.order_date), String(r.supplier_name), String(r.status), String(r.payment_status),
          Number((Number(r.subtotal_paise) / 100).toFixed(2)),
          Number((Number(r.tax_paise) / 100).toFixed(2)),
          Number((Number(r.total_paise) / 100).toFixed(2)),
          Number((Number(r.paid_paise) / 100).toFixed(2)),
        ]),
      };
    }
    case 'gst_summary': {
      const data = db.raw
        .prepare(`
          SELECT il.gst_rate_bps,
                 SUM(il.taxable_paise) AS taxable,
                 SUM(il.tax_paise) AS tax,
                 SUM(il.total_paise) AS total
          FROM invoice_lines il
          JOIN invoices i ON i.id = il.invoice_id
          WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
          GROUP BY il.gst_rate_bps
          ORDER BY il.gst_rate_bps ASC
        `)
        .all(storeId, fromIso, toIso) as Array<Record<string, unknown>>;
      return {
        title: `GST Summary - Informational Only (${fromIso} to ${toIso})`,
        headers: ['GST Slab (%)', 'Taxable Value (INR)', 'CGST (INR)', 'SGST (INR)', 'Total Tax (INR)', 'Gross Total (INR)'],
        rows: data.map((r) => {
          const tax = Number(r.tax);
          return [
            `${(Number(r.gst_rate_bps) / 100).toFixed(2)}%`,
            Number((Number(r.taxable) / 100).toFixed(2)),
            Number((Math.floor(tax / 2) / 100).toFixed(2)),
            Number(((tax - Math.floor(tax / 2)) / 100).toFixed(2)),
            Number((tax / 100).toFixed(2)),
            Number((Number(r.total) / 100).toFixed(2)),
          ];
        }),
      };
    }
    case 'expiry_returns': {
      const d90 = addDaysIso(todayIso, 90);
      const data = db.raw
        .prepare(`
          SELECT p.name, b.batch_code, b.expiry_date, b.available_qty, b.quarantined_qty, b.cost_paise, b.status
          FROM batches b JOIN products p ON p.id = b.product_id
          WHERE b.store_id = ? AND (b.expiry_date <= ? OR b.status IN ('expired', 'quarantined')) AND (b.available_qty > 0 OR b.quarantined_qty > 0)
          ORDER BY b.expiry_date ASC
        `)
        .all(storeId, d90) as Array<Record<string, unknown>>;
      return {
        title: `Expiry & Returns Report (as of ${todayIso})`,
        headers: ['Medicine', 'Batch', 'Expiry Date', 'Available Qty', 'Quarantined Qty', 'Cost Value (INR)', 'Status'],
        rows: data.map((r) => [
          String(r.name), String(r.batch_code), String(r.expiry_date),
          Number(r.available_qty), Number(r.quarantined_qty),
          Number((((Number(r.available_qty) + Number(r.quarantined_qty)) * Number(r.cost_paise)) / 100).toFixed(2)),
          String(r.status),
        ]),
      };
    }
    case 'supplier_outstanding': {
      const data = db.raw
        .prepare(`
          SELECT s.name, COUNT(po.id) AS orders, COALESCE(SUM(po.total_paise), 0) AS total, COALESCE(SUM(po.paid_paise), 0) AS paid
          FROM suppliers s
          LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.status != 'cancelled'
          WHERE s.store_id = ?
          GROUP BY s.id ORDER BY (total - paid) DESC
        `)
        .all(storeId) as Array<Record<string, unknown>>;
      return {
        title: `Supplier Outstanding Balances`,
        headers: ['Supplier', 'Orders', 'Total Billed (INR)', 'Paid (INR)', 'Outstanding (INR)'],
        rows: data.map((r) => [
          String(r.name), Number(r.orders),
          Number((Number(r.total) / 100).toFixed(2)),
          Number((Number(r.paid) / 100).toFixed(2)),
          Number(((Number(r.total) - Number(r.paid)) / 100).toFixed(2)),
        ]),
      };
    }
    case 'customer_credit': {
      const data = db.raw
        .prepare(`
          SELECT c.customer_code, c.name, COUNT(i.id) AS invoices, SUM(i.due_paise) AS due
          FROM customers c JOIN invoices i ON i.customer_id = c.id
          WHERE c.store_id = ? AND i.due_paise > 0
          GROUP BY c.id ORDER BY due DESC
        `)
        .all(storeId) as Array<Record<string, unknown>>;
      return {
        title: `Customer Credit Aging`,
        headers: ['Code', 'Customer', 'Open Invoices', 'Balance Due (INR)'],
        rows: data.map((r) => [String(r.customer_code), String(r.name), Number(r.invoices), Number((Number(r.due) / 100).toFixed(2))]),
      };
    }
    case 'stock_movements': {
      const data = db.raw
        .prepare(`
          SELECT m.created_at, p.name, b.batch_code, m.movement_type, m.qty_delta, m.balance_after, m.reason
          FROM inventory_movements m
          JOIN products p ON p.id = m.product_id
          JOIN batches b ON b.id = m.batch_id
          WHERE m.store_id = ? AND date(m.created_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
          ORDER BY m.created_at DESC LIMIT 200
        `)
        .all(storeId, fromIso, toIso) as Array<Record<string, unknown>>;
      return {
        title: `Stock Movement Ledger (${fromIso} to ${toIso})`,
        headers: ['Timestamp', 'Medicine', 'Batch', 'Type', 'Delta', 'Balance After', 'Reason'],
        rows: data.map((r) => [
          String(r.created_at), String(r.name), String(r.batch_code),
          String(r.movement_type), Number(r.qty_delta), Number(r.balance_after), String(r.reason),
        ]),
      };
    }
    default:
      throw new AppError(404, 'UNKNOWN_REPORT', `Unknown report type: ${type}`);
  }
}

export function registerReportRoutes(app: FastifyInstance, db: DbInstance): void {
  app.get('/api/v1/reports', async (request) => {
    const auth = requirePermission(request, 'reports:read');
    const q = request.query as { from?: string; to?: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const toIso = q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : todayIso;
    const fromIso = q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : addDaysIso(toIso, -27);

    const salesRow = db.raw
      .prepare(`
        SELECT COALESCE(SUM(net_total_paise), 0) AS net_sales,
               COALESCE(SUM(taxable_paise), 0) AS taxable_sales,
               COALESCE(SUM(cogs_paise), 0) AS cogs,
               COUNT(*) AS invoices
        FROM invoices
        WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
      `)
      .get(auth.storeId, fromIso, toIso) as { net_sales: number; taxable_sales: number; cogs: number; invoices: number };

    const purchasesRow = db.raw
      .prepare("SELECT COALESCE(SUM(total_paise), 0) AS total FROM purchase_orders WHERE store_id = ? AND status != 'cancelled' AND order_date BETWEEN ? AND ?")
      .get(auth.storeId, fromIso, toIso) as { total: number };

    const grossProfitPaise = salesRow.taxable_sales - salesRow.cogs;

    // Payment breakdown (reconciled by payment_mode)
    const payRows = db.raw
      .prepare(`
        SELECT payment_mode, COALESCE(SUM(net_total_paise), 0) AS total
        FROM invoices
        WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        GROUP BY payment_mode
      `)
      .all(auth.storeId, fromIso, toIso) as Array<{ payment_mode: string; total: number }>;

    const totalForShare = payRows.reduce((acc, r) => acc + r.total, 0);
    const colorMap: Record<string, string> = { cash: '#07843D', upi: '#1769D2', card: '#EAB308', credit: '#7434D7', mixed: '#64748B' };
    const paymentBreakdown = payRows.map((p) => ({
      mode: p.payment_mode,
      label: p.payment_mode.toUpperCase(),
      amountPaise: p.total,
      pct: totalForShare > 0 ? Math.round((p.total * 1000) / totalForShare) / 10 : 0,
      color: colorMap[p.payment_mode] ?? '#64748B',
    }));

    // 4-week grouped Sales vs Purchases bars
    const weeks = [];
    for (let w = 3; w >= 0; w--) {
      const wEnd = addDaysIso(toIso, -w * 7);
      const wStart = addDaysIso(wEnd, -6);
      const ws = (
        db.raw.prepare("SELECT COALESCE(SUM(net_total_paise), 0) AS t FROM invoices WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?")
          .get(auth.storeId, wStart, wEnd) as { t: number }
      ).t;
      const wp = (
        db.raw.prepare("SELECT COALESCE(SUM(total_paise), 0) AS t FROM purchase_orders WHERE store_id = ? AND status != 'cancelled' AND order_date BETWEEN ? AND ?")
          .get(auth.storeId, wStart, wEnd) as { t: number }
      ).t;
      weeks.push({
        label: `Week ${4 - w}`,
        range: `${wStart.slice(5)} to ${wEnd.slice(5)}`,
        salesPaise: ws,
        purchasesPaise: wp,
      });
    }

    const lastGenerated = db.raw
      .prepare('SELECT report_type, MAX(generated_at) AS last_at FROM report_exports WHERE store_id = ? GROUP BY report_type')
      .all(auth.storeId) as Array<{ report_type: string; last_at: string }>;
    const lastMap = new Map(lastGenerated.map((r) => [r.report_type, r.last_at]));

    return {
      period: { from: fromIso, to: toIso },
      kpis: {
        netSalesPaise: salesRow.net_sales,
        purchasesPaise: purchasesRow.total,
        grossProfitPaise,
        invoices: salesRow.invoices,
      },
      weeklyComparison: weeks,
      paymentBreakdown,
      library: REPORT_TYPES.map((rt) => ({
        ...rt,
        lastGeneratedAt: lastMap.get(rt.id) ?? null,
      })),
    };
  });

  app.get('/api/v1/reports/:type/preview', async (request) => {
    const auth = requirePermission(request, 'reports:read');
    const { type } = request.params as { type: string };
    const q = request.query as { from?: string; to?: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const toIso = q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : todayIso;
    const fromIso = q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : addDaysIso(toIso, -27);
    const report = buildReportData(db, auth.storeId, type, fromIso, toIso);
    return { ...report, period: { from: fromIso, to: toIso }, generatedAt: new Date().toISOString() };
  });

  app.get('/api/v1/reports/:type/export', async (request, reply) => {
    const auth = requirePermission(request, 'reports:export');
    const { type } = request.params as { type: string };
    const q = request.query as { from?: string; to?: string; format?: string };
    const format = (q.format ?? 'xlsx').toLowerCase();
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const toIso = q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : todayIso;
    const fromIso = q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : addDaysIso(toIso, -27);

    const report = buildReportData(db, auth.storeId, type, fromIso, toIso);
    const now = new Date().toISOString();

    db.raw
      .prepare('INSERT INTO report_exports (id, store_id, report_type, format, period_label, generated_by, generated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(randomId('exp'), auth.storeId, type, format, `${fromIso} to ${toIso}`, auth.userId, now);

    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'report.exported', entityType: 'report', entityId: type,
      metadata: { format, fromIso, toIso },
    });

    if (format === 'csv') {
      const csv = toCsv(report.headers, report.rows);
      const filename = sanitizeFilename(`${type}-${fromIso}-to-${toIso}.csv`);
      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return reply.send(csv);
    }

    // True XLSX format via ExcelJS
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Sharma Medical Store';
    const sheet = workbook.addWorksheet(type.slice(0, 31));
    sheet.addRow([report.title]);
    sheet.addRow([`Generated: ${now} (Internal Demo Report — Verify Before Statutory Use)`]);
    sheet.addRow([]);
    const headerRow = sheet.addRow(report.headers);
    headerRow.font = { bold: true };
    for (const r of report.rows) {
      sheet.addRow(r);
    }
    sheet.columns.forEach((col) => { col.width = 18; });

    const buf = await workbook.xlsx.writeBuffer();
    const filename = sanitizeFilename(`${type}-${fromIso}-to-${toIso}.xlsx`);
    reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    return reply.send(Buffer.from(buf));
  });
}
