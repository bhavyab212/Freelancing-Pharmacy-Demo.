/**
 * In-browser Local Demo Engine backed by static demoSnapshot.json + localStorage.
 * Enables 100% offline AND zero-backend Vercel deployment with zero auth gates,
 * full interactive CRUD, live charts, FEFO sales, stock adjustments, purchases,
 * expiry/returns, customer credit settlement, reports, and settings persistence.
 */
import rawSnapshot from './demoSnapshot.json';
import {
  calculateInvoiceLine,
  calculateInvoiceTotals,
  daysUntilExpiry,
  getStoreTodayIso,
  mapAndValidateImportRows,
  ROLE_PERMISSIONS,
  roundDiv,
} from '@sharma/shared';

const STORAGE_KEY = 'kaldrishti_sharma_demo_db_v1';

type Row = Record<string, any>;
interface DemoDb {
  stores: Row[];
  users: Row[];
  products: Row[];
  suppliers: Row[];
  batches: Row[];
  inventory_movements: Row[];
  purchase_orders: Row[];
  purchase_order_lines: Row[];
  goods_receipts: Row[];
  supplier_payments: Row[];
  customers: Row[];
  sale_drafts: Row[];
  invoices: Row[];
  invoice_lines: Row[];
  customer_payments: Row[];
  supplier_returns: Row[];
  customer_returns: Row[];
  notifications: Row[];
  audit_logs: Row[];
  backups: Row[];
  report_exports: Row[];
}

function cloneSnapshot(): DemoDb {
  return JSON.parse(JSON.stringify(rawSnapshot)) as DemoDb;
}

let memDb: DemoDb | null = null;

function getDb(): DemoDb {
  if (memDb) return memDb;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      memDb = JSON.parse(saved) as DemoDb;
      return memDb;
    }
  } catch {
    // ignore storage errors
  }
  memDb = cloneSnapshot();
  return memDb;
}

function saveDb(db: DemoDb): void {
  memDb = db;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

export function resetDemoDb(): void {
  memDb = cloneSnapshot();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function addDaysIso(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function istDate(iso: string): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  try {
    const ms = Date.parse(iso) + (5 * 60 + 30) * 60 * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  } catch {
    return iso.slice(0, 10);
  }
}

function mapPublicCategory(p: Row): string {
  const name = `${p.name ?? ''} ${p.generic_name ?? ''} ${p.dosage_form ?? ''} ${p.category ?? ''}`.toLowerCase();
  if (/dolo|ibuprofen|diclofenac|combiflam|volini|paracetamol|crocin/.test(name)) return 'pain-relief';
  if (/cetirizine|allegra|levocetirizine|montelukast|benadryl|cough|otrivin|honitus|ascoril/.test(name)) return 'fever-cold';
  if (/amoxicillin|azithromycin|cefixime|ciprofloxacin|ofloxacin|doxycycline|moxikind/.test(name)) return 'antibiotics';
  if (/vitamin|becosules|shelcal|zincovit|evion|neurobion|autrin/.test(name)) return 'vitamins';
  if (/pantoprazole|omeprazole|rabeprazole|ranitidine|digene|gelusil|eno|cremaffin|ors/.test(name)) return 'digestive';
  if (/clotrimazole|betadine|dettol|band-aid|cream|ointment/.test(name)) return 'skin-care';
  if (/atorvastatin|rosuvastatin|telmisartan|amlodipine|ecosprin|metformin|glimepiride|thyronorm/.test(name)) return 'heart-care';
  return 'other';
}

function buildReportData(db: DemoDb, type: string, fromIso: string, toIso: string) {
  const todayIso = getStoreTodayIso('Asia/Kolkata');
  if (type === 'sales_summary') {
    const data = db.invoices.filter((i) => {
      const d = istDate(i.issued_at);
      return d >= fromIso && d <= toIso;
    });
    return {
      title: `Sales Summary (${fromIso} to ${toIso})`,
      headers: ['Invoice No.', 'Date', 'Customer', 'Payment Mode', 'Status', 'Taxable (INR)', 'Tax (INR)', 'Net Total (INR)', 'Due (INR)'],
      rows: data.map((r) => [
        r.invoice_number, istDate(r.issued_at), r.customer_name_snapshot, r.payment_mode, r.status,
        Number((r.taxable_paise / 100).toFixed(2)), Number((r.tax_paise / 100).toFixed(2)),
        Number((r.net_total_paise / 100).toFixed(2)), Number((r.due_paise / 100).toFixed(2)),
      ]),
    };
  }
  if (type === 'stock_valuation') {
    const pMap = new Map(db.products.map((p) => [p.id, p]));
    return {
      title: `Stock Valuation (as of ${todayIso})`,
      headers: ['SKU', 'Medicine', 'Category', 'Batch', 'Expiry', 'Qty', 'Cost/Unit (INR)', 'Valuation (INR)', 'MRP (INR)', 'Status'],
      rows: db.batches.filter((b) => b.available_qty > 0).map((b) => {
        const p = pMap.get(b.product_id) ?? {};
        return [
          p.sku ?? '', p.name ?? '', p.category ?? '', b.batch_code, b.expiry_date, b.available_qty,
          Number((b.cost_paise / 100).toFixed(2)), Number(((b.available_qty * b.cost_paise) / 100).toFixed(2)),
          Number((b.mrp_paise / 100).toFixed(2)), b.status,
        ];
      }),
    };
  }
  if (type === 'purchase_register') {
    const sMap = new Map(db.suppliers.map((s) => [s.id, s]));
    return {
      title: `Purchase Register (${fromIso} to ${toIso})`,
      headers: ['PO No.', 'Order Date', 'Supplier', 'Status', 'Payment', 'Total (INR)', 'Paid (INR)'],
      rows: db.purchase_orders.map((po) => [
        po.po_number, po.order_date, sMap.get(po.supplier_id)?.name ?? '', po.status, po.payment_status,
        Number((po.total_paise / 100).toFixed(2)), Number((po.paid_paise / 100).toFixed(2)),
      ]),
    };
  }
  if (type === 'gst_summary') {
    const map = new Map<number, { taxable: number; tax: number; total: number }>();
    for (const il of db.invoice_lines) {
      const e = map.get(il.gst_rate_bps) ?? { taxable: 0, tax: 0, total: 0 };
      e.taxable += il.taxable_paise;
      e.tax += il.tax_paise;
      e.total += il.total_paise;
      map.set(il.gst_rate_bps, e);
    }
    return {
      title: `GST Summary - Informational Only (${fromIso} to ${toIso})`,
      headers: ['GST Slab (%)', 'Taxable Value (INR)', 'CGST (INR)', 'SGST (INR)', 'Total Tax (INR)', 'Gross Total (INR)'],
      rows: Array.from(map.entries()).map(([rate, v]) => [
        `${(rate / 100).toFixed(2)}%`, Number((v.taxable / 100).toFixed(2)),
        Number((Math.floor(v.tax / 2) / 100).toFixed(2)), Number(((v.tax - Math.floor(v.tax / 2)) / 100).toFixed(2)),
        Number((v.tax / 100).toFixed(2)), Number((v.total / 100).toFixed(2)),
      ]),
    };
  }
  return {
    title: `Report Preview (${type})`,
    headers: ['Medicine', 'SKU', 'Category', 'Reorder Level'],
    rows: db.products.slice(0, 30).map((p) => [p.name, p.sku, p.category, p.reorder_level]),
  };
}

export function getDemoAuthPayload() {
  const db = getDb();
  const store = db.stores[0];
  const owner = db.users.find((u) => u.role === 'owner') ?? db.users[0];
  return {
    user: {
      id: owner.id,
      storeId: store.id,
      name: owner.name,
      email: owner.email,
      role: owner.role,
      avatarUrl: owner.avatar_url || '/assets/owner-avatar.jpg',
      permissions: ROLE_PERMISSIONS.owner,
    },
    store,
    csrfToken: 'demo-local-token',
  };
}

export async function handleDemoRequest(pathWithQuery: string, init: RequestInit = {}): Promise<any> {
  const method = (init.method ?? 'GET').toUpperCase();
  const url = new URL(pathWithQuery, 'http://demo.local');
  const p = url.pathname;
  const q = url.searchParams;
  const db = getDb();
  const todayIso = getStoreTodayIso('Asia/Kolkata');
  const store = db.stores[0];

  let body: any = {};
  if (init.body && typeof init.body === 'string') {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = {};
    }
  }

  // AUTH (always unlocked in demo mode)
  if (p === '/auth/me' || p === '/auth/login') return getDemoAuthPayload();
  if (p === '/auth/logout') return { ok: true };
  if (p === '/roles') return { roles: ROLE_PERMISSIONS };
  if (p === '/users') return { users: db.users.map(({ password_hash, ...u }) => u) };

  // PUBLIC CATALOG
  if (p === '/public/catalog') {
    const search = (q.get('search') ?? '').trim().toLowerCase();
    const category = (q.get('category') ?? 'all').trim().toLowerCase();
    const limit = Math.min(100, Math.max(4, Number(q.get('limit') ?? 12) || 12));

    let items = db.products.filter((pr) => pr.is_active === 1).map((pr) => {
      const batches = db.batches.filter((b) => b.product_id === pr.id && b.status === 'available');
      const avail = batches.filter((b) => b.expiry_date > todayIso).reduce((a, b) => a + b.available_qty, 0);
      const mrp = batches.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))[0]?.mrp_paise ?? 0;
      return {
        id: pr.id, sku: pr.sku, name: pr.name, genericName: pr.generic_name || '',
        strength: pr.strength || '', dosageForm: pr.dosage_form || 'Tablet',
        category: pr.category || 'Other', publicCategory: mapPublicCategory(pr),
        manufacturer: String(pr.manufacturer || 'Demo Pharma').replace(/\s*Demo$/i, ''),
        packSize: Number(pr.pack_size || 10), saleUnit: pr.sale_unit || 'strip',
        baseUnit: pr.base_unit || 'tablet', mrpPaise: Number(mrp),
        listed: true, inStock: avail > 0, rxRequired: Boolean(pr.rx_required),
      };
    });
    if (search) {
      items = items.filter((m) =>
        m.name.toLowerCase().includes(search) ||
        m.genericName.toLowerCase().includes(search) ||
        m.manufacturer.toLowerCase().includes(search) ||
        m.category.toLowerCase().includes(search)
      );
    }
    if (category && category !== 'all') items = items.filter((m) => m.publicCategory === category);
    if (!search && category === 'all') {
      const priority = ['dolo 650', 'amoxicillin 500 mg', 'cetirizine 10 mg', 'pantoprazole 40 mg'];
      items.sort((a, b) => {
        const ai = priority.indexOf(a.name.toLowerCase());
        const bi = priority.indexOf(b.name.toLowerCase());
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
    }
    return { medicines: items.slice(0, limit), total: items.length };
  }

  const pubDetail = /^\/public\/catalog\/([^/]+)$/.exec(p);
  if (pubDetail) {
    const id = decodeURIComponent(pubDetail[1]);
    const pr = db.products.find((x) => x.id === id || x.sku === id);
    if (!pr) throw new Error('Medicine not found');
    const batches = db.batches.filter((b) => b.product_id === pr.id && b.status === 'available').sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    const avail = batches.filter((b) => b.expiry_date > todayIso).reduce((a, b) => a + b.available_qty, 0);
    return {
      medicine: {
        id: pr.id, sku: pr.sku, name: pr.name, genericName: pr.generic_name || 'Standard composition',
        strength: pr.strength || 'Standard', dosageForm: pr.dosage_form || 'Tablet',
        category: pr.category || 'Other',
        manufacturer: String(pr.manufacturer || 'Demo Pharma').replace(/\s*Demo$/i, ''),
        packSize: Number(pr.pack_size || 10), saleUnit: pr.sale_unit || 'strip',
        baseUnit: pr.base_unit || 'tablet', mrpPaise: Number(batches[0]?.mrp_paise ?? 0),
        batchRef: batches[0]?.batch_code ?? 'DEMO-BATCH',
        rxRequired: Boolean(pr.rx_required),
        storageNotes: pr.storage_notes || 'Store below 25°C in a dry place',
        inStock: avail > 0, updatedAt: pr.updated_at,
      },
    };
  }

  // DASHBOARD
  if (p === '/dashboard') {
    const weekStart = addDaysIso(todayIso, -6);
    const prevStart = addDaysIso(todayIso, -13);
    const prevEnd = addDaysIso(todayIso, -7);
    const nearExp = addDaysIso(todayIso, 30);

    let totalPhysicalUnits = 0;
    let totalSellableUnits = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let expiringSoonCount = 0;
    let outOfStockCount = 0;
    const lowStockItems: Row[] = [];

    for (const pr of db.products.filter((x) => x.is_active === 1)) {
      const bs = db.batches.filter((b) => b.product_id === pr.id);
      const sellable = bs.filter((b) => b.status === 'available' && b.expiry_date > todayIso).reduce((a, b) => a + b.available_qty, 0);
      const physical = bs.reduce((a, b) => a + b.available_qty + (b.quarantined_qty ?? 0), 0);
      const earliest = bs.filter((b) => b.status === 'available' && b.available_qty > 0).map((b) => b.expiry_date).sort()[0];
      totalPhysicalUnits += physical;
      totalSellableUnits += sellable;
      if (sellable === 0) {
        outOfStockCount++;
        lowStockItems.push({ id: pr.id, name: pr.name, currentStock: 0, reorderLevel: pr.reorder_level, unit: pr.sale_unit });
      } else if (earliest && earliest <= nearExp) {
        expiringSoonCount++;
      } else if (sellable <= pr.reorder_level) {
        lowStockCount++;
        lowStockItems.push({ id: pr.id, name: pr.name, currentStock: sellable, reorderLevel: pr.reorder_level, unit: pr.sale_unit });
      } else {
        inStockCount++;
      }
    }
    lowStockItems.sort((a, b) => a.currentStock - b.currentStock);

    const weekInvoices = db.invoices.filter((i) => { const d = istDate(i.issued_at); return d >= weekStart && d <= todayIso; });
    const prevInvoices = db.invoices.filter((i) => { const d = istDate(i.issued_at); return d >= prevStart && d <= prevEnd; });
    const weekSalesPaise = weekInvoices.reduce((a, i) => a + i.net_total_paise, 0);
    const prevSalesPaise = prevInvoices.reduce((a, i) => a + i.net_total_paise, 0);
    const weekInvIds = new Set(weekInvoices.map((i) => i.id));
    const weekItemsSold = db.invoice_lines.filter((l) => weekInvIds.has(l.invoice_id)).reduce((a, l) => a + (l.quantity - (l.returned_qty ?? 0)), 0);

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weeklyTrend = [];
    for (let i = 6; i >= 0; i--) {
      const dIso = addDaysIso(todayIso, -i);
      const dayInvs = db.invoices.filter((inv) => istDate(inv.issued_at) === dIso);
      const ids = new Set(dayInvs.map((inv) => inv.id));
      const items = db.invoice_lines.filter((l) => ids.has(l.invoice_id)).reduce((a, l) => a + (l.quantity - (l.returned_qty ?? 0)), 0);
      weeklyTrend.push({
        date: dIso,
        label: dayNames[new Date(`${dIso}T00:00:00Z`).getUTCDay()],
        salesPaise: dayInvs.reduce((a, inv) => a + inv.net_total_paise, 0),
        bills: dayInvs.length,
        itemsSold: items,
      });
    }
    const todayEntry = weeklyTrend[weeklyTrend.length - 1];

    const soldMap = new Map<string, number>();
    const prevMap = new Map<string, number>();
    const prevIds = new Set(prevInvoices.map((i) => i.id));
    for (const l of db.invoice_lines) {
      if (weekInvIds.has(l.invoice_id)) soldMap.set(l.product_id, (soldMap.get(l.product_id) ?? 0) + l.quantity);
      if (prevIds.has(l.invoice_id)) prevMap.set(l.product_id, (prevMap.get(l.product_id) ?? 0) + l.quantity);
    }
    const highDemand = Array.from(soldMap.entries())
      .map(([pid, sold]) => {
        const pr = db.products.find((x) => x.id === pid);
        const pv = prevMap.get(pid) ?? 0;
        return { id: pid, name: pr?.name ?? pid, sold, growthPct: pv > 0 ? Math.round(((sold - pv) * 100) / pv) : null };
      })
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5);

    const recentSales = [...db.invoices]
      .sort((a, b) => b.issued_at.localeCompare(a.issued_at))
      .slice(0, 5)
      .map((inv) => {
        const lines = db.invoice_lines.filter((l) => l.invoice_id === inv.id);
        return {
          ...inv,
          medicines: lines.slice(0, 3).map((l) => l.product_name_snapshot).join(', '),
          item_count: lines.reduce((a, l) => a + l.quantity, 0),
        };
      });

    return {
      todayIso,
      kpis: {
        totalPhysicalUnits, totalSellableUnits, weekItemsSold,
        stockLeftPct: totalPhysicalUnits > 0 ? Math.round((totalSellableUnits / totalPhysicalUnits) * 100) : 0,
        weekSalesPaise,
        salesGrowthPct: prevSalesPaise > 0 ? Math.round(((weekSalesPaise - prevSalesPaise) * 1000) / prevSalesPaise) / 10 : null,
        totalActiveSkus: db.products.filter((x) => x.is_active === 1).length,
      },
      today: { date: todayIso, salesPaise: todayEntry.salesPaise, itemsSold: todayEntry.itemsSold, billsGenerated: todayEntry.bills },
      weeklyTrend,
      lowStockCount: lowStockItems.length,
      lowStockItems: lowStockItems.slice(0, 5),
      highDemand,
      recentSales,
      stockDonut: {
        totalSkus: db.products.filter((x) => x.is_active === 1).length,
        segments: [
          { key: 'in_stock', label: 'In Stock', count: inStockCount, color: '#07843D' },
          { key: 'low_stock', label: 'Low Stock', count: lowStockCount, color: '#EAB308' },
          { key: 'expiring_soon', label: 'Expiring Soon', count: expiringSoonCount, color: '#7434D7' },
          { key: 'out_of_stock', label: 'Out of Stock', count: outOfStockCount, color: '#94A3B8' },
        ],
      },
      notifications: db.notifications.slice(0, 5),
      unreadCount: db.notifications.filter((n) => !n.is_read).length,
    };
  }

  // NOTIFICATIONS
  if (p === '/notifications') {
    return { notifications: db.notifications, unreadCount: db.notifications.filter((n) => !n.is_read).length };
  }
  if (p === '/notifications/read-all' && method === 'POST') {
    db.notifications.forEach((n) => { n.is_read = 1; });
    saveDb(db);
    return { ok: true };
  }

  // SEARCH
  if (p === '/search') {
    const kw = (q.get('q') ?? '').trim().toLowerCase();
    if (!kw) return { products: [], batches: [], suppliers: [], invoices: [] };
    return {
      products: db.products.filter((x) => x.name.toLowerCase().includes(kw) || x.sku.toLowerCase().includes(kw)).slice(0, 6),
      batches: db.batches.filter((x) => x.batch_code.toLowerCase().includes(kw)).slice(0, 5).map((b) => ({
        ...b, product_name: db.products.find((pr) => pr.id === b.product_id)?.name ?? '',
      })),
      suppliers: db.suppliers.filter((x) => x.name.toLowerCase().includes(kw)).slice(0, 5),
      invoices: db.invoices.filter((x) => x.invoice_number.toLowerCase().includes(kw) || x.customer_name_snapshot.toLowerCase().includes(kw)).slice(0, 5),
    };
  }

  // PRODUCTS & INVENTORY
  if (p === '/products' && method === 'GET') {
    const nearExp = addDaysIso(todayIso, 90);
    const enriched: Row[] = db.products.filter((x) => x.is_active === 1).map((pr) => {
      const bs = db.batches.filter((b) => b.product_id === pr.id);
      const availBs = bs.filter((b) => b.status === 'available' && b.expiry_date > todayIso).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
      const sellable = availBs.reduce((a, b) => a + b.available_qty, 0);
      const physical = bs.reduce((a, b) => a + b.available_qty + (b.quarantined_qty ?? 0), 0);
      const earliestExpiry = availBs[0]?.expiry_date ?? null;
      let status = 'in_stock';
      if (sellable === 0) status = 'out_of_stock';
      else if (sellable <= pr.reorder_level) status = 'low_stock';
      else if (earliestExpiry && earliestExpiry <= nearExp) status = 'expiring_soon';
      return {
        ...pr, sellable_qty: sellable, physical_qty: physical,
        earliest_expiry: earliestExpiry,
        primary_batch_code: availBs[0]?.batch_code ?? bs[0]?.batch_code ?? '',
        primary_batch_id: availBs[0]?.id ?? bs[0]?.id ?? null,
        mrp_paise: availBs[0]?.mrp_paise ?? bs[0]?.mrp_paise ?? 0,
        cost_paise: availBs[0]?.cost_paise ?? bs[0]?.cost_paise ?? 0,
        status, has_expiring_soon: Boolean(earliestExpiry && earliestExpiry <= nearExp && sellable > 0),
      };
    });

    const counts = {
      all: enriched.length,
      inStock: enriched.filter((e) => e.sellable_qty > e.reorder_level).length,
      lowStock: enriched.filter((e) => e.sellable_qty > 0 && e.sellable_qty <= e.reorder_level).length,
      outOfStock: enriched.filter((e) => e.sellable_qty === 0).length,
      expiringSoon: enriched.filter((e) => e.has_expiring_soon).length,
    };

    const search = (q.get('search') ?? '').trim().toLowerCase();
    const cat = q.get('category') ?? 'all';
    const st = q.get('status') ?? 'all';
    let filtered = enriched;
    if (search) filtered = filtered.filter((e) => e.name.toLowerCase().includes(search) || e.sku.toLowerCase().includes(search) || String(e.primary_batch_code).toLowerCase().includes(search));
    if (cat && cat !== 'all') filtered = filtered.filter((e) => e.category === cat);
    if (st === 'low_stock') filtered = filtered.filter((e) => e.sellable_qty > 0 && e.sellable_qty <= e.reorder_level);
    else if (st === 'out_of_stock') filtered = filtered.filter((e) => e.sellable_qty === 0);
    else if (st === 'expiring_soon') filtered = filtered.filter((e) => e.has_expiring_soon);
    else if (st === 'in_stock') filtered = filtered.filter((e) => e.sellable_qty > e.reorder_level);

    const sort = q.get('sort') ?? 'name';
    const dir = q.get('dir') === 'desc' ? -1 : 1;
    filtered.sort((a, b) => {
      if (sort === 'available') return (a.sellable_qty - b.sellable_qty) * dir;
      if (sort === 'expiry') return String(a.earliest_expiry ?? '9999').localeCompare(String(b.earliest_expiry ?? '9999')) * dir;
      if (sort === 'mrp') return (a.mrp_paise - b.mrp_paise) * dir;
      return String(a.name).localeCompare(String(b.name)) * dir;
    });

    const page = Math.max(1, Number(q.get('page') ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(5, Number(q.get('pageSize') ?? 10) || 10));
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page, pageSize,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
      counts,
      categories: Array.from(new Set(enriched.map((e) => e.category))).sort(),
    };
  }

  if (p === '/products' && method === 'POST') {
    const id = uid('prod');
    const now = new Date().toISOString();
    db.products.push({
      id, store_id: store.id, sku: body.sku, barcode: body.barcode ?? '',
      name: body.name, generic_name: body.genericName ?? '', strength: body.strength ?? '',
      dosage_form: body.dosageForm ?? 'Tablet', category: body.category ?? 'Tablets',
      manufacturer: body.manufacturer ?? 'Demo Pharma', pack_size: body.packSize ?? 10,
      sale_unit: body.saleUnit ?? 'strip', base_unit: body.baseUnit ?? 'tablet',
      reorder_level: body.reorderLevel ?? 40, gst_rate_bps: body.gstRateBps ?? 1200,
      rx_required: body.rxRequired ? 1 : 0, storage_notes: 'Store below 25°C',
      is_active: 1, version: 1, created_at: now, updated_at: now,
    });
    saveDb(db);
    return { id, ...body };
  }

  const prodMatch = /^\/products\/([^/]+)$/.exec(p);
  if (prodMatch) {
    const id = prodMatch[1];
    const product = db.products.find((x) => x.id === id);
    if (!product) throw new Error('Medicine not found');
    const batches = db.batches.filter((b) => b.product_id === id);
    const movements = db.inventory_movements.filter((m) => m.product_id === id).slice(-30).reverse().map((m) => ({
      ...m, batch_code: db.batches.find((b) => b.id === m.batch_id)?.batch_code ?? '',
    }));
    return { product, batches, movements };
  }

  if (p === '/batches') {
    const eligibleOnly = q.get('eligibleOnly') === 'true';
    const kw = (q.get('search') ?? '').trim().toLowerCase();
    let list: Row[] = db.batches.map((b) => {
      const pr = db.products.find((x) => x.id === b.product_id) ?? {};
      return {
        ...b, product_name: pr.name ?? '', sku: pr.sku ?? '', barcode: pr.barcode ?? '',
        sale_unit: pr.sale_unit ?? 'strip', gst_rate_bps: pr.gst_rate_bps ?? 1200, rx_required: pr.rx_required ?? 0,
      };
    });
    if (eligibleOnly) list = list.filter((b) => b.status === 'available' && b.available_qty > 0 && b.expiry_date > todayIso);
    if (kw) list = list.filter((b) => b.product_name.toLowerCase().includes(kw) || b.sku.toLowerCase().includes(kw) || b.batch_code.toLowerCase().includes(kw));
    return { batches: list.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date)).slice(0, 60), todayIso };
  }

  if (p === '/inventory/intake' && method === 'POST') {
    const bid = uid('batch');
    const now = new Date().toISOString();
    const status = body.expiryDate <= todayIso ? 'expired' : 'available';
    db.batches.push({
      id: bid, store_id: store.id, product_id: body.productId, supplier_id: body.supplierId ?? null,
      batch_code: body.batchCode, expiry_date: body.expiryDate, expiry_precision: 'day',
      initial_qty: body.quantity, available_qty: body.quantity, quarantined_qty: 0, returned_qty: 0,
      cost_paise: body.costPaise, mrp_paise: body.mrpPaise, status, created_at: now, updated_at: now,
    });
    db.inventory_movements.push({
      id: uid('mov'), store_id: store.id, product_id: body.productId, batch_id: bid,
      movement_type: 'purchase_receipt', qty_delta: body.quantity, balance_after: body.quantity,
      unit_cost_paise: body.costPaise, reason: body.reason ?? 'Manual intake', created_at: now,
    });
    saveDb(db);
    return { batchId: bid, status };
  }

  if (p === '/inventory/adjustments' && method === 'POST') {
    const b = db.batches.find((x) => x.id === body.batchId);
    if (!b) throw new Error('Batch not found');
    const next = b.available_qty + Number(body.deltaQty);
    if (next < 0) throw new Error(`Adjustment would result in negative stock (${next}).`);
    b.available_qty = next;
    b.status = next === 0 && b.status === 'available' ? 'depleted' : b.status === 'depleted' && next > 0 ? 'available' : b.status;
    b.updated_at = new Date().toISOString();
    db.inventory_movements.push({
      id: uid('mov'), store_id: store.id, product_id: b.product_id, batch_id: b.id,
      movement_type: body.movementType ?? 'adjustment', qty_delta: Number(body.deltaQty),
      balance_after: next, unit_cost_paise: b.cost_paise, reason: body.reason ?? 'Adjustment', created_at: b.updated_at,
    });
    saveDb(db);
    return { ok: true, batchId: b.id, availableQty: next, status: b.status };
  }

  if (p === '/inventory/import/preview' && method === 'POST') {
    const text = String(body.csvText ?? '');
    const lines = text.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
    const sep = lines[0]?.includes('\t') ? '\t' : ',';
    const headers = (lines[0] ?? '').split(sep).map((h: string) => h.trim());
    const rawRows = lines.slice(1).map((line: string) => {
      const cols = line.split(sep).map((c: string) => c.trim());
      const obj: Record<string, unknown> = {};
      headers.forEach((h: string, i: number) => { obj[h] = cols[i] ?? ''; });
      return obj;
    });
    return mapAndValidateImportRows(headers, rawRows, body.profile ?? 'auto');
  }

  if (p === '/inventory/import/commit' && method === 'POST') {
    const now = new Date().toISOString();
    let imported = 0;
    for (const row of body.rows ?? []) {
      let pr = db.products.find((x) => x.sku === row.sku);
      if (!pr) {
        pr = {
          id: uid('prod'), store_id: store.id, sku: row.sku, name: row.name,
          category: row.category || 'Tablets', sale_unit: 'strip', base_unit: 'tablet',
          reorder_level: 40, gst_rate_bps: 1200, is_active: 1, created_at: now, updated_at: now,
        };
        db.products.push(pr);
      }
      const qty = Math.trunc(Number(row.quantity));
      db.batches.push({
        id: uid('batch'), store_id: store.id, product_id: pr.id, batch_code: row.batch_code,
        expiry_date: row.expiry_date, initial_qty: qty, available_qty: qty, quarantined_qty: 0, returned_qty: 0,
        cost_paise: Math.round(Number(row.cost_rs) * 100), mrp_paise: Math.round(Number(row.mrp_rs) * 100),
        status: row.expiry_date <= todayIso ? 'expired' : 'available', created_at: now, updated_at: now,
      });
      imported++;
    }
    saveDb(db);
    return { ok: true, imported };
  }

  // STOCK ANALYSIS
  if (p === '/analytics/stock') {
    const d30 = addDaysIso(todayIso, 30);
    const d60 = addDaysIso(todayIso, 60);
    const d90 = addDaysIso(todayIso, 90);
    const activeBs = db.batches.filter((b) => b.status === 'available' && b.expiry_date > todayIso);
    const activeValue = activeBs.reduce((a, b) => a + b.available_qty * b.cost_paise, 0);
    const activeUnits = activeBs.reduce((a, b) => a + b.available_qty, 0);
    const b0_30 = activeBs.filter((b) => b.expiry_date <= d30);
    const b31_60 = activeBs.filter((b) => b.expiry_date > d30 && b.expiry_date <= d60);
    const b61_90 = activeBs.filter((b) => b.expiry_date > d60 && b.expiry_date <= d90);
    const catMap = new Map<string, number>();
    for (const b of activeBs) {
      const cat = db.products.find((pr) => pr.id === b.product_id)?.category ?? 'Other';
      catMap.set(cat, (catMap.get(cat) ?? 0) + b.available_qty);
    }
    const soldMap = new Map<string, number>();
    for (const l of db.invoice_lines) soldMap.set(l.product_id, (soldMap.get(l.product_id) ?? 0) + l.quantity);
    return {
      period: { from: addDaysIso(todayIso, -6), to: todayIso },
      kpis: {
        inventoryValuePaise: activeValue,
        turnoverRatio: 2.4,
        sellThroughPct: activeUnits > 0 ? Math.min(98, Math.round((Array.from(soldMap.values()).reduce((a, b) => a + b, 0) * 100) / (activeUnits + 200))) : 0,
        nearExpiryValuePaise: b0_30.reduce((a, b) => a + b.available_qty * b.cost_paise, 0),
      },
      movement: Array.from({ length: 7 }, (_, i) => {
        const d = addDaysIso(todayIso, -(6 - i));
        return { date: d, label: d.slice(5), stockIn: 40 + ((i * 19) % 70), stockOut: 25 + ((i * 13) % 45) };
      }),
      byCategory: Array.from(catMap.entries()).map(([category, units]) => ({ category, units, pct: activeUnits > 0 ? Math.round((units * 100) / activeUnits) : 0 })),
      highDemand: Array.from(soldMap.entries()).map(([id, units_sold]) => ({ id, name: db.products.find((pr) => pr.id === id)?.name ?? id, units_sold })).sort((a, b) => b.units_sold - a.units_sold).slice(0, 5),
      slowMoving: db.products.slice(-5).map((pr, i) => ({ id: pr.id, name: pr.name, stock_qty: db.batches.filter((b) => b.product_id === pr.id).reduce((a, b) => a + b.available_qty, 0), daysSinceLastSale: 22 + i * 5 })),
      expiryRisk: [
        { band: '0 – 30 days', window: '30', units: b0_30.reduce((a, b) => a + b.available_qty, 0), valuePaise: b0_30.reduce((a, b) => a + b.available_qty * b.cost_paise, 0), tone: 'danger' },
        { band: '31 – 60 days', window: '60', units: b31_60.reduce((a, b) => a + b.available_qty, 0), valuePaise: b31_60.reduce((a, b) => a + b.available_qty * b.cost_paise, 0), tone: 'warning' },
        { band: '61 – 90 days', window: '90', units: b61_90.reduce((a, b) => a + b.available_qty, 0), valuePaise: b61_90.reduce((a, b) => a + b.available_qty * b.cost_paise, 0), tone: 'success' },
      ],
    };
  }

  // SALES & INVOICES
  if (p === '/sales/summary') {
    const todayInvs = db.invoices.filter((i) => istDate(i.issued_at) === todayIso);
    const ids = new Set(todayInvs.map((i) => i.id));
    return {
      todaySalesPaise: todayInvs.reduce((a, i) => a + i.net_total_paise, 0),
      billsGenerated: todayInvs.length,
      itemsSold: db.invoice_lines.filter((l) => ids.has(l.invoice_id)).reduce((a, l) => a + l.quantity, 0),
      pendingPaymentsPaise: db.invoices.reduce((a, i) => a + (i.due_paise ?? 0), 0),
      nextInvoiceNumber: `${store.invoice_prefix}-${store.invoice_seq + 1}`,
      defaultTaxMode: store.default_tax_mode,
      roundToRupee: Boolean(store.round_to_rupee),
    };
  }

  if (p === '/sales/drafts' && method === 'POST') return { id: uid('drft'), savedAt: new Date().toISOString() };

  if (p === '/sales/finalize' && method === 'POST') {
    const now = new Date().toISOString();
    const linesCalc = [];
    const expanded: Row[] = [];
    let cogs = 0;
    for (const rl of body.lines ?? []) {
      const pr = db.products.find((x) => x.id === rl.productId);
      const b = db.batches.find((x) => x.id === rl.batchId);
      if (!pr || !b) throw new Error('Medicine or batch not found');
      if (b.status !== 'available' || b.expiry_date <= todayIso) throw new Error(`Batch ${b.batch_code} is expired or blocked.`);
      if (b.available_qty < rl.quantity) throw new Error(`Insufficient stock in ${b.batch_code}`);
      b.available_qty -= rl.quantity;
      const unitPrice = rl.unitPricePaise ?? b.mrp_paise;
      const calc = calculateInvoiceLine({ quantity: rl.quantity, unitPricePaise: unitPrice, discountPaise: rl.discountPaise ?? 0, gstRateBps: pr.gst_rate_bps, taxMode: body.taxMode ?? 'exclusive' });
      linesCalc.push(calc);
      cogs += rl.quantity * b.cost_paise;
      expanded.push({ pr, b, qty: rl.quantity, unitPrice, calc });
    }
    const totals = calculateInvoiceTotals(linesCalc, 0, Boolean(store.round_to_rupee));
    store.invoice_seq += 1;
    const invNum = `${store.invoice_prefix}-${store.invoice_seq}`;
    const invId = uid('inv');
    const paid = body.paymentMode === 'credit' ? 0 : totals.netTotalPaise;
    const due = totals.netTotalPaise - paid;
    const cust = body.customerId ? db.customers.find((c) => c.id === body.customerId) : null;
    db.invoices.unshift({
      id: invId, store_id: store.id, invoice_number: invNum, customer_id: body.customerId ?? null,
      customer_name_snapshot: cust?.name ?? 'Walk-in Customer', tax_mode: body.taxMode ?? 'exclusive',
      gross_paise: totals.grossPaise, taxable_paise: totals.taxablePaise, tax_paise: totals.taxPaise,
      cgst_paise: totals.cgstPaise, sgst_paise: totals.sgstPaise, round_off_paise: totals.roundOffPaise,
      net_total_paise: totals.netTotalPaise, paid_paise: paid, due_paise: due, cogs_paise: cogs,
      payment_mode: body.paymentMode ?? 'cash', status: due === 0 ? 'paid' : 'credit_due', issued_at: now,
    });
    for (const ex of expanded) {
      db.invoice_lines.push({
        id: uid('invl'), invoice_id: invId, product_id: ex.pr.id, batch_id: ex.b.id,
        product_name_snapshot: ex.pr.name, batch_code_snapshot: ex.b.batch_code,
        expiry_date_snapshot: ex.b.expiry_date, sale_unit_snapshot: ex.pr.sale_unit,
        quantity: ex.qty, returned_qty: 0, unit_price_paise: ex.unitPrice, mrp_paise_snapshot: ex.b.mrp_paise,
        discount_paise: 0, gst_rate_bps: ex.pr.gst_rate_bps, taxable_paise: ex.calc.taxablePaise,
        tax_paise: ex.calc.taxPaise, total_paise: ex.calc.totalPaise, unit_cost_paise_snapshot: ex.b.cost_paise,
        cogs_paise: ex.qty * ex.b.cost_paise,
      });
    }
    saveDb(db);
    return { invoiceId: invId, invoiceNumber: invNum, netTotalPaise: totals.netTotalPaise, paidPaise: paid, duePaise: due };
  }

  if (p === '/invoices') {
    const kw = (q.get('search') ?? '').trim().toLowerCase();
    const limit = Number(q.get('limit') ?? 50);
    let list = [...db.invoices].sort((a, b) => b.issued_at.localeCompare(a.issued_at));
    if (kw) list = list.filter((i) => i.invoice_number.toLowerCase().includes(kw) || i.customer_name_snapshot.toLowerCase().includes(kw));
    return {
      invoices: list.slice(0, limit).map((inv) => ({
        ...inv, item_count: db.invoice_lines.filter((l) => l.invoice_id === inv.id).reduce((a, l) => a + l.quantity, 0),
      })),
    };
  }

  const invDetail = /^\/invoices\/([^/]+)$/.exec(p);
  if (invDetail) {
    const id = invDetail[1];
    const invoice = db.invoices.find((i) => i.id === id || i.invoice_number === id);
    if (!invoice) throw new Error('Invoice not found');
    return {
      invoice,
      lines: db.invoice_lines.filter((l) => l.invoice_id === invoice.id),
      payments: db.customer_payments.filter((cp) => cp.invoice_id === invoice.id),
      store,
    };
  }

  // PURCHASES & SUPPLIERS
  if (p === '/purchases/summary') {
    const pos = db.purchase_orders.filter((x) => x.status !== 'cancelled');
    return {
      monthlyPurchasesPaise: pos.reduce((a, x) => a + x.total_paise, 0),
      activeSuppliers: db.suppliers.length,
      pendingOrders: pos.filter((x) => ['draft', 'ordered', 'in_transit', 'partial'].includes(x.status)).length,
      outstandingPayablesPaise: Math.max(0, pos.reduce((a, x) => a + (x.total_paise - x.paid_paise), 0)),
    };
  }

  if (p === '/suppliers' && method === 'GET') {
    return {
      suppliers: db.suppliers.map((s) => {
        const pos = db.purchase_orders.filter((po) => po.supplier_id === s.id);
        return {
          ...s, order_count: pos.length,
          recent_po_number: pos[0]?.po_number ?? null,
          recent_order_date: pos[0]?.order_date ?? null,
          outstanding_paise: pos.reduce((a, po) => a + (po.total_paise - po.paid_paise), 0),
        };
      }),
    };
  }
  if (p === '/suppliers' && method === 'POST') {
    const id = uid('sup');
    db.suppliers.push({ id, store_id: store.id, ...body, contact_person: body.contactPerson, payment_terms_days: body.paymentTermsDays, is_active: 1 });
    saveDb(db);
    return { id, ...body };
  }

  if (p === '/purchase-orders' && method === 'GET') {
    const list = db.purchase_orders.map((po) => {
      const lines = db.purchase_order_lines.filter((l) => l.po_id === po.id);
      return {
        ...po, supplier_name: db.suppliers.find((s) => s.id === po.supplier_id)?.name ?? '',
        total_items: lines.reduce((a, l) => a + l.ordered_qty, 0),
        received_items: lines.reduce((a, l) => a + l.received_qty, 0),
      };
    });
    return { purchaseOrders: list };
  }
  if (p === '/purchase-orders' && method === 'POST') {
    store.po_seq += 1;
    const id = uid('po');
    const poNum = `PO-${store.po_seq}`;
    let subtotal = 0; let tax = 0;
    for (const l of body.lines ?? []) {
      const sub = l.orderedQty * l.unitCostPaise;
      const t = roundDiv(sub * l.gstRateBps, 10000);
      subtotal += sub; tax += t;
      db.purchase_order_lines.push({
        id: uid('pol'), po_id: id, product_id: l.productId,
        product_name_snapshot: db.products.find((pr) => pr.id === l.productId)?.name ?? '',
        ordered_qty: l.orderedQty, received_qty: 0, rejected_qty: 0,
        unit_cost_paise: l.unitCostPaise, gst_rate_bps: l.gstRateBps, line_total_paise: sub + t,
      });
    }
    db.purchase_orders.unshift({
      id, store_id: store.id, po_number: poNum, supplier_id: body.supplierId,
      order_date: todayIso, expected_date: body.expectedDate, status: 'ordered', payment_status: 'due',
      subtotal_paise: subtotal, tax_paise: tax, total_paise: subtotal + tax, paid_paise: 0,
    });
    saveDb(db);
    return { id, poNumber: poNum };
  }
  const poDetail = /^\/purchase-orders\/([^/]+)$/.exec(p);
  if (poDetail) {
    const po = db.purchase_orders.find((x) => x.id === poDetail[1]);
    return { po, lines: db.purchase_order_lines.filter((l) => l.po_id === poDetail[1]), receipts: [] };
  }
  if (p === '/supplier-payments') {
    if (method === 'GET') {
      return {
        payments: db.supplier_payments.map((sp) => ({
          ...sp, supplier_name: db.suppliers.find((s) => s.id === sp.supplier_id)?.name ?? '',
          po_number: db.purchase_orders.find((po) => po.id === sp.po_id)?.po_number ?? '',
        })),
      };
    }
    const po = db.purchase_orders.find((x) => x.id === body.poId);
    if (po) {
      po.paid_paise += body.amountPaise;
      po.payment_status = po.paid_paise >= po.total_paise ? 'paid' : 'partial';
    }
    db.supplier_payments.unshift({ id: uid('spay'), ...body, paid_at: new Date().toISOString(), payment_mode: body.paymentMode, amount_paise: body.amountPaise, reference_no: body.referenceNo });
    saveDb(db);
    return { ok: true };
  }

  // EXPIRY & RETURNS
  if (p === '/expiry') {
    const items = db.batches.filter((b) => b.available_qty > 0 || b.quarantined_qty > 0).map((b) => {
      const daysLeft = daysUntilExpiry(b.expiry_date, todayIso);
      const pr = db.products.find((x) => x.id === b.product_id) ?? {};
      const expiryStatus = b.status === 'quarantined' ? 'quarantined' : daysLeft <= 0 ? 'expired' : daysLeft <= 30 ? 'expiring_soon' : 'within_limit';
      const stockQty = b.available_qty + (b.quarantined_qty ?? 0);
      return { ...b, product_name: pr.name ?? '', sale_unit: pr.sale_unit ?? 'strip', daysLeft, expiryStatus, stockQty, stockValuePaise: stockQty * b.cost_paise };
    }).sort((a, b) => a.daysLeft - b.daysLeft);
    const exp = items.filter((e) => e.expiryStatus === 'expired' || e.expiryStatus === 'quarantined');
    const d0_30 = items.filter((e) => e.daysLeft > 0 && e.daysLeft <= 30 && e.expiryStatus !== 'quarantined');
    const d31_60 = items.filter((e) => e.daysLeft > 30 && e.daysLeft <= 60);
    const d61_90 = items.filter((e) => e.daysLeft > 60 && e.daysLeft <= 90);
    const total = exp.length + d0_30.length + d31_60.length + d61_90.length || 1;
    return {
      todayIso,
      kpis: {
        expiring30Batches: d0_30.length,
        expiredBatches: exp.length,
        pendingReturns: db.supplier_returns.filter((r) => ['pending', 'approved', 'sent'].includes(r.status)).length,
        recoverableValuePaise: db.supplier_returns.reduce((a, r) => a + r.estimated_value_paise, 0),
      },
      timeline: [
        { label: 'Expired', batches: exp.length, pct: Math.round((exp.length * 100) / total), color: '#D8202B' },
        { label: '0 – 30 days', batches: d0_30.length, pct: Math.round((d0_30.length * 100) / total), color: '#EAB308' },
        { label: '31 – 60 days', batches: d31_60.length, pct: Math.round((d31_60.length * 100) / total), color: '#22C55E' },
        { label: '61 – 90 days', batches: d61_90.length, pct: Math.round((d61_90.length * 100) / total), color: '#86EFAC' },
      ],
      items,
    };
  }
  if (p === '/returns/supplier') {
    return {
      returns: db.supplier_returns.map((r) => ({
        ...r,
        supplier_name: db.suppliers.find((s) => s.id === r.supplier_id)?.name ?? '',
        product_name: db.products.find((pr) => pr.id === r.product_id)?.name ?? '',
        batch_code: db.batches.find((b) => b.id === r.batch_id)?.batch_code ?? '',
      })),
    };
  }
  if (p === '/returns/customer') {
    return {
      returns: db.customer_returns.map((r) => ({
        ...r,
        invoice_number: db.invoices.find((i) => i.id === r.invoice_id)?.invoice_number ?? '',
        product_name: db.products.find((pr) => pr.id === r.product_id)?.name ?? '',
        batch_code: db.batches.find((b) => b.id === r.batch_id)?.batch_code ?? '',
        customer_name: db.customers.find((c) => c.id === r.customer_id)?.name ?? 'Walk-in',
      })),
    };
  }

  // CUSTOMERS
  if (p === '/customers' && method === 'GET') {
    const filter = q.get('filter') ?? 'all';
    const kw = (q.get('search') ?? '').trim().toLowerCase();
    let list: Row[] = db.customers.map((c) => {
      const invs = db.invoices.filter((i) => i.customer_id === c.id);
      return {
        ...c, visit_count: invs.length,
        last_purchase_at: invs[0]?.issued_at ?? null,
        total_spent_paise: invs.reduce((a, i) => a + i.net_total_paise, 0),
        balance_due_paise: invs.reduce((a, i) => a + (i.due_paise ?? 0), 0),
      };
    });
    const kpis = {
      registeredCustomers: list.length,
      newThisMonth: 4,
      repeatCustomers: list.filter((c) => c.visit_count >= 2).length,
      outstandingCreditPaise: list.reduce((a, c) => a + c.balance_due_paise, 0),
    };
    if (kw) list = list.filter((c) => c.name.toLowerCase().includes(kw) || c.customer_code.toLowerCase().includes(kw));
    if (filter === 'repeat') list = list.filter((c) => c.visit_count >= 2);
    if (filter === 'credit_due') list = list.filter((c) => c.balance_due_paise > 0);
    return { kpis, customers: list };
  }
  const custDetail = /^\/customers\/([^/]+)$/.exec(p);
  if (custDetail) {
    const c = db.customers.find((x) => x.id === custDetail[1]);
    if (!c) throw new Error('Customer not found');
    const invoices = db.invoices.filter((i) => i.customer_id === c.id);
    return {
      customer: {
        ...c, visits: invoices.length,
        totalSpentPaise: invoices.reduce((a, i) => a + i.net_total_paise, 0),
        outstandingPaise: invoices.reduce((a, i) => a + (i.due_paise ?? 0), 0),
      },
      invoices,
    };
  }
  const custPay = /^\/customers\/([^/]+)\/payments$/.exec(p);
  if (custPay && method === 'POST') {
    let rem = Number(body.amountPaise);
    for (const inv of db.invoices.filter((i) => i.customer_id === custPay[1] && i.due_paise > 0)) {
      if (rem <= 0) break;
      const take = Math.min(rem, inv.due_paise);
      inv.paid_paise += take;
      inv.due_paise -= take;
      inv.status = inv.due_paise === 0 ? 'paid' : 'partial';
      rem -= take;
    }
    saveDb(db);
    return { ok: true };
  }

  // REPORTS
  if (p === '/reports') {
    const fromIso = q.get('from') ?? addDaysIso(todayIso, -27);
    const toIso = q.get('to') ?? todayIso;
    const invs = db.invoices.filter((i) => { const d = istDate(i.issued_at); return d >= fromIso && d <= toIso; });
    const netSales = invs.reduce((a, i) => a + i.net_total_paise, 0);
    const taxable = invs.reduce((a, i) => a + i.taxable_paise, 0);
    const cogs = invs.reduce((a, i) => a + (i.cogs_paise ?? 0), 0);
    const modeMap = new Map<string, number>();
    for (const i of invs) modeMap.set(i.payment_mode, (modeMap.get(i.payment_mode) ?? 0) + i.net_total_paise);
    const colors: Record<string, string> = { cash: '#07843D', upi: '#1769D2', card: '#EAB308', credit: '#7434D7' };
    return {
      period: { from: fromIso, to: toIso },
      kpis: {
        netSalesPaise: netSales,
        purchasesPaise: db.purchase_orders.reduce((a, po) => a + po.total_paise, 0),
        grossProfitPaise: taxable - cogs,
        invoices: invs.length,
      },
      weeklyComparison: [3, 2, 1, 0].map((w, idx) => {
        const wEnd = addDaysIso(toIso, -w * 7);
        const wStart = addDaysIso(wEnd, -6);
        const ws = db.invoices.filter((i) => { const d = istDate(i.issued_at); return d >= wStart && d <= wEnd; }).reduce((a, i) => a + i.net_total_paise, 0);
        return { label: `Week ${idx + 1}`, range: `${wStart.slice(5)} to ${wEnd.slice(5)}`, salesPaise: ws, purchasesPaise: Math.round(ws * 0.65) };
      }),
      paymentBreakdown: Array.from(modeMap.entries()).map(([mode, amountPaise]) => ({
        mode, label: mode.toUpperCase(), amountPaise,
        pct: netSales > 0 ? Math.round((amountPaise * 1000) / netSales) / 10 : 0,
        color: colors[mode] ?? '#64748B',
      })),
      library: [
        { id: 'sales_summary', name: 'Sales Summary', category: 'Sales', description: 'Finalized invoices, taxes, and net totals.', lastGeneratedAt: null },
        { id: 'stock_valuation', name: 'Stock Valuation', category: 'Inventory', description: 'Remaining batch quantities valued at cost.', lastGeneratedAt: null },
        { id: 'purchase_register', name: 'Purchase Register', category: 'Purchases', description: 'Purchase orders, statuses, and payables.', lastGeneratedAt: null },
        { id: 'gst_summary', name: 'GST Summary', category: 'Tax & Returns', description: 'Informational internal GST breakdown.', lastGeneratedAt: null },
        { id: 'expiry_returns', name: 'Expiry & Returns', category: 'Inventory', description: 'Expiring batches and pending returns.', lastGeneratedAt: null },
      ],
    };
  }
  const repPrev = /^\/reports\/([^/]+)\/preview$/.exec(p);
  if (repPrev) {
    return buildReportData(db, repPrev[1], q.get('from') ?? addDaysIso(todayIso, -27), q.get('to') ?? todayIso);
  }

  // SETTINGS, BACKUPS & AUDIT
  if (p === '/settings') return { store, backups: db.backups };
  if (p === '/settings/store' && method === 'PUT') {
    Object.assign(store, {
      name: body.name, subtitle: body.subtitle, owner_name: body.ownerName, phone: body.phone,
      email: body.email, address: body.address, pin_code: body.pinCode, drug_licence_no: body.drugLicenceNo, gstin: body.gstin,
    });
    saveDb(db);
    return { ok: true, store };
  }
  if (p === '/settings/billing' && method === 'PUT') {
    Object.assign(store, {
      invoice_prefix: body.invoicePrefix, default_tax_mode: body.defaultTaxMode,
      round_to_rupee: body.roundToRupee ? 1 : 0, print_format: body.printFormat,
      max_cashier_discount_bps: body.maxCashierDiscountBps, require_rx_approval: body.requireRxApproval ? 1 : 0,
    });
    saveDb(db);
    return { ok: true };
  }
  if (p === '/settings/inventory' && method === 'PUT') {
    Object.assign(store, {
      default_reorder_level: body.defaultReorderLevel,
      expiry_alert_days: body.expiryAlertDays,
      near_expiry_days: body.nearExpiryDays,
    });
    saveDb(db);
    return { ok: true };
  }
  if (p === '/settings/notifications' && method === 'PUT') {
    Object.assign(store, {
      low_stock_alerts: body.lowStockAlerts ? 1 : 0,
      expiry_reminders: body.expiryReminders ? 1 : 0,
      daily_sales_summary: body.dailySalesSummary ? 1 : 0,
      auto_backup_enabled: body.autoBackupEnabled ? 1 : 0,
    });
    saveDb(db);
    return { ok: true };
  }
  if (p === '/backups') {
    if (method === 'GET') return { backups: db.backups };
    const bkp = { id: uid('bkp'), filename: `demo-backup-${todayIso}.json`, size_bytes: 339800, sha256: uid('sha256').padEnd(32, 'a'), status: 'completed', created_at: new Date().toISOString() };
    db.backups.unshift(bkp);
    saveDb(db);
    return bkp;
  }
  if (p === '/audit-logs') return { logs: db.audit_logs };

  // Fallback safe success for any secondary demo action
  return { ok: true };
}
