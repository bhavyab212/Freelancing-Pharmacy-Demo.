import {
  calculateInvoiceLine,
  calculateInvoiceTotals,
  getStoreTodayIso,
  roundDiv,
} from '@sharma/shared';
import type { DbInstance } from './connection.js';
import { hashPassword, randomId } from '../auth/security.js';
import { config } from '../config.js';

// Deterministic Mulberry32 PRNG
function createRng(seed = 20261225): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function isoAtHour(dateIso: string, hourIst: number, minuteIst: number): string {
  // Convert IST (+05:30) to UTC
  const [y, m, d] = dateIso.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hourIst - 5, minuteIst - 30, 0);
  return new Date(utcMs).toISOString();
}

export const DEMO_STORE_ID = 'store_sharma_main';

export interface SeedOptions {
  asOfDate?: string;
  ownerEmail?: string;
  ownerPassword?: string;
  force?: boolean;
}

export function seedDatabase(db: DbInstance, options: SeedOptions = {}): { seeded: boolean; storeId: string } {
  const existing = db.raw.prepare('SELECT id FROM stores WHERE id = ?').get(DEMO_STORE_ID) as { id: string } | undefined;
  if (existing && !options.force) {
    return { seeded: false, storeId: DEMO_STORE_ID };
  }

  const rng = createRng(20261225);
  const todayIso = options.asOfDate ?? getStoreTodayIso(config.defaultTimezone);
  const nowUtc = new Date().toISOString();
  const ownerEmail = options.ownerEmail ?? config.demoOwnerEmail;
  const ownerPassword = options.ownerPassword ?? config.demoOwnerPassword;

  db.transaction(() => {
    // 1. Store
    db.raw
      .prepare(`
        INSERT INTO stores (
          id, name, subtitle, owner_name, phone, email, address, pin_code,
          drug_licence_no, gstin, logo_url, store_photo_url,
          currency, timezone, language, date_format,
          invoice_prefix, invoice_seq, po_seq, return_seq,
          default_tax_mode, round_to_rupee, print_format,
          max_cashier_discount_bps, require_rx_approval,
          default_reorder_level, expiry_alert_days, near_expiry_days,
          low_stock_alerts, expiry_reminders, daily_sales_summary, auto_backup_enabled,
          created_at, updated_at
        ) VALUES (
          ?, 'Sharma Medical Store', 'Pharmacy & Healthcare', 'Rakesh Sharma',
          '+91 90800 83202', 'demo@example.com', 'Shop No. 12, Bakshi Ka Talab, Lucknow, Uttar Pradesh', '226201',
          'UP-LKO-20B-00142 (Demo)', '09AAACS0000A1Z5', '', '/assets/store-photo.jpg',
          'INR', 'Asia/Kolkata', 'English', 'DD/MM/YYYY',
          'INV', 7841, 10458, 1006,
          'exclusive', 1, 'thermal',
          1000, 1,
          40, 90, 30,
          1, 1, 0, 1,
          ?, ?
        )
      `)
      .run(DEMO_STORE_ID, nowUtc, nowUtc);

    // 2. Demo Users (one per role)
    const users = [
      { id: 'usr_owner', name: 'Rakesh Sharma', email: ownerEmail, role: 'owner', pass: ownerPassword, avatar: '/assets/owner-avatar.jpg' },
      { id: 'usr_pharmacist', name: 'Dr. Anjali Verma', email: 'pharmacist@sharma-demo.local', role: 'pharmacist', pass: 'Pharma@Demo2026!', avatar: '' },
      { id: 'usr_cashier', name: 'Rohit Kumar', email: 'cashier@sharma-demo.local', role: 'cashier', pass: 'Cashier@Demo2026!', avatar: '' },
      { id: 'usr_inventory', name: 'Sandeep Malik', email: 'inventory@sharma-demo.local', role: 'inventory_manager', pass: 'Stock@Demo2026!', avatar: '' },
      { id: 'usr_accountant', name: 'Priya Nair', email: 'accounts@sharma-demo.local', role: 'accountant', pass: 'Accounts@Demo2026!', avatar: '' },
    ];
    const insertUser = db.raw.prepare(`
      INSERT INTO users (id, store_id, name, email, password_hash, role, avatar_url, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const u of users) {
      insertUser.run(u.id, DEMO_STORE_ID, u.name, u.email, hashPassword(u.pass), u.role, u.avatar, nowUtc, nowUtc);
    }

    // 3. Suppliers
    const suppliers = [
      { id: 'sup_1', name: 'Northline Pharma Distributors', contact: 'Vikram Sethi', phone: '+91 98111 00101', email: 'orders@northline.demo', addr: 'Plot 14, Industrial Area, Rohtak', gstin: '06AABCN0001A1Z1', terms: 30 },
      { id: 'sup_2', name: 'MediBridge Wholesale', contact: 'Rajesh Bansal', phone: '+91 98111 00102', email: 'sales@medibridge.demo', addr: 'Sector 28, Gurugram, Haryana', gstin: '06AABCM0002A1Z2', terms: 21 },
      { id: 'sup_3', name: 'Greenleaf Healthcare', contact: 'Sunita Rao', phone: '+91 98111 00103', email: 'dispatch@greenleaf.demo', addr: 'Okhla Phase II, New Delhi', gstin: '07AABCG0003A1Z3', terms: 30 },
      { id: 'sup_4', name: 'Apex Medisupply', contact: 'Amit Kulkarni', phone: '+91 98111 00104', email: 'care@apexmedi.demo', addr: 'Model Town, Sonipat, Haryana', gstin: '06AABCA0004A1Z4', terms: 15 },
      { id: 'sup_5', name: 'Surya Life Sciences', contact: 'Deepak Joshi', phone: '+91 98111 00105', email: 'supply@suryalife.demo', addr: 'Bahadurgarh Pharma Hub, Haryana', gstin: '06AABCS0005A1Z5', terms: 30 },
      { id: 'sup_6', name: 'Bharat Remedies Co.', contact: 'Neha Kapoor', phone: '+91 98111 00106', email: 'b2b@bharatremedies.demo', addr: 'Hisar Road, Rohtak, Haryana', gstin: '06AABCB0006A1Z6', terms: 45 },
      { id: 'sup_7', name: 'Indus Care Pharma', contact: 'Harish Mehta', phone: '+91 98111 00107', email: 'orders@induscare.demo', addr: 'Chandigarh Pharma Park', gstin: '04AABCI0007A1Z7', terms: 30 },
      { id: 'sup_8', name: 'CarePlus Distributors', contact: 'Meena Sharma', phone: '+91 98111 00108', email: 'desk@careplus.demo', addr: 'Panipat Trade Centre, Haryana', gstin: '06AABCC0008A1Z8', terms: 15 },
    ];
    const insertSupplier = db.raw.prepare(`
      INSERT INTO suppliers (id, store_id, name, contact_person, phone, email, address, gstin, payment_terms_days, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const s of suppliers) {
      insertSupplier.run(s.id, DEMO_STORE_ID, s.name, s.contact, s.phone, s.email, s.addr, s.gstin, s.terms, nowUtc, nowUtc);
    }

    // 4. Products (56 illustrative medicines)
    const catalog: Array<{
      sku: string; name: string; generic: string; strength: string; form: string;
      cat: string; mfg: string; unit: string; baseUnit: string; pack: number;
      reorder: number; gst: number; mrp: number; cost: number; rx: number;
      qty: number; expOffset: number; batch: string; sup: string; status?: string;
    }> = [
      { sku: 'MED-001', name: 'Paracetamol 500 mg', generic: 'Paracetamol', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Cipla Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 50, gst: 1200, mrp: 1200, cost: 820, rx: 0, qty: 12, expOffset: 145, batch: 'PCM24A018', sup: 'sup_1' },
      { sku: 'MED-002', name: 'Cetirizine 10 mg', generic: 'Cetirizine HCl', strength: '10 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Dr. Reddy Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 1200, mrp: 2800, cost: 1900, rx: 0, qty: 18, expOffset: 24, batch: 'CTZ24B067', sup: 'sup_2' },
      { sku: 'MED-003', name: 'ORS (WHO)', generic: 'Oral Rehydration Salts', strength: '21.8 g', form: 'Sachet', cat: 'Other', mfg: 'FDC Demo', unit: 'sachet', baseUnit: 'sachet', pack: 1, reorder: 100, gst: 500, mrp: 2000, cost: 1350, rx: 0, qty: 284, expOffset: 360, batch: 'ORS24C101', sup: 'sup_3' },
      { sku: 'MED-004', name: 'Omeprazole 20 mg', generic: 'Omeprazole', strength: '20 mg', form: 'Capsule', cat: 'Capsules', mfg: 'Sun Pharma Demo', unit: 'strip', baseUnit: 'capsule', pack: 10, reorder: 40, gst: 1200, mrp: 6500, cost: 4400, rx: 0, qty: 15, expOffset: 190, batch: 'OMP24D056', sup: 'sup_1' },
      { sku: 'MED-005', name: 'Dolo 650', generic: 'Paracetamol', strength: '650 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Micro Labs Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 100, gst: 1200, mrp: 3600, cost: 2450, rx: 0, qty: 372, expOffset: 130, batch: 'DOL24E033', sup: 'sup_2' },
      { sku: 'MED-006', name: 'Amoxicillin 500 mg', generic: 'Amoxicillin', strength: '500 mg', form: 'Capsule', cat: 'Capsules', mfg: 'Alkem Demo', unit: 'strip', baseUnit: 'capsule', pack: 10, reorder: 100, gst: 1200, mrp: 12000, cost: 8100, rx: 1, qty: 96, expOffset: 18, batch: 'AMX24F089', sup: 'sup_3' },
      { sku: 'MED-007', name: 'Azithromycin 500 mg', generic: 'Azithromycin', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Cipla Demo', unit: 'strip', baseUnit: 'tablet', pack: 5, reorder: 100, gst: 1200, mrp: 13500, cost: 9200, rx: 1, qty: 196, expOffset: 220, batch: 'AZI24G044', sup: 'sup_1' },
      { sku: 'MED-008', name: 'Vitamin C 500 mg', generic: 'Ascorbic Acid', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Abbott Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 50, gst: 1200, mrp: 8500, cost: 5800, rx: 0, qty: 68, expOffset: 48, batch: 'VTC24H072', sup: 'sup_4' },
      { sku: 'MED-009', name: 'Pantoprazole 40 mg', generic: 'Pantoprazole Sodium', strength: '40 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Sun Pharma Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 50, gst: 1200, mrp: 9800, cost: 6500, rx: 0, qty: 180, expOffset: 11, batch: 'PAN4527', sup: 'sup_2' },
      { sku: 'MED-010', name: 'Metformin 500 mg', generic: 'Metformin HCl', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'USV Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 60, gst: 500, mrp: 4200, cost: 2800, rx: 1, qty: 300, expOffset: 33, batch: 'MET6621', sup: 'sup_3' },
      { sku: 'MED-011', name: 'Atorvastatin 10 mg', generic: 'Atorvastatin', strength: '10 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Zydus Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 500, mrp: 7200, cost: 4800, rx: 1, qty: 150, expOffset: 36, batch: 'ATO9085', sup: 'sup_4' },
      { sku: 'MED-012', name: 'Montelukast 10 mg', generic: 'Montelukast Sodium', strength: '10 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Lupin Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 1200, mrp: 11000, cost: 7400, rx: 1, qty: 80, expOffset: 240, batch: 'MNT25A112', sup: 'sup_5' },
      { sku: 'MED-013', name: 'Levocetirizine 5 mg', generic: 'Levocetirizine', strength: '5 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Glenmark Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 45, gst: 1200, mrp: 5400, cost: 3600, rx: 0, qty: 72, expOffset: 170, batch: 'LVC25B023', sup: 'sup_6' },
      { sku: 'MED-014', name: 'Ranitidine 150 mg', generic: 'Ranitidine HCl', strength: '150 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Cadila Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 1200, mrp: 3200, cost: 2100, rx: 0, qty: 96, expOffset: 260, batch: 'RAN25C014', sup: 'sup_7' },
      { sku: 'MED-015', name: 'Ibuprofen 400 mg', generic: 'Ibuprofen', strength: '400 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Abbott Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 60, gst: 1200, mrp: 3000, cost: 1950, rx: 0, qty: 140, expOffset: 280, batch: 'IBU25D088', sup: 'sup_1' },
      { sku: 'MED-016', name: 'Benadryl Cough Syrup', generic: 'Diphenhydramine', strength: '100 ml', form: 'Syrup', cat: 'Syrups', mfg: 'J&J Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 30, gst: 1200, mrp: 11800, cost: 8200, rx: 0, qty: 65, expOffset: 165, batch: 'BEN25E102', sup: 'sup_2' },
      { sku: 'MED-017', name: 'Ascoril LS Syrup', generic: 'Ambroxol + Levosalbutamol', strength: '100 ml', form: 'Syrup', cat: 'Syrups', mfg: 'Glenmark Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 25, gst: 1200, mrp: 12400, cost: 8600, rx: 1, qty: 48, expOffset: 195, batch: 'ASC25F054', sup: 'sup_3' },
      { sku: 'MED-018', name: 'Digene Antacid Gel', generic: 'Aluminium Hydroxide', strength: '200 ml', form: 'Syrup', cat: 'Syrups', mfg: 'Abbott Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 30, gst: 1200, mrp: 14500, cost: 10100, rx: 0, qty: 54, expOffset: 210, batch: 'DIG25G031', sup: 'sup_4' },
      { sku: 'MED-019', name: 'Becosules Capsules', generic: 'B-Complex + Vit C', strength: 'Standard', form: 'Capsule', cat: 'Capsules', mfg: 'Pfizer Demo', unit: 'strip', baseUnit: 'capsule', pack: 20, reorder: 60, gst: 1200, mrp: 5400, cost: 3800, rx: 0, qty: 185, expOffset: 300, batch: 'BEC25H019', sup: 'sup_5' },
      { sku: 'MED-020', name: 'Rabeprazole 20 mg DSR', generic: 'Rabeprazole + Domperidone', strength: '20/30 mg', form: 'Capsule', cat: 'Capsules', mfg: 'Alkem Demo', unit: 'strip', baseUnit: 'capsule', pack: 10, reorder: 50, gst: 1200, mrp: 11500, cost: 7600, rx: 1, qty: 110, expOffset: 175, batch: 'RAB25J042', sup: 'sup_6' },
      { sku: 'MED-021', name: 'Shelcal 500', generic: 'Calcium + Vitamin D3', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Torrent Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 50, gst: 1200, mrp: 13200, cost: 9100, rx: 0, qty: 92, expOffset: 230, batch: 'SHL25K077', sup: 'sup_7' },
      { sku: 'MED-022', name: 'Telmisartan 40 mg', generic: 'Telmisartan', strength: '40 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Glenmark Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 40, gst: 500, mrp: 14800, cost: 9900, rx: 1, qty: 88, expOffset: 250, batch: 'TLM25L029', sup: 'sup_8' },
      { sku: 'MED-023', name: 'Amlodipine 5 mg', generic: 'Amlodipine', strength: '5 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Cipla Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 45, gst: 500, mrp: 5200, cost: 3400, rx: 1, qty: 124, expOffset: 290, batch: 'AML25M065', sup: 'sup_1' },
      { sku: 'MED-024', name: 'Diclofenac Gel 30 g', generic: 'Diclofenac Diethylamine', strength: '30 g', form: 'Gel', cat: 'Other', mfg: 'Novartis Demo', unit: 'tube', baseUnit: 'tube', pack: 1, reorder: 30, gst: 1200, mrp: 11200, cost: 7600, rx: 0, qty: 76, expOffset: 205, batch: 'DIC25N011', sup: 'sup_2' },
      { sku: 'MED-025', name: 'Betadine Ointment 20 g', generic: 'Povidone-Iodine', strength: '5% w/w', form: 'Ointment', cat: 'Other', mfg: 'Win-Medicare Demo', unit: 'tube', baseUnit: 'tube', pack: 1, reorder: 25, gst: 1200, mrp: 9600, cost: 6500, rx: 0, qty: 64, expOffset: 315, batch: 'BET25P044', sup: 'sup_3' },
      { sku: 'MED-026', name: 'Moxikind-CV 625', generic: 'Amoxicillin + Clavulanic', strength: '625 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Mankind Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 1200, mrp: 21500, cost: 14800, rx: 1, qty: 58, expOffset: 155, batch: 'MOX25Q033', sup: 'sup_4' },
      { sku: 'MED-027', name: 'Ondansetron 4 mg', generic: 'Ondansetron', strength: '4 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Cipla Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 35, gst: 1200, mrp: 4800, cost: 3100, rx: 1, qty: 105, expOffset: 225, batch: 'OND25R081', sup: 'sup_5' },
      { sku: 'MED-028', name: 'Loperamide 2 mg', generic: 'Loperamide', strength: '2 mg', form: 'Capsule', cat: 'Capsules', mfg: 'J&J Demo', unit: 'strip', baseUnit: 'capsule', pack: 10, reorder: 30, gst: 1200, mrp: 3900, cost: 2600, rx: 0, qty: 84, expOffset: 270, batch: 'LOP25S016', sup: 'sup_6' },
      { sku: 'MED-029', name: 'Vitamin D3 60K', generic: 'Cholecalciferol', strength: '60000 IU', form: 'Capsule', cat: 'Capsules', mfg: 'Mankind Demo', unit: 'strip', baseUnit: 'capsule', pack: 4, reorder: 40, gst: 1200, mrp: 12800, cost: 8500, rx: 0, qty: 62, expOffset: 185, batch: 'VD325T052', sup: 'sup_7' },
      { sku: 'MED-030', name: 'Zincovit Syrup', generic: 'Multivitamin + Zinc', strength: '200 ml', form: 'Syrup', cat: 'Syrups', mfg: 'Apex Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 25, gst: 1200, mrp: 15500, cost: 10800, rx: 0, qty: 44, expOffset: 240, batch: 'ZNV25U090', sup: 'sup_8' },
      { sku: 'MED-031', name: 'Crocin Advance 500', generic: 'Paracetamol', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'GSK Demo', unit: 'strip', baseUnit: 'tablet', pack: 15, reorder: 60, gst: 1200, mrp: 2400, cost: 1600, rx: 0, qty: 145, expOffset: 190, batch: 'CRC25V017', sup: 'sup_1' },
      { sku: 'MED-032', name: 'Combiflam Tablet', generic: 'Ibuprofen + Paracetamol', strength: '400/325 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Sanofi Demo', unit: 'strip', baseUnit: 'tablet', pack: 20, reorder: 50, gst: 1200, mrp: 4500, cost: 3100, rx: 0, qty: 118, expOffset: 215, batch: 'CMB25W064', sup: 'sup_2' },
      { sku: 'MED-033', name: 'Eno Regular Sachet', generic: 'Sodium Bicarbonate', strength: '5 g', form: 'Sachet', cat: 'Other', mfg: 'GSK Demo', unit: 'sachet', baseUnit: 'sachet', pack: 1, reorder: 80, gst: 1200, mrp: 1000, cost: 680, rx: 0, qty: 210, expOffset: 340, batch: 'ENO25X028', sup: 'sup_3' },
      { sku: 'MED-034', name: 'Calpol 250 Suspension', generic: 'Paracetamol', strength: '60 ml', form: 'Syrup', cat: 'Syrups', mfg: 'GSK Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 25, gst: 1200, mrp: 4600, cost: 3200, rx: 0, qty: 38, expOffset: 140, batch: 'CPL25Y049', sup: 'sup_4' },
      { sku: 'MED-035', name: 'Honitus Cough Syrup', generic: 'Herbal Cough Formula', strength: '100 ml', form: 'Syrup', cat: 'Syrups', mfg: 'Dabur Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 25, gst: 1200, mrp: 10500, cost: 7200, rx: 0, qty: 52, expOffset: 275, batch: 'HNT25Z035', sup: 'sup_5' },
      { sku: 'MED-036', name: 'Otrivin Nasal Spray', generic: 'Xylometazoline', strength: '10 ml', form: 'Spray', cat: 'Other', mfg: 'GSK Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 20, gst: 1200, mrp: 9800, cost: 6900, rx: 0, qty: 28, expOffset: 160, batch: 'OTR26A014', sup: 'sup_6' },
      { sku: 'MED-037', name: 'Refresh Tears Drops', generic: 'Carboxymethylcellulose', strength: '10 ml', form: 'Eye Drops', cat: 'Other', mfg: 'Allergan Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 20, gst: 1200, mrp: 15200, cost: 10400, rx: 0, qty: 34, expOffset: 195, batch: 'RFT26B072', sup: 'sup_7' },
      { sku: 'MED-038', name: 'Clotrimazole Cream', generic: 'Clotrimazole', strength: '15 g', form: 'Cream', cat: 'Other', mfg: 'Glenmark Demo', unit: 'tube', baseUnit: 'tube', pack: 1, reorder: 25, gst: 1200, mrp: 8800, cost: 5900, rx: 0, qty: 46, expOffset: 230, batch: 'CLT26C019', sup: 'sup_8' },
      { sku: 'MED-039', name: 'Allegra 120 mg', generic: 'Fexofenadine', strength: '120 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Sanofi Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 30, gst: 1200, mrp: 20500, cost: 14200, rx: 0, qty: 22, expOffset: 150, batch: 'ALG26D088', sup: 'sup_1' },
      { sku: 'MED-040', name: 'Ecosprin 75 mg', generic: 'Aspirin', strength: '75 mg', form: 'Tablet', cat: 'Tablets', mfg: 'USV Demo', unit: 'strip', baseUnit: 'tablet', pack: 14, reorder: 50, gst: 500, mrp: 600, cost: 390, rx: 1, qty: 160, expOffset: 305, batch: 'ECO26E041', sup: 'sup_2' },
      { sku: 'MED-041', name: 'Rosuvastatin 10 mg', generic: 'Rosuvastatin', strength: '10 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Sun Pharma Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 35, gst: 500, mrp: 16800, cost: 11200, rx: 1, qty: 66, expOffset: 245, batch: 'ROS26F053', sup: 'sup_3' },
      { sku: 'MED-042', name: 'Thyronorm 50 mcg', generic: 'Levothyroxine', strength: '50 mcg', form: 'Tablet', cat: 'Tablets', mfg: 'Abbott Demo', unit: 'bottle', baseUnit: 'tablet', pack: 120, reorder: 20, gst: 500, mrp: 12600, cost: 8900, rx: 1, qty: 42, expOffset: 285, batch: 'THY26G022', sup: 'sup_4' },
      { sku: 'MED-043', name: 'Glimepiride 2 mg', generic: 'Glimepiride', strength: '2 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Sanofi Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 500, mrp: 9200, cost: 6100, rx: 1, qty: 78, expOffset: 220, batch: 'GLM26H017', sup: 'sup_5' },
      { sku: 'MED-044', name: 'Evion 400', generic: 'Vitamin E', strength: '400 mg', form: 'Capsule', cat: 'Capsules', mfg: 'Merck Demo', unit: 'strip', baseUnit: 'capsule', pack: 10, reorder: 50, gst: 1200, mrp: 3900, cost: 2650, rx: 0, qty: 132, expOffset: 310, batch: 'EVI26J066', sup: 'sup_6' },
      { sku: 'MED-045', name: 'Neurobion Forte', generic: 'Vitamin B Complex', strength: 'Standard', form: 'Tablet', cat: 'Tablets', mfg: 'P&G Demo', unit: 'strip', baseUnit: 'tablet', pack: 30, reorder: 45, gst: 1200, mrp: 4200, cost: 2900, rx: 0, qty: 114, expOffset: 265, batch: 'NRB26K094', sup: 'sup_7' },
      { sku: 'MED-046', name: 'Autrin Capsules', generic: 'Iron + Folic Acid', strength: 'Standard', form: 'Capsule', cat: 'Capsules', mfg: 'Pfizer Demo', unit: 'strip', baseUnit: 'capsule', pack: 30, reorder: 30, gst: 1200, mrp: 15600, cost: 10700, rx: 0, qty: 0, expOffset: 180, batch: 'AUT26L012', sup: 'sup_8' },
      { sku: 'MED-047', name: 'Cefixime 200 mg', generic: 'Cefixime', strength: '200 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Alkem Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 40, gst: 1200, mrp: 11200, cost: 7400, rx: 1, qty: 0, expOffset: 200, batch: 'CEF26M039', sup: 'sup_1' },
      { sku: 'MED-048', name: 'Cremaffin Plus Syrup', generic: 'Liquid Paraffin', strength: '225 ml', form: 'Syrup', cat: 'Syrups', mfg: 'Abbott Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 20, gst: 1200, mrp: 22500, cost: 15600, rx: 0, qty: 14, expOffset: 55, batch: 'CRM26N071', sup: 'sup_2' },
      { sku: 'MED-049', name: 'Gelusil Liquid', generic: 'Antacid + Simethicone', strength: '200 ml', form: 'Syrup', cat: 'Syrups', mfg: 'Pfizer Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 25, gst: 1200, mrp: 13600, cost: 9200, rx: 0, qty: 41, expOffset: 75, batch: 'GEL26P023', sup: 'sup_3' },
      { sku: 'MED-050', name: 'Volini Spray 60 g', generic: 'Diclofenac Spray', strength: '60 g', form: 'Spray', cat: 'Other', mfg: 'Sun Pharma Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 20, gst: 1200, mrp: 23500, cost: 16200, rx: 0, qty: 32, expOffset: 255, batch: 'VOL26Q015', sup: 'sup_4' },
      { sku: 'MED-051', name: 'Doxycycline 100 mg', generic: 'Doxycycline', strength: '100 mg', form: 'Capsule', cat: 'Capsules', mfg: 'Cipla Demo', unit: 'strip', baseUnit: 'capsule', pack: 10, reorder: 30, gst: 1200, mrp: 3800, cost: 2500, rx: 1, qty: 19, expOffset: 80, batch: 'DOX26R047', sup: 'sup_5' },
      { sku: 'MED-052', name: 'Ciprofloxacin 500 mg', generic: 'Ciprofloxacin', strength: '500 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Cipla Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 35, gst: 1200, mrp: 4900, cost: 3200, rx: 1, qty: 70, expOffset: 22, batch: 'CIP26S082', sup: 'sup_6' },
      { sku: 'MED-053', name: 'Ofloxacin 200 mg', generic: 'Ofloxacin', strength: '200 mg', form: 'Tablet', cat: 'Tablets', mfg: 'Mankind Demo', unit: 'strip', baseUnit: 'tablet', pack: 10, reorder: 35, gst: 1200, mrp: 6800, cost: 4500, rx: 1, qty: 60, expOffset: 68, batch: 'OFL26T091', sup: 'sup_7' },
      { sku: 'MED-054', name: 'Band-Aid Washproof', generic: 'Adhesive Bandage', strength: '100 strips', form: 'Box', cat: 'Other', mfg: 'J&J Demo', unit: 'box', baseUnit: 'strip', pack: 100, reorder: 15, gst: 1200, mrp: 18500, cost: 13200, rx: 0, qty: 24, expOffset: 420, batch: 'BND26U008', sup: 'sup_8' },
      { sku: 'MED-055', name: 'Dettol Antiseptic 250 ml', generic: 'Chloroxylenol', strength: '250 ml', form: 'Liquid', cat: 'Other', mfg: 'Reckitt Demo', unit: 'bottle', baseUnit: 'bottle', pack: 1, reorder: 20, gst: 1200, mrp: 15200, cost: 11000, rx: 0, qty: 36, expOffset: 380, batch: 'DET26V031', sup: 'sup_1' },
      { sku: 'MED-056', name: 'Digital Thermometer', generic: 'Medical Device', strength: 'Standard', form: 'Unit', cat: 'Other', mfg: 'Omron Demo', unit: 'unit', baseUnit: 'unit', pack: 1, reorder: 10, gst: 1200, mrp: 29900, cost: 19500, rx: 0, qty: 18, expOffset: 730, batch: 'THM26W004', sup: 'sup_2' },
    ];

    const insertProduct = db.raw.prepare(`
      INSERT INTO products (
        id, store_id, sku, barcode, name, generic_name, strength, dosage_form,
        category, manufacturer, pack_size, sale_unit, base_unit, reorder_level,
        gst_rate_bps, rx_required, storage_notes, is_active, version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
    `);

    const insertBatch = db.raw.prepare(`
      INSERT INTO batches (
        id, store_id, product_id, supplier_id, batch_code, expiry_date, expiry_precision,
        initial_qty, available_qty, quarantined_qty, returned_qty, cost_paise, mrp_paise,
        status, receipt_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'day', ?, ?, ?, 0, ?, ?, ?, NULL, ?, ?)
    `);

    const insertMove = db.raw.prepare(`
      INSERT INTO inventory_movements (
        id, store_id, product_id, batch_id, movement_type, qty_delta, balance_after,
        unit_cost_paise, source_type, source_id, reason, actor_id, idempotency_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seededProducts: Array<{
      id: string; batchId: string; name: string; batchCode: string; expiryDate: string;
      unit: string; mrp: number; cost: number; gst: number; avail: number; sup: string;
    }> = [];

    for (let i = 0; i < catalog.length; i++) {
      const p = catalog[i];
      const pid = `prod_${String(i + 1).padStart(3, '0')}`;
      const bid = `batch_${String(i + 1).padStart(3, '0')}`;
      const barcode = `89012345${String(1000 + i)}`;
      const expIso = addDaysIso(todayIso, p.expOffset);
      const batchStatus = p.qty === 0 ? 'depleted' : 'available';
      const openingDate = isoAtHour(addDaysIso(todayIso, -28), 9, 0);

      insertProduct.run(
        pid, DEMO_STORE_ID, p.sku, barcode, p.name, p.generic, p.strength, p.form,
        p.cat, p.mfg, p.pack, p.unit, p.baseUnit, p.reorder,
        p.gst, p.rx, 'Store below 25°C in a dry place', openingDate, openingDate
      );
      insertBatch.run(
        bid, DEMO_STORE_ID, pid, p.sup, p.batch, expIso,
        p.qty + 40, p.qty, 0, p.cost, p.mrp, batchStatus, openingDate, openingDate
      );
      insertMove.run(
        randomId('mov'), DEMO_STORE_ID, pid, bid, 'purchase_receipt', p.qty + 40, p.qty + 40,
        p.cost, 'opening_stock', pid, 'Initial verified demo stock', 'usr_owner', null, openingDate
      );

      seededProducts.push({
        id: pid, batchId: bid, name: p.name, batchCode: p.batch, expiryDate: expIso,
        unit: p.unit, mrp: p.mrp, cost: p.cost, gst: p.gst, avail: p.qty, sup: p.sup,
      });
    }

    // Add explicit EXPIRED & QUARANTINED batches so Expiry & Returns screen is immediately rich
    const expiredLots = [
      { prodIdx: 6, code: 'AZT1268', expOffset: -5, qty: 120, status: 'expired', qQty: 0 },
      { prodIdx: 0, code: 'PCM23Z099', expOffset: -12, qty: 45, status: 'expired', qQty: 0 },
      { prodIdx: 3, code: 'OMP23K041', expOffset: -20, qty: 30, status: 'quarantined', qQty: 30 },
      { prodIdx: 14, code: 'IBU23J017', expOffset: -8, qty: 24, status: 'expired', qQty: 0 },
    ];
    for (let i = 0; i < expiredLots.length; i++) {
      const lot = expiredLots[i];
      const sp = seededProducts[lot.prodIdx];
      const eBid = `batch_exp_${i + 1}`;
      const expIso = addDaysIso(todayIso, lot.expOffset);
      const created = isoAtHour(addDaysIso(todayIso, -90), 10, 0);
      insertBatch.run(
        eBid, DEMO_STORE_ID, sp.id, sp.sup, lot.code, expIso,
        lot.qty, lot.status === 'quarantined' ? 0 : lot.qty, lot.qQty, sp.cost, sp.mrp, lot.status, created, created
      );
      insertMove.run(
        randomId('mov'), DEMO_STORE_ID, sp.id, eBid,
        lot.status === 'quarantined' ? 'quarantine' : 'expired',
        lot.qty, lot.qty, sp.cost, 'expiry_seed', eBid, 'Demo expired/quarantined lot', 'usr_owner', null, created
      );
    }

    // 5. Customers (36 fictional customers)
    const customerNames = [
      'Amit Sharma', 'Neha Gupta', 'Ram Kumar Singh', 'Pooja Verma', 'Suresh Yadav',
      'Ritika Mehta', 'Vikas Arora', 'Ankit Tiwari', 'Sunita Devi', 'Manoj Joshi',
      'Kavita Rani', 'Deepak Chauhan', 'Seema Agarwal', 'Ramesh Nair', 'Geeta Mishra',
      'Ajay Verma', 'Preeti Kapoor', 'Sanjay Malhotra', 'Rekha Saxena', 'Nitin Bansal',
      'Alok Pandey', 'Meenakshi Iyer', 'Tarun Khatri', 'Shweta Jain', 'Karan Gill',
      'Bhavna Soni', 'Vivek Dubey', 'Asha Rawat', 'Gaurav Sharma', 'Divya Kulkarni',
      'Rajeev Menon', 'Pankaj Sinha', 'Nisha Choudhary', 'Harsh Patel', 'Komal Bhatia', 'Ashok Kumar',
    ];
    const insertCustomer = db.raw.prepare(`
      INSERT INTO customers (id, store_id, customer_code, name, phone, email, address, credit_limit_paise, notes, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?, ?)
    `);
    for (let i = 0; i < customerNames.length; i++) {
      const cid = `cust_${String(i + 1).padStart(3, '0')}`;
      const code = `C-${String(1001 + i)}`;
      const phone = `+91 9${7 + (i % 3)}${String(100 + ((i * 37) % 899))} ${String(10000 + ((i * 211) % 89999))}`;
      const email = i % 3 === 0 ? `${customerNames[i].toLowerCase().replace(/[^a-z]/g, '.')}@example.com` : '';
      const joined = isoAtHour(addDaysIso(todayIso, -Math.floor(40 + rng() * 320)), 11, 0);
      insertCustomer.run(cid, DEMO_STORE_ID, code, customerNames[i], phone, email, 'Bakshi Ka Talab, Lucknow (Demo)', 1500000, joined, joined);
    }

    // 6. Purchase Orders, Goods Receipts & Supplier Payments
    const insertPo = db.raw.prepare(`
      INSERT INTO purchase_orders (
        id, store_id, po_number, supplier_id, order_date, expected_date, status, payment_status,
        subtotal_paise, tax_paise, total_paise, paid_paise, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'usr_owner', ?, ?)
    `);
    const insertPoLine = db.raw.prepare(`
      INSERT INTO purchase_order_lines (
        id, po_id, product_id, product_name_snapshot, ordered_qty, received_qty, rejected_qty,
        unit_cost_paise, gst_rate_bps, line_total_paise
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `);
    const insertReceipt = db.raw.prepare(`
      INSERT INTO goods_receipts (
        id, store_id, po_id, supplier_id, receipt_number, supplier_invoice_ref, total_paise, notes, received_by, received_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Demo verified receipt', 'usr_inventory', ?)
    `);
    const insertSupPay = db.raw.prepare(`
      INSERT INTO supplier_payments (
        id, store_id, supplier_id, po_id, amount_paise, payment_mode, reference_no, notes, paid_by, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Demo settlement', 'usr_accountant', ?)
    `);

    const poSpecs = [
      { num: 'PO-10456', sup: 'sup_1', offset: -10, expOffset: -7, status: 'received', pay: 'paid', items: [0, 4, 6] },
      { num: 'PO-10455', sup: 'sup_2', offset: -6, expOffset: 1, status: 'in_transit', pay: 'due', items: [1, 8, 15] },
      { num: 'PO-10454', sup: 'sup_3', offset: -13, expOffset: -9, status: 'received', pay: 'paid', items: [2, 5, 16] },
      { num: 'PO-10453', sup: 'sup_4', offset: -4, expOffset: 2, status: 'ordered', pay: 'due', items: [7, 10, 17] },
      { num: 'PO-10452', sup: 'sup_1', offset: -17, expOffset: -13, status: 'received', pay: 'partial', items: [3, 14, 22] },
      { num: 'PO-10451', sup: 'sup_2', offset: -20, expOffset: -16, status: 'received', pay: 'due', items: [9, 23, 31] },
      { num: 'PO-10457', sup: 'sup_3', offset: -2, expOffset: 3, status: 'in_transit', pay: 'due', items: [11, 18, 25] },
      { num: 'PO-10458', sup: 'sup_5', offset: -24, expOffset: -20, status: 'received', pay: 'paid', items: [12, 19, 26] },
    ];

    for (let i = 0; i < poSpecs.length; i++) {
      const spec = poSpecs[i];
      const poId = `po_${i + 1}`;
      const orderDate = addDaysIso(todayIso, spec.offset);
      const expectedDate = addDaysIso(todayIso, spec.expOffset);
      const createdAt = isoAtHour(orderDate, 10, 15);
      let subtotal = 0;
      let tax = 0;

      const lineRows = spec.items.map((idx, li) => {
        const prod = seededProducts[idx];
        const qty = 60 + li * 25 + Math.floor(rng() * 40);
        const lineSub = qty * prod.cost;
        const lineTax = roundDiv(lineSub * prod.gst, 10000);
        subtotal += lineSub;
        tax += lineTax;
        return {
          id: `pol_${i + 1}_${li + 1}`,
          prod,
          qty,
          rec: spec.status === 'received' ? qty : 0,
          total: lineSub + lineTax,
        };
      });

      const total = subtotal + tax;
      const paid = spec.pay === 'paid' ? total : spec.pay === 'partial' ? Math.floor(total / 2) : 0;

      insertPo.run(
        poId, DEMO_STORE_ID, spec.num, spec.sup, orderDate, expectedDate,
        spec.status, spec.pay, subtotal, tax, total, paid, '', createdAt, createdAt
      );
      for (const lr of lineRows) {
        insertPoLine.run(lr.id, poId, lr.prod.id, lr.prod.name, lr.qty, lr.rec, lr.prod.cost, lr.prod.gst, lr.total);
      }
      if (spec.status === 'received') {
        insertReceipt.run(
          `grn_${i + 1}`, DEMO_STORE_ID, poId, spec.sup, `GRN-${500 + i}`, `SINV-${spec.sup.toUpperCase()}-${900 + i}`, total, createdAt
        );
      }
      if (paid > 0) {
        insertSupPay.run(
          randomId('spay'), DEMO_STORE_ID, spec.sup, poId, paid, 'bank_transfer', `UTR${20261200 + i}`, createdAt
        );
      }
    }

    // 7. Invoices over the past 28 days (including today)
    const insertInvoice = db.raw.prepare(`
      INSERT INTO invoices (
        id, store_id, invoice_number, customer_id, customer_name_snapshot, prescription_ref,
        tax_mode, gross_paise, line_discount_paise, invoice_discount_paise,
        taxable_paise, tax_paise, cgst_paise, sgst_paise, round_off_paise,
        net_total_paise, paid_paise, due_paise, cogs_paise,
        payment_mode, status, idempotency_key, payload_hash, notes, sold_by, issued_at
      ) VALUES (?, ?, ?, ?, ?, '', 'exclusive', ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 'usr_cashier', ?)
    `);
    const insertInvLine = db.raw.prepare(`
      INSERT INTO invoice_lines (
        id, invoice_id, product_id, batch_id, product_name_snapshot, batch_code_snapshot,
        expiry_date_snapshot, sale_unit_snapshot, quantity, returned_qty,
        unit_price_paise, mrp_paise_snapshot, discount_paise, gst_rate_bps,
        taxable_paise, tax_paise, total_paise, unit_cost_paise_snapshot, cogs_paise
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, ?, ?, ?, ?, ?)
    `);
    const insertCustPay = db.raw.prepare(`
      INSERT INTO customer_payments (
        id, store_id, invoice_id, customer_id, amount_paise, payment_mode, reference_no, notes, received_by, received_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Invoice settlement', 'usr_cashier', ?)
    `);

    const paymentModes: Array<'cash' | 'upi' | 'card' | 'credit'> = ['cash', 'cash', 'cash', 'upi', 'upi', 'card', 'credit'];
    let invSeq = 7764;
    const sellablePool = seededProducts.filter((p) => p.avail >= 15);
    const createdInvoices: Array<{ id: string; lineId: string; prod: typeof seededProducts[0]; custId: string | null; price: number }> = [];

    for (let dayOffset = 27; dayOffset >= 0; dayOffset--) {
      const dateIso = addDaysIso(todayIso, -dayOffset);
      const countToday = dayOffset === 0 ? 6 : 2 + Math.floor(rng() * 3); // ~75–85 invoices
      for (let k = 0; k < countToday; k++) {
        invSeq++;
        const invId = `inv_${invSeq}`;
        const invNum = `INV-${invSeq}`;
        const isWalkIn = rng() < 0.35;
        const custIdx = Math.floor(rng() * 14);
        const custId = isWalkIn ? null : `cust_${String(custIdx + 1).padStart(3, '0')}`;
        const custName = isWalkIn ? 'Walk-in Customer' : customerNames[custIdx];
        const hour = 9 + Math.floor(rng() * 11);
        const minute = Math.floor(rng() * 59);
        const issuedAt = isoAtHour(dateIso, hour, minute);

        const lineCount = 1 + Math.floor(rng() * 4);
        const chosen = new Set<number>();
        while (chosen.size < lineCount) {
          chosen.add(Math.floor(rng() * Math.min(28, sellablePool.length)));
        }

        const lineCalcs = [];
        const lineMeta = [];
        let cogs = 0;
        for (const cIdx of chosen) {
          const sp = sellablePool[cIdx];
          const qty = 1 + Math.floor(rng() * 3);
          const calc = calculateInvoiceLine({
            quantity: qty,
            unitPricePaise: sp.mrp,
            discountPaise: 0,
            gstRateBps: sp.gst,
            taxMode: 'exclusive',
          });
          const lineCogs = qty * sp.cost;
          cogs += lineCogs;
          lineCalcs.push(calc);
          lineMeta.push({ sp, qty, calc, lineCogs });
        }

        const totals = calculateInvoiceTotals(lineCalcs, 0, true);
        let mode = paymentModes[Math.floor(rng() * paymentModes.length)];
        if (mode === 'credit' && !custId) mode = 'cash';

        const paid = mode === 'credit' ? (rng() < 0.4 ? Math.floor(totals.netTotalPaise / 2) : 0) : totals.netTotalPaise;
        const due = totals.netTotalPaise - paid;
        const status = due === 0 ? 'paid' : paid > 0 ? 'partial' : 'credit_due';

        insertInvoice.run(
          invId, DEMO_STORE_ID, invNum, custId, custName,
          totals.grossPaise, totals.lineDiscountPaise,
          totals.taxablePaise, totals.taxPaise, totals.cgstPaise, totals.sgstPaise, totals.roundOffPaise,
          totals.netTotalPaise, paid, due, cogs,
          mode, status, `seed_${invId}`, issuedAt
        );

        for (let li = 0; li < lineMeta.length; li++) {
          const lm = lineMeta[li];
          const lineId = `invl_${invSeq}_${li + 1}`;
          insertInvLine.run(
            lineId, invId, lm.sp.id, lm.sp.batchId, lm.sp.name, lm.sp.batchCode,
            lm.sp.expiryDate, lm.sp.unit, lm.qty, lm.sp.mrp, lm.sp.mrp, lm.sp.gst,
            lm.calc.taxablePaise, lm.calc.taxPaise, lm.calc.totalPaise, lm.sp.cost, lm.lineCogs
          );
          if (li === 0) {
            createdInvoices.push({ id: invId, lineId, prod: lm.sp, custId, price: lm.sp.mrp });
          }
          insertMove.run(
            randomId('mov'), DEMO_STORE_ID, lm.sp.id, lm.sp.batchId, 'sale', -lm.qty,
            Math.max(1, lm.sp.avail), lm.sp.cost, 'invoice', invId, `Sale ${invNum}`, 'usr_cashier', null, issuedAt
          );
        }

        if (paid > 0) {
          insertCustPay.run(
            randomId('cpay'), DEMO_STORE_ID, invId, custId, paid,
            mode === 'credit' ? 'cash' : mode,
            mode === 'upi' ? `UPI${invSeq}88` : mode === 'card' ? `CARD${invSeq}` : '',
            issuedAt
          );
        }
      }
    }

    // Update store invoice_seq to match seeded highest number
    db.raw.prepare('UPDATE stores SET invoice_seq = ? WHERE id = ?').run(invSeq, DEMO_STORE_ID);

    // 8. Supplier Returns
    const insertSupRet = db.raw.prepare(`
      INSERT INTO supplier_returns (
        id, store_id, return_number, supplier_id, batch_id, product_id,
        quantity, estimated_value_paise, credit_amount_paise, credit_note_ref,
        reason, status, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Demo return record', 'usr_pharmacist', ?, ?)
    `);
    const srSpecs = [
      { num: 'RTN-1006', sup: 'sup_1', batch: 'batch_exp_1', prod: seededProducts[6].id, qty: 20, val: 20 * seededProducts[6].cost, reason: 'expired', status: 'pending' },
      { num: 'RTN-1005', sup: 'sup_2', batch: seededProducts[8].batchId, prod: seededProducts[8].id, qty: 15, val: 15 * seededProducts[8].cost, reason: 'overstock', status: 'pending' },
      { num: 'RTN-1004', sup: 'sup_3', batch: seededProducts[5].batchId, prod: seededProducts[5].id, qty: 10, val: 10 * seededProducts[5].cost, reason: 'expired', status: 'approved' },
      { num: 'RTN-1003', sup: 'sup_4', batch: 'batch_exp_3', prod: seededProducts[3].id, qty: 12, val: 12 * seededProducts[3].cost, reason: 'damaged', status: 'pending' },
    ];
    for (let i = 0; i < srSpecs.length; i++) {
      const s = srSpecs[i];
      const dt = isoAtHour(addDaysIso(todayIso, -i - 1), 14, 0);
      insertSupRet.run(`sret_${i + 1}`, DEMO_STORE_ID, s.num, s.sup, s.batch, s.prod, s.qty, s.val, 0, '', s.reason, s.status, dt, dt);
    }

    // 9. Customer Return (pending inspection, quarantined)
    if (createdInvoices.length > 0) {
      const target = createdInvoices[createdInvoices.length - 2];
      const dt = isoAtHour(addDaysIso(todayIso, -1), 16, 30);
      db.raw
        .prepare(`
          INSERT INTO customer_returns (
            id, store_id, return_number, invoice_id, invoice_line_id, customer_id,
            product_id, batch_id, quantity, refund_paise, refund_mode, reason,
            disposition, status, notes, created_by, created_at, updated_at
          ) VALUES ('cret_1', ?, 'CRTN-2001', ?, ?, ?, ?, ?, 1, ?, 'cash', 'Customer purchased extra strip', 'quarantined', 'pending', 'Held in quarantine awaiting pharmacist inspection', 'usr_cashier', ?, ?)
        `)
        .run(DEMO_STORE_ID, target.id, target.lineId, target.custId, target.prod.id, target.prod.batchId, target.price, dt, dt);
    }

    // 10. Notifications
    const insertNotif = db.raw.prepare(`
      INSERT INTO notifications (id, store_id, type, severity, title, message, link, dedupe_key, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);
    insertNotif.run('ntf_1', DEMO_STORE_ID, 'low_stock', 'danger', 'Low stock: Paracetamol 500 mg', 'Only 12 strips left (min. level 50)', '/inventory?status=low_stock', 'low_stock_MED-001', nowUtc);
    insertNotif.run('ntf_2', DEMO_STORE_ID, 'expiry', 'warning', 'Expiry alert: Amoxicillin 500 mg', 'Expires in 18 days (96 strips)', '/expiry-returns?window=30', 'exp_AMX24F089', nowUtc);
    insertNotif.run('ntf_3', DEMO_STORE_ID, 'demand', 'success', 'High demand: ORS (WHO)', 'Steady top mover across the past 7 days', '/inventory/analysis', 'demand_ORS', nowUtc);
    insertNotif.run('ntf_4', DEMO_STORE_ID, 'return', 'warning', 'Customer return awaiting review', 'CRTN-2001 quarantined for pharmacist inspection', '/expiry-returns?tab=customer', 'cret_1_pending', nowUtc);

    // 11. Initial audit entry
    db.raw
      .prepare(`
        INSERT INTO audit_logs (id, store_id, actor_id, actor_name, action, entity_type, entity_id, reason, metadata_json, created_at)
        VALUES ('aud_seed', ?, 'usr_owner', 'Rakesh Sharma', 'demo.seeded', 'store', ?, 'Initial synthetic demo dataset initialized', ?, ?)
      `)
      .run(DEMO_STORE_ID, DEMO_STORE_ID, JSON.stringify({ asOfDate: todayIso, products: catalog.length }), nowUtc);
  });

  return { seeded: true, storeId: DEMO_STORE_ID };
}
