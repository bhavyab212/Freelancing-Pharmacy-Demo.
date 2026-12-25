import type { DatabaseSync } from 'node:sqlite';

export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT 'Pharmacy & Healthcare',
  owner_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  address TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  drug_licence_no TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  store_photo_url TEXT NOT NULL DEFAULT '/assets/store-photo.jpg',
  currency TEXT NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  language TEXT NOT NULL DEFAULT 'English',
  date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
  invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  invoice_seq INTEGER NOT NULL DEFAULT 7841 CHECK (invoice_seq >= 0),
  po_seq INTEGER NOT NULL DEFAULT 10457 CHECK (po_seq >= 0),
  return_seq INTEGER NOT NULL DEFAULT 1006 CHECK (return_seq >= 0),
  default_tax_mode TEXT NOT NULL DEFAULT 'exclusive' CHECK (default_tax_mode IN ('exclusive', 'inclusive')),
  round_to_rupee INTEGER NOT NULL DEFAULT 1 CHECK (round_to_rupee IN (0, 1)),
  print_format TEXT NOT NULL DEFAULT 'thermal' CHECK (print_format IN ('a4', 'thermal')),
  max_cashier_discount_bps INTEGER NOT NULL DEFAULT 1000 CHECK (max_cashier_discount_bps BETWEEN 0 AND 5000),
  require_rx_approval INTEGER NOT NULL DEFAULT 1 CHECK (require_rx_approval IN (0, 1)),
  default_reorder_level INTEGER NOT NULL DEFAULT 40 CHECK (default_reorder_level >= 0),
  expiry_alert_days INTEGER NOT NULL DEFAULT 90 CHECK (expiry_alert_days >= 1),
  near_expiry_days INTEGER NOT NULL DEFAULT 30 CHECK (near_expiry_days >= 1),
  low_stock_alerts INTEGER NOT NULL DEFAULT 1 CHECK (low_stock_alerts IN (0, 1)),
  expiry_reminders INTEGER NOT NULL DEFAULT 1 CHECK (expiry_reminders IN (0, 1)),
  daily_sales_summary INTEGER NOT NULL DEFAULT 0 CHECK (daily_sales_summary IN (0, 1)),
  auto_backup_enabled INTEGER NOT NULL DEFAULT 1 CHECK (auto_backup_enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'pharmacist', 'cashier', 'inventory_manager', 'accountant')),
  avatar_url TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (store_id, email)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  sku TEXT NOT NULL,
  barcode TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  generic_name TEXT NOT NULL DEFAULT '',
  strength TEXT NOT NULL DEFAULT '',
  dosage_form TEXT NOT NULL DEFAULT 'Tablet',
  category TEXT NOT NULL,
  manufacturer TEXT NOT NULL DEFAULT '',
  pack_size INTEGER NOT NULL DEFAULT 10 CHECK (pack_size >= 1),
  sale_unit TEXT NOT NULL DEFAULT 'strip',
  base_unit TEXT NOT NULL DEFAULT 'tablet',
  reorder_level INTEGER NOT NULL DEFAULT 40 CHECK (reorder_level >= 0),
  gst_rate_bps INTEGER NOT NULL DEFAULT 1200 CHECK (gst_rate_bps BETWEEN 0 AND 2800),
  rx_required INTEGER NOT NULL DEFAULT 0 CHECK (rx_required IN (0, 1)),
  storage_notes TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (store_id, sku)
);
CREATE INDEX IF NOT EXISTS idx_products_store_cat ON products(store_id, category);
CREATE INDEX IF NOT EXISTS idx_products_store_name ON products(store_id, name);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(store_id, barcode);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_suppliers_store ON suppliers(store_id, name);

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  supplier_id TEXT REFERENCES suppliers(id),
  batch_code TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  expiry_precision TEXT NOT NULL DEFAULT 'day' CHECK (expiry_precision IN ('day', 'month')),
  initial_qty INTEGER NOT NULL CHECK (initial_qty >= 0),
  available_qty INTEGER NOT NULL CHECK (available_qty >= 0),
  quarantined_qty INTEGER NOT NULL DEFAULT 0 CHECK (quarantined_qty >= 0),
  returned_qty INTEGER NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
  cost_paise INTEGER NOT NULL CHECK (cost_paise >= 0),
  mrp_paise INTEGER NOT NULL CHECK (mrp_paise >= 1),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'quarantined', 'expired', 'recalled', 'depleted')),
  receipt_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_batches_product ON batches(store_id, product_id, status, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_expiry ON batches(store_id, expiry_date, status);
CREATE INDEX IF NOT EXISTS idx_batches_code ON batches(store_id, batch_code);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN (
    'purchase_receipt', 'sale', 'supplier_return', 'customer_return_quarantine',
    'restock_verified', 'quarantine', 'expired', 'adjustment', 'reversal'
  )),
  qty_delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  unit_cost_paise INTEGER NOT NULL CHECK (unit_cost_paise >= 0),
  source_type TEXT NOT NULL DEFAULT '',
  source_id TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  actor_id TEXT REFERENCES users(id),
  idempotency_key TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movements_store_date ON inventory_movements(store_id, created_at);
CREATE INDEX IF NOT EXISTS idx_movements_batch ON inventory_movements(batch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_movements_product ON inventory_movements(product_id, created_at);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  po_number TEXT NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  order_date TEXT NOT NULL,
  expected_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ordered' CHECK (status IN ('draft', 'ordered', 'in_transit', 'partial', 'received', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'due' CHECK (payment_status IN ('due', 'partial', 'paid')),
  subtotal_paise INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_paise >= 0),
  tax_paise INTEGER NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  total_paise INTEGER NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  paid_paise INTEGER NOT NULL DEFAULT 0 CHECK (paid_paise >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (store_id, po_number)
);
CREATE INDEX IF NOT EXISTS idx_po_store_date ON purchase_orders(store_id, order_date);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON purchase_orders(supplier_id);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id TEXT PRIMARY KEY,
  po_id TEXT NOT NULL REFERENCES purchase_orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name_snapshot TEXT NOT NULL,
  ordered_qty INTEGER NOT NULL CHECK (ordered_qty >= 1),
  received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  rejected_qty INTEGER NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
  unit_cost_paise INTEGER NOT NULL CHECK (unit_cost_paise >= 0),
  gst_rate_bps INTEGER NOT NULL CHECK (gst_rate_bps BETWEEN 0 AND 2800),
  line_total_paise INTEGER NOT NULL CHECK (line_total_paise >= 0)
);
CREATE INDEX IF NOT EXISTS idx_po_lines_po ON purchase_order_lines(po_id);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  po_id TEXT NOT NULL REFERENCES purchase_orders(id),
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  receipt_number TEXT NOT NULL,
  supplier_invoice_ref TEXT NOT NULL,
  total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
  notes TEXT NOT NULL DEFAULT '',
  received_by TEXT REFERENCES users(id),
  received_at TEXT NOT NULL,
  UNIQUE (store_id, supplier_id, supplier_invoice_ref),
  UNIQUE (store_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES goods_receipts(id),
  po_line_id TEXT NOT NULL REFERENCES purchase_order_lines(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  received_qty INTEGER NOT NULL CHECK (received_qty >= 0),
  rejected_qty INTEGER NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
  unit_cost_paise INTEGER NOT NULL CHECK (unit_cost_paise >= 0),
  mrp_paise INTEGER NOT NULL CHECK (mrp_paise >= 1),
  line_total_paise INTEGER NOT NULL CHECK (line_total_paise >= 0)
);

CREATE TABLE IF NOT EXISTS supplier_payments (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  po_id TEXT REFERENCES purchase_orders(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'card', 'bank_transfer')),
  reference_no TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  paid_by TEXT REFERENCES users(id),
  paid_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sup_pay_supplier ON supplier_payments(store_id, supplier_id);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  customer_code TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  credit_limit_paise INTEGER NOT NULL DEFAULT 500000 CHECK (credit_limit_paise >= 0),
  notes TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (store_id, customer_code)
);
CREATE INDEX IF NOT EXISTS idx_customers_store ON customers(store_id, name);

CREATE TABLE IF NOT EXISTS sale_drafts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  customer_id TEXT REFERENCES customers(id),
  prescription_ref TEXT NOT NULL DEFAULT '',
  tax_mode TEXT NOT NULL DEFAULT 'exclusive' CHECK (tax_mode IN ('exclusive', 'inclusive')),
  invoice_discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (invoice_discount_paise >= 0),
  payment_mode TEXT NOT NULL DEFAULT 'cash',
  notes TEXT NOT NULL DEFAULT '',
  lines_json TEXT NOT NULL,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  invoice_number TEXT NOT NULL,
  customer_id TEXT REFERENCES customers(id),
  customer_name_snapshot TEXT NOT NULL,
  prescription_ref TEXT NOT NULL DEFAULT '',
  tax_mode TEXT NOT NULL CHECK (tax_mode IN ('exclusive', 'inclusive')),
  gross_paise INTEGER NOT NULL CHECK (gross_paise >= 0),
  line_discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (line_discount_paise >= 0),
  invoice_discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (invoice_discount_paise >= 0),
  taxable_paise INTEGER NOT NULL CHECK (taxable_paise >= 0),
  tax_paise INTEGER NOT NULL CHECK (tax_paise >= 0),
  cgst_paise INTEGER NOT NULL CHECK (cgst_paise >= 0),
  sgst_paise INTEGER NOT NULL CHECK (sgst_paise >= 0),
  round_off_paise INTEGER NOT NULL DEFAULT 0,
  net_total_paise INTEGER NOT NULL CHECK (net_total_paise >= 0),
  paid_paise INTEGER NOT NULL DEFAULT 0 CHECK (paid_paise >= 0),
  due_paise INTEGER NOT NULL DEFAULT 0 CHECK (due_paise >= 0),
  cogs_paise INTEGER NOT NULL DEFAULT 0 CHECK (cogs_paise >= 0),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'card', 'credit', 'mixed')),
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'partial', 'credit_due', 'refunded', 'partially_refunded')),
  idempotency_key TEXT,
  payload_hash TEXT,
  notes TEXT NOT NULL DEFAULT '',
  sold_by TEXT REFERENCES users(id),
  issued_at TEXT NOT NULL,
  UNIQUE (store_id, invoice_number),
  UNIQUE (store_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_invoices_store_date ON invoices(store_id, issued_at);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(store_id, customer_id);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  product_name_snapshot TEXT NOT NULL,
  batch_code_snapshot TEXT NOT NULL,
  expiry_date_snapshot TEXT NOT NULL,
  sale_unit_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  returned_qty INTEGER NOT NULL DEFAULT 0 CHECK (returned_qty >= 0 AND returned_qty <= quantity),
  unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
  mrp_paise_snapshot INTEGER NOT NULL CHECK (mrp_paise_snapshot >= 1),
  discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  gst_rate_bps INTEGER NOT NULL CHECK (gst_rate_bps BETWEEN 0 AND 2800),
  taxable_paise INTEGER NOT NULL CHECK (taxable_paise >= 0),
  tax_paise INTEGER NOT NULL CHECK (tax_paise >= 0),
  total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
  unit_cost_paise_snapshot INTEGER NOT NULL CHECK (unit_cost_paise_snapshot >= 0),
  cogs_paise INTEGER NOT NULL CHECK (cogs_paise >= 0)
);
CREATE INDEX IF NOT EXISTS idx_inv_lines_invoice ON invoice_lines(invoice_id);
CREATE INDEX IF NOT EXISTS idx_inv_lines_product ON invoice_lines(product_id);

CREATE TABLE IF NOT EXISTS customer_payments (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  invoice_id TEXT REFERENCES invoices(id),
  customer_id TEXT REFERENCES customers(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'card')),
  reference_no TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  received_by TEXT REFERENCES users(id),
  received_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cust_pay_invoice ON customer_payments(store_id, invoice_id);
CREATE INDEX IF NOT EXISTS idx_cust_pay_customer ON customer_payments(store_id, customer_id);

CREATE TABLE IF NOT EXISTS supplier_returns (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  return_number TEXT NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  estimated_value_paise INTEGER NOT NULL CHECK (estimated_value_paise >= 0),
  credit_amount_paise INTEGER NOT NULL DEFAULT 0 CHECK (credit_amount_paise >= 0),
  credit_note_ref TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL CHECK (reason IN ('expired', 'damaged', 'overstock', 'recall')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'sent', 'acknowledged', 'credit_recorded', 'cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (store_id, return_number)
);
CREATE INDEX IF NOT EXISTS idx_sup_returns_store ON supplier_returns(store_id, status);

CREATE TABLE IF NOT EXISTS customer_returns (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  return_number TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  invoice_line_id TEXT NOT NULL REFERENCES invoice_lines(id),
  customer_id TEXT REFERENCES customers(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  refund_paise INTEGER NOT NULL CHECK (refund_paise >= 0),
  refund_mode TEXT NOT NULL CHECK (refund_mode IN ('cash', 'upi', 'card', 'credit_note')),
  reason TEXT NOT NULL,
  disposition TEXT NOT NULL DEFAULT 'quarantined' CHECK (disposition IN ('quarantined', 'restocked', 'discarded')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'inspected', 'restocked', 'discarded', 'cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (store_id, return_number)
);
CREATE INDEX IF NOT EXISTS idx_cust_returns_store ON customer_returns(store_id, status);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'danger', 'success')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '/dashboard',
  dedupe_key TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (store_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS idx_notif_store ON notifications(store_id, is_read, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  actor_id TEXT REFERENCES users(id),
  actor_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_store_date ON audit_logs(store_id, created_at);

CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  filename TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'completed',
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS report_exports (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  report_type TEXT NOT NULL,
  format TEXT NOT NULL,
  period_label TEXT NOT NULL,
  generated_by TEXT REFERENCES users(id),
  generated_at TEXT NOT NULL
);
`;

export function migrateDatabase(raw: DatabaseSync): void {
  raw.exec(SCHEMA_SQL);
  const existing = raw
    .prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get(SCHEMA_VERSION) as { version: number } | undefined;
  if (!existing) {
    raw
      .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
      .run(SCHEMA_VERSION, new Date().toISOString());
  }
}
