import { describe, it, expect } from 'vitest';
import {
  allocateFefo,
  calculateInvoiceLine,
  calculateInvoiceTotals,
  daysUntilExpiry,
  escapeCsvCell,
  formatInr,
  getExpiryBand,
  hasPermission,
  isBatchExpired,
  mapAndValidateImportRows,
  maskPhone,
  normalizeExpiryDate,
  parseFlexibleExpiry,
  sanitizeFilename,
} from '../../packages/shared/src/index.js';

describe('Money & GST calculations (integer paise)', () => {
  it('computes exclusive GST accurately without floating-point drift', () => {
    const line = calculateInvoiceLine({
      quantity: 2,
      unitPricePaise: 2000, // ₹20.00
      discountPaise: 0,
      gstRateBps: 1200, // 12%
      taxMode: 'exclusive',
    });
    expect(line.grossPaise).toBe(4000);
    expect(line.taxablePaise).toBe(4000);
    expect(line.taxPaise).toBe(480);
    expect(line.cgstPaise).toBe(240);
    expect(line.sgstPaise).toBe(240);
    expect(line.totalPaise).toBe(4480);
  });

  it('computes inclusive GST back-calculation cleanly', () => {
    const line = calculateInvoiceLine({
      quantity: 1,
      unitPricePaise: 11200, // ₹112.00 incl 12%
      gstRateBps: 1200,
      taxMode: 'inclusive',
    });
    expect(line.totalPaise).toBe(11200);
    expect(line.taxablePaise).toBe(10000);
    expect(line.taxPaise).toBe(1200);
  });

  it('applies invoice-level discount and rupee round-off', () => {
    const l1 = calculateInvoiceLine({ quantity: 2, unitPricePaise: 3600, gstRateBps: 1200, taxMode: 'exclusive' });
    const l2 = calculateInvoiceLine({ quantity: 1, unitPricePaise: 8500, gstRateBps: 1200, taxMode: 'exclusive' });
    const totals = calculateInvoiceTotals([l1, l2], 0, true);
    expect(totals.grossPaise).toBe(15700);
    expect(totals.netTotalPaise % 100).toBe(0);
    expect(totals.cgstPaise + totals.sgstPaise).toBe(totals.taxPaise);
  });

  it('formats INR using en-IN grouping', () => {
    expect(formatInr(48236000, false)).toBe('₹4,82,360');
    expect(formatInr(1250)).toBe('₹12.50');
  });
});

describe('Expiry & FEFO allocation invariants', () => {
  const today = '2026-12-25';

  it('blocks expired and same-day expiry conservatively', () => {
    expect(isBatchExpired('2026-12-24', today)).toBe(true);
    expect(isBatchExpired('2026-12-25', today)).toBe(true);
    expect(isBatchExpired('2026-12-26', today)).toBe(false);
    expect(daysUntilExpiry('2027-01-04', today)).toBe(10);
  });

  it('normalizes month-only expiry conservatively to 1st of month', () => {
    expect(normalizeExpiryDate('2027-05', 'month')).toBe('2027-05-01');
  });

  it('classifies expiry risk bands mutually exclusively', () => {
    expect(getExpiryBand('2026-12-20', today)).toBe('expired');
    expect(getExpiryBand('2027-01-10', today)).toBe('d0_30');
    expect(getExpiryBand('2027-02-10', today)).toBe('d31_60');
    expect(getExpiryBand('2027-03-10', today)).toBe('d61_90');
    expect(getExpiryBand('2027-06-10', today)).toBe('safe');
  });

  it('allocates FEFO across eligible batches and ignores expired/quarantined', () => {
    const allocs = allocateFefo(
      [
        { id: 'b_exp', expiryDate: '2026-11-01', availableQty: 50, status: 'available', createdAt: '2026-01-01' },
        { id: 'b_q', expiryDate: '2027-01-05', availableQty: 50, status: 'quarantined', createdAt: '2026-01-01' },
        { id: 'b_late', expiryDate: '2027-08-01', availableQty: 10, status: 'available', createdAt: '2026-01-01' },
        { id: 'b_soon', expiryDate: '2027-02-01', availableQty: 4, status: 'available', createdAt: '2026-01-01' },
      ],
      7,
      today
    );
    expect(allocs).toEqual([
      { batchId: 'b_soon', quantity: 4, expiryDate: '2027-02-01' },
      { batchId: 'b_late', quantity: 3, expiryDate: '2027-08-01' },
    ]);
  });

  it('throws when only expired stock exists', () => {
    expect(() =>
      allocateFefo(
        [{ id: 'b_exp', expiryDate: '2026-10-01', availableQty: 100, status: 'available', createdAt: '2026-01-01' }],
        1,
        today
      )
    ).toThrow(/Insufficient eligible non-expired stock/);
  });
});

describe('Security helpers (RBAC, masking, CSV escaping)', () => {
  it('enforces role boundaries accurately', () => {
    expect(hasPermission('owner', 'backup:manage')).toBe(true);
    expect(hasPermission('cashier', 'backup:manage')).toBe(false);
    expect(hasPermission('cashier', 'inventory:adjust')).toBe(false);
    expect(hasPermission('pharmacist', 'returns:restock')).toBe(true);
    expect(hasPermission('accountant', 'reports:export')).toBe(true);
  });

  it('escapes spreadsheet formula injection in CSV exports', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeFilename('../etc/passwd.csv')).toBe('etc-passwd.csv');
  });

  it('masks customer phone numbers by default', () => {
    expect(maskPhone('+91 98111 12345')).toContain('•••');
  });
});

describe('Smart Import Mapper (Excel, CSV, Marg ERP, Busy)', () => {
  it('parses Marg/Busy flexible expiry formats including MM/YY and DD-MM-YYYY', () => {
    expect(parseFlexibleExpiry('08/27')).toBe('2027-08-01');
    expect(parseFlexibleExpiry('12-2028')).toBe('2028-12-01');
    expect(parseFlexibleExpiry('15/06/2027')).toBe('2027-06-15');
    expect(parseFlexibleExpiry('2027-09-30')).toBe('2027-09-30');
  });

  it('auto-detects Marg ERP headers and validates rows', () => {
    const res = mapAndValidateImportRows(
      ['Item Code', 'Item Name', 'Group', 'B.No', 'Exp', 'Cl. Qty', 'P.Rate', 'MRP'],
      [{ 'Item Code': 'M1', 'Item Name': 'Dolo 650', Group: 'Tablets', 'B.No': 'DL99', Exp: '09/27', 'Cl. Qty': '40', 'P.Rate': '22.50', MRP: '36.00' }],
      'auto'
    );
    expect(res.detectedProfile).toBe('marg');
    expect(res.validCount).toBe(1);
    expect(res.rows[0].data.expiry_date).toBe('2027-09-01');
    expect(res.rows[0].data.batch_code).toBe('DL99');
  });

  it('auto-detects Busy Accounting headers and flags missing MRP', () => {
    const res = mapAndValidateImportRows(
      ['Particulars', 'Batch No', 'Expiry', 'Closing Stock', 'Pur. Rate', 'MRP'],
      [{ Particulars: 'Cetirizine 10 mg', 'Batch No': 'CT12', Expiry: '06/28', 'Closing Stock': '25', 'Pur. Rate': '18.00', MRP: '' }],
      'auto'
    );
    expect(res.detectedProfile).toBe('busy');
    expect(res.errorCount).toBe(1);
  });
});
