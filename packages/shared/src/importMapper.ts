import { normalizeExpiryDate } from './expiry.js';

export type ImportProfile = 'auto' | 'standard' | 'marg' | 'busy';

export interface MappedImportRow {
  sku: string;
  name: string;
  category: string;
  manufacturer?: string;
  batch_code: string;
  expiry_date: string;
  quantity: number;
  cost_rs: number;
  mrp_rs: number;
}

export interface PreviewImportRow {
  line: number;
  data: Record<string, string>;
  normalized?: MappedImportRow;
  valid: boolean;
  errors: string[];
}

function normKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const ALIASES: Record<keyof MappedImportRow, string[]> = {
  sku: ['sku', 'code', 'itemcode', 'productcode', 'hsn', 'hsncode', 'barcode', 'alias', 'partno'],
  name: ['name', 'itemname', 'productname', 'medicine', 'medicinename', 'product', 'description', 'particulars', 'item'],
  category: ['category', 'group', 'itemgroup', 'companygroup', 'type', 'dosageform', 'class'],
  manufacturer: ['manufacturer', 'company', 'mfg', 'brand', 'comp', 'maker'],
  batch_code: ['batchcode', 'batch', 'batchno', 'bno', 'lot', 'lotno', 'mbatch'],
  expiry_date: ['expirydate', 'expiry', 'exp', 'expdate', 'expdt', 'val', 'validity'],
  quantity: ['quantity', 'qty', 'clqty', 'closingqty', 'closingstock', 'stock', 'availqty', 'available', 'balqty', 'balance', 'openingqty'],
  cost_rs: ['costrs', 'cost', 'purrate', 'purchaserate', 'prate', 'rate', 'unitcost', 'cp', 'landingcost', 'buyrate'],
  mrp_rs: ['mrprs', 'mrp', 'salerate', 'srate', 'sellingprice', 'sp', 'maxprice', 'price'],
};

/**
 * Normalizes common Indian pharmacy ERP expiry date formats (Marg / Busy / Excel):
 * - YYYY-MM-DD
 * - YYYY-MM
 * - MM/YY or MM-YY (e.g. 08/27 -> 2027-08-01)
 * - MM/YYYY or MM-YYYY
 * - DD/MM/YYYY or DD-MM-YYYY
 * - Date objects from ExcelJS
 */
export function parseFlexibleExpiry(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw ?? '').trim();
  if (!str) throw new Error('Expiry date required');

  // Already ISO YYYY-MM-DD or YYYY-MM
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(str)) {
    return normalizeExpiryDate(str, str.length === 7 ? 'month' : 'day');
  }

  // DD/MM/YYYY or DD-MM-YYYY
  let m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(str);
  if (m) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    return normalizeExpiryDate(`${m[3]}-${mo}-${d}`, 'day');
  }

  // MM/YYYY or MM-YYYY
  m = /^(\d{1,2})[\/\-](\d{4})$/.exec(str);
  if (m) {
    const mo = m[1].padStart(2, '0');
    return normalizeExpiryDate(`${m[2]}-${mo}`, 'month');
  }

  // MM/YY or MM-YY (common Marg/Busy format: 05/27)
  m = /^(\d{1,2})[\/\-](\d{2})$/.exec(str);
  if (m) {
    const mo = m[1].padStart(2, '0');
    const yr = 2000 + Number(m[2]);
    return normalizeExpiryDate(`${yr}-${mo}`, 'month');
  }

  throw new Error(`Unrecognized expiry date "${str}" (use YYYY-MM-DD, DD-MM-YYYY, or MM/YY)`);
}

function findValue(rowNorm: Record<string, unknown>, field: keyof MappedImportRow): string {
  const candidates = ALIASES[field];
  for (const alias of candidates) {
    const val = rowNorm[alias];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export function detectImportProfile(headers: string[]): Exclude<ImportProfile, 'auto'> {
  const norm = new Set(headers.map(normKey));
  if (norm.has('bno') || norm.has('prate') || norm.has('clqty') || norm.has('itemname')) {
    return 'marg';
  }
  if (norm.has('closingstock') || norm.has('particulars') || norm.has('purrate') || norm.has('balqty')) {
    return 'busy';
  }
  return 'standard';
}

export function mapAndValidateImportRows(
  headers: string[],
  rawRows: Array<Record<string, unknown>>,
  profile: ImportProfile = 'auto'
): {
  detectedProfile: Exclude<ImportProfile, 'auto'>;
  totalRows: number;
  validCount: number;
  errorCount: number;
  rows: PreviewImportRow[];
} {
  const detectedProfile = profile === 'auto' ? detectImportProfile(headers) : profile;
  const rows: PreviewImportRow[] = [];

  for (let i = 0; i < rawRows.length && i < 500; i++) {
    const raw = rawRows[i];
    const rowNorm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      rowNorm[normKey(k)] = v;
    }

    const name = findValue(rowNorm, 'name');
    const skuRaw = findValue(rowNorm, 'sku');
    const category = findValue(rowNorm, 'category') || 'Tablets';
    const manufacturer = findValue(rowNorm, 'manufacturer');
    const batchRaw = findValue(rowNorm, 'batch_code');
    const expiryRaw = findValue(rowNorm, 'expiry_date');
    const qtyRaw = findValue(rowNorm, 'quantity').replace(/[^0-9.\-]/g, '');
    const costRaw = findValue(rowNorm, 'cost_rs').replace(/[^0-9.]/g, '');
    const mrpRaw = findValue(rowNorm, 'mrp_rs').replace(/[^0-9.]/g, '');

    const errors: string[] = [];
    if (!name) errors.push('Medicine name required');

    const sku = skuRaw || `IMP-${(name || 'MED').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)}-${i + 1}`;
    const batch_code = batchRaw || `BTH-${String(i + 1).padStart(3, '0')}`;

    const qtyNum = Math.round(Number(qtyRaw));
    if (!qtyRaw || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      errors.push('Quantity must be > 0');
    }

    const costNum = costRaw === '' ? 0 : Number(costRaw);
    if (!Number.isFinite(costNum) || costNum < 0) {
      errors.push('Invalid cost price');
    }

    const mrpNum = Number(mrpRaw);
    if (!mrpRaw || !Number.isFinite(mrpNum) || mrpNum <= 0) {
      errors.push('MRP must be > 0');
    }

    let expiry_date = expiryRaw;
    try {
      const rawExpObj =
        ALIASES.expiry_date.map((a) => rowNorm[a]).find((v) => v !== undefined && v !== null && String(v).trim() !== '') ??
        expiryRaw;
      expiry_date = parseFlexibleExpiry(rawExpObj);
    } catch (err: any) {
      errors.push(err.message);
    }

    const data: Record<string, string> = {
      sku,
      name,
      category,
      batch_code,
      expiry_date,
      quantity: String(qtyNum || qtyRaw || ''),
      cost_rs: costNum.toFixed(2),
      mrp_rs: Number.isFinite(mrpNum) ? mrpNum.toFixed(2) : mrpRaw,
    };

    const valid = errors.length === 0;
    rows.push({
      line: i + 2,
      data,
      normalized: valid
        ? { sku, name, category, manufacturer, batch_code, expiry_date, quantity: qtyNum, cost_rs: costNum, mrp_rs: mrpNum }
        : undefined,
      valid,
      errors,
    });
  }

  return {
    detectedProfile,
    totalRows: rows.length,
    validCount: rows.filter((r) => r.valid).length,
    errorCount: rows.filter((r) => !r.valid).length,
    rows,
  };
}
