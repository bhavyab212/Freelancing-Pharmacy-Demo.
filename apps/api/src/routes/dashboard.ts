import type { FastifyInstance } from 'fastify';
import { getStoreTodayIso, hasPermission } from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission, requireAuth } from '../auth/middleware.js';
import { config } from '../config.js';

function addDaysIso(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export function registerDashboardRoutes(app: FastifyInstance, db: DbInstance): void {
  app.get('/api/v1/dashboard', async (request) => {
    const auth = requirePermission(request, 'dashboard:read');
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const weekStartIso = addDaysIso(todayIso, -6);
    const prevWeekStartIso = addDaysIso(todayIso, -13);
    const prevWeekEndIso = addDaysIso(todayIso, -7);
    const nearExpiryIso = addDaysIso(todayIso, 30);

    // Physical vs sellable stock by product
    const productStats = db.raw
      .prepare(`
        SELECT
          p.id,
          p.name,
          p.sale_unit,
          p.reorder_level,
          COALESCE(SUM(CASE WHEN b.status = 'available' AND b.expiry_date > ? THEN b.available_qty ELSE 0 END), 0) AS sellable_qty,
          COALESCE(SUM(b.available_qty + b.quarantined_qty), 0) AS physical_qty,
          MIN(CASE WHEN b.status = 'available' AND b.available_qty > 0 THEN b.expiry_date ELSE NULL END) AS earliest_expiry
        FROM products p
        LEFT JOIN batches b ON b.product_id = p.id AND b.store_id = p.store_id
        WHERE p.store_id = ? AND p.is_active = 1
        GROUP BY p.id
      `)
      .all(todayIso, auth.storeId) as Array<{
        id: string; name: string; sale_unit: string; reorder_level: number;
        sellable_qty: number; physical_qty: number; earliest_expiry: string | null;
      }>;

    let totalPhysicalUnits = 0;
    let totalSellableUnits = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let expiringSoonCount = 0;
    let outOfStockCount = 0;
    const lowStockItems: Array<{ id: string; name: string; currentStock: number; reorderLevel: number; unit: string }> = [];

    for (const ps of productStats) {
      totalPhysicalUnits += ps.physical_qty;
      totalSellableUnits += ps.sellable_qty;
      if (ps.sellable_qty === 0) {
        outOfStockCount++;
        lowStockItems.push({ id: ps.id, name: ps.name, currentStock: 0, reorderLevel: ps.reorder_level, unit: ps.sale_unit });
      } else if (ps.earliest_expiry && ps.earliest_expiry <= nearExpiryIso) {
        expiringSoonCount++;
      } else if (ps.sellable_qty <= ps.reorder_level) {
        lowStockCount++;
        lowStockItems.push({ id: ps.id, name: ps.name, currentStock: ps.sellable_qty, reorderLevel: ps.reorder_level, unit: ps.sale_unit });
      } else {
        inStockCount++;
      }
    }

    lowStockItems.sort((a, b) => a.currentStock - b.currentStock);

    // This week vs previous week sales (subtracting customer refunds)
    const weekSales = db.raw
      .prepare(`
        SELECT
          COALESCE(SUM(net_total_paise), 0) AS sales_paise,
          COUNT(*) AS invoice_count
        FROM invoices
        WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
      `)
      .get(auth.storeId, weekStartIso, todayIso) as { sales_paise: number; invoice_count: number };

    const prevWeekSales = db.raw
      .prepare(`
        SELECT COALESCE(SUM(net_total_paise), 0) AS sales_paise
        FROM invoices
        WHERE store_id = ? AND date(issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
      `)
      .get(auth.storeId, prevWeekStartIso, prevWeekEndIso) as { sales_paise: number };

    const weekItemsSold = (
      db.raw
        .prepare(`
          SELECT COALESCE(SUM(il.quantity - il.returned_qty), 0) AS qty
          FROM invoice_lines il
          JOIN invoices i ON i.id = il.invoice_id
          WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        `)
        .get(auth.storeId, weekStartIso, todayIso) as { qty: number }
    ).qty;

    // Daily trend for last 7 days
    const dailyRows = db.raw
      .prepare(`
        SELECT
          date(i.issued_at, '+5 hours', '+30 minutes') AS day_iso,
          COALESCE(SUM(i.net_total_paise), 0) AS sales_paise,
          COUNT(DISTINCT i.id) AS bills
        FROM invoices i
        WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        GROUP BY day_iso
      `)
      .all(auth.storeId, weekStartIso, todayIso) as Array<{ day_iso: string; sales_paise: number; bills: number }>;

    const dailyItemsRows = db.raw
      .prepare(`
        SELECT
          date(i.issued_at, '+5 hours', '+30 minutes') AS day_iso,
          COALESCE(SUM(il.quantity - il.returned_qty), 0) AS items
        FROM invoice_lines il
        JOIN invoices i ON i.id = il.invoice_id
        WHERE i.store_id = ? AND date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ?
        GROUP BY day_iso
      `)
      .all(auth.storeId, weekStartIso, todayIso) as Array<{ day_iso: string; items: number }>;

    const dailyMap = new Map(dailyRows.map((r) => [r.day_iso, r]));
    const itemsMap = new Map(dailyItemsRows.map((r) => [r.day_iso, r.items]));
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weeklyTrend = [];
    for (let i = 6; i >= 0; i--) {
      const dIso = addDaysIso(todayIso, -i);
      const dt = new Date(`${dIso}T00:00:00Z`);
      const entry = dailyMap.get(dIso);
      weeklyTrend.push({
        date: dIso,
        label: dayNames[dt.getUTCDay()],
        salesPaise: entry?.sales_paise ?? 0,
        bills: entry?.bills ?? 0,
        itemsSold: itemsMap.get(dIso) ?? 0,
      });
    }

    const todayEntry = weeklyTrend[weeklyTrend.length - 1];

    // High demand medicines (last 7 days vs prior 7 days)
    const highDemand = db.raw
      .prepare(`
        SELECT
          p.id,
          p.name,
          COALESCE(SUM(CASE WHEN date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ? THEN (il.quantity - il.returned_qty) ELSE 0 END), 0) AS sold_current,
          COALESCE(SUM(CASE WHEN date(i.issued_at, '+5 hours', '+30 minutes') BETWEEN ? AND ? THEN (il.quantity - il.returned_qty) ELSE 0 END), 0) AS sold_prev
        FROM products p
        LEFT JOIN invoice_lines il ON il.product_id = p.id
        LEFT JOIN invoices i ON i.id = il.invoice_id AND i.store_id = p.store_id
        WHERE p.store_id = ?
        GROUP BY p.id
        HAVING sold_current > 0
        ORDER BY sold_current DESC
        LIMIT 5
      `)
      .all(weekStartIso, todayIso, prevWeekStartIso, prevWeekEndIso, auth.storeId) as Array<{
        id: string; name: string; sold_current: number; sold_prev: number;
      }>;

    // Recent sales
    const recentSales = db.raw
      .prepare(`
        SELECT
          i.id,
          i.invoice_number,
          i.issued_at,
          i.net_total_paise,
          i.status,
          i.customer_name_snapshot,
          (SELECT GROUP_CONCAT(il2.product_name_snapshot, ', ')
           FROM (SELECT product_name_snapshot FROM invoice_lines WHERE invoice_id = i.id LIMIT 3) il2) AS medicines,
          (SELECT COALESCE(SUM(quantity), 0) FROM invoice_lines WHERE invoice_id = i.id) AS item_count
        FROM invoices i
        WHERE i.store_id = ?
        ORDER BY i.issued_at DESC
        LIMIT 5
      `)
      .all(auth.storeId);

    // Alerts (unread first)
    const notifications = db.raw
      .prepare(`
        SELECT id, type, severity, title, message, link, is_read, created_at
        FROM notifications
        WHERE store_id = ?
        ORDER BY is_read ASC, created_at DESC
        LIMIT 5
      `)
      .all(auth.storeId);

    const unreadCount = (
      db.raw
        .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE store_id = ? AND is_read = 0')
        .get(auth.storeId) as { cnt: number }
    ).cnt;

    const salesGrowthPct =
      prevWeekSales.sales_paise > 0
        ? Math.round(((weekSales.sales_paise - prevWeekSales.sales_paise) * 1000) / prevWeekSales.sales_paise) / 10
        : null;

    return {
      todayIso,
      kpis: {
        totalPhysicalUnits,
        totalSellableUnits,
        weekItemsSold,
        stockLeftPct: totalPhysicalUnits > 0 ? Math.round((totalSellableUnits / totalPhysicalUnits) * 100) : 0,
        weekSalesPaise: weekSales.sales_paise,
        salesGrowthPct,
        totalActiveSkus: productStats.length,
      },
      today: {
        date: todayIso,
        salesPaise: todayEntry?.salesPaise ?? 0,
        itemsSold: todayEntry?.itemsSold ?? 0,
        billsGenerated: todayEntry?.bills ?? 0,
      },
      weeklyTrend,
      lowStockCount: lowStockItems.length,
      lowStockItems: lowStockItems.slice(0, 5),
      highDemand: highDemand.map((h) => ({
        id: h.id,
        name: h.name,
        sold: h.sold_current,
        growthPct: h.sold_prev > 0 ? Math.round(((h.sold_current - h.sold_prev) * 100) / h.sold_prev) : null,
      })),
      recentSales,
      stockDonut: {
        totalSkus: productStats.length,
        segments: [
          { key: 'in_stock', label: 'In Stock', count: inStockCount, color: '#07843D' },
          { key: 'low_stock', label: 'Low Stock', count: lowStockCount, color: '#EAB308' },
          { key: 'expiring_soon', label: 'Expiring Soon', count: expiringSoonCount, color: '#7434D7' },
          { key: 'out_of_stock', label: 'Out of Stock', count: outOfStockCount, color: '#94A3B8' },
        ],
      },
      notifications,
      unreadCount,
    };
  });

  app.get('/api/v1/notifications', async (request) => {
    const auth = requireAuth(request);
    const rows = db.raw
      .prepare('SELECT id, type, severity, title, message, link, is_read, created_at FROM notifications WHERE store_id = ? ORDER BY is_read ASC, created_at DESC LIMIT 50')
      .all(auth.storeId);
    const unreadCount = (db.raw.prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE store_id = ? AND is_read = 0').get(auth.storeId) as { cnt: number }).cnt;
    return { notifications: rows, unreadCount };
  });

  app.post('/api/v1/notifications/:id/read', async (request) => {
    const auth = requireAuth(request);
    const { id } = request.params as { id: string };
    db.raw.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND store_id = ?').run(id, auth.storeId);
    return { ok: true };
  });

  app.post('/api/v1/notifications/read-all', async (request) => {
    const auth = requireAuth(request);
    db.raw.prepare('UPDATE notifications SET is_read = 1 WHERE store_id = ?').run(auth.storeId);
    return { ok: true };
  });

  app.get('/api/v1/search', async (request) => {
    const auth = requireAuth(request);
    const q = String((request.query as { q?: string }).q ?? '').trim();
    if (!q) {
      return { products: [], batches: [], suppliers: [], invoices: [] };
    }
    const like = `%${q}%`;
    const products = hasPermission(auth.role, 'inventory:read')
      ? db.raw
          .prepare('SELECT id, name, sku, barcode, category FROM products WHERE store_id = ? AND is_active = 1 AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ? OR generic_name LIKE ?) LIMIT 6')
          .all(auth.storeId, like, like, like, like)
      : [];
    const batches = hasPermission(auth.role, 'inventory:read')
      ? db.raw
          .prepare('SELECT b.id, b.batch_code, b.expiry_date, b.available_qty, p.name AS product_name FROM batches b JOIN products p ON p.id = b.product_id WHERE b.store_id = ? AND b.batch_code LIKE ? LIMIT 5')
          .all(auth.storeId, like)
      : [];
    const suppliers = hasPermission(auth.role, 'purchases:read')
      ? db.raw
          .prepare('SELECT id, name, contact_person FROM suppliers WHERE store_id = ? AND is_active = 1 AND name LIKE ? LIMIT 5')
          .all(auth.storeId, like)
      : [];
    const invoices = hasPermission(auth.role, 'sales:read')
      ? db.raw
          .prepare('SELECT id, invoice_number, customer_name_snapshot, net_total_paise FROM invoices WHERE store_id = ? AND (invoice_number LIKE ? OR customer_name_snapshot LIKE ?) ORDER BY issued_at DESC LIMIT 5')
          .all(auth.storeId, like, like)
      : [];

    return { products, batches, suppliers, invoices };
  });
}
