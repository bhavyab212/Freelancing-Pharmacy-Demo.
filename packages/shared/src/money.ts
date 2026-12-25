/**
 * Exact integer paise money utilities (1 INR = 100 paise).
 * All financial calculations avoid floating-point drift.
 */

export type TaxMode = 'exclusive' | 'inclusive';

export interface LineCalcInput {
  quantity: number;
  unitPricePaise: number;
  discountPaise?: number;
  gstRateBps: number; // basis points: 1200 = 12.00%, 500 = 5.00%, 1800 = 18.00%
  taxMode: TaxMode;
}

export interface LineCalcResult {
  grossPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
}

/**
 * Half-up integer division for positive/negative BigInt-safe numerator/denominator.
 */
export function roundDiv(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    throw new Error('Denominator must be positive');
  }
  const n = BigInt(Math.trunc(numerator));
  const d = BigInt(Math.trunc(denominator));
  const sign = n < 0n ? -1n : 1n;
  const absN = n < 0n ? -n : n;
  const q = absN / d;
  const r = absN % d;
  const rounded = r * 2n >= d ? q + 1n : q;
  return Number(sign * rounded);
}

/**
 * Calculates a single invoice line with exact integer paise.
 * Discounts are applied BEFORE tax in exclusive mode, and deducted from the
 * gross inclusive amount in inclusive mode (with tax back-calculated cleanly).
 */
export function calculateInvoiceLine(input: LineCalcInput): LineCalcResult {
  const qty = Math.trunc(input.quantity);
  const price = Math.trunc(input.unitPricePaise);
  const discount = Math.trunc(input.discountPaise ?? 0);
  const rateBps = Math.trunc(input.gstRateBps);

  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error('Quantity must be a positive integer');
  }
  if (!Number.isInteger(price) || price < 0) {
    throw new Error('Unit price must be a non-negative integer (paise)');
  }
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 5000) {
    throw new Error('GST rate basis points must be between 0 and 5000');
  }

  const grossPaise = qty * price;
  if (!Number.isInteger(discount) || discount < 0 || discount > grossPaise) {
    throw new Error('Discount must be between 0 and line gross amount');
  }

  const afterDiscount = grossPaise - discount;

  let taxablePaise: number;
  let taxPaise: number;
  let totalPaise: number;

  if (input.taxMode === 'inclusive') {
    totalPaise = afterDiscount;
    taxablePaise = roundDiv(afterDiscount * 10000, 10000 + rateBps);
    taxPaise = totalPaise - taxablePaise;
  } else {
    taxablePaise = afterDiscount;
    taxPaise = roundDiv(taxablePaise * rateBps, 10000);
    totalPaise = taxablePaise + taxPaise;
  }

  const cgstPaise = Math.floor(taxPaise / 2);
  const sgstPaise = taxPaise - cgstPaise;

  return {
    grossPaise,
    discountPaise: discount,
    taxablePaise,
    taxPaise,
    cgstPaise,
    sgstPaise,
    totalPaise,
  };
}

export interface InvoiceTotals {
  grossPaise: number;
  lineDiscountPaise: number;
  invoiceDiscountPaise: number;
  totalDiscountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  roundOffPaise: number;
  netTotalPaise: number;
}

export function calculateInvoiceTotals(
  lines: LineCalcResult[],
  invoiceDiscountPaise = 0,
  roundToRupee = false
): InvoiceTotals {
  const grossPaise = lines.reduce((acc, l) => acc + l.grossPaise, 0);
  const lineDiscountPaise = lines.reduce((acc, l) => acc + l.discountPaise, 0);
  const preInvTotal = lines.reduce((acc, l) => acc + l.totalPaise, 0);

  const invDisc = Math.trunc(invoiceDiscountPaise);
  if (invDisc < 0 || invDisc > preInvTotal) {
    throw new Error('Invoice discount cannot exceed subtotal');
  }

  // Proportionally reduce taxable/tax if invoice-level discount applied
  let taxablePaise = lines.reduce((acc, l) => acc + l.taxablePaise, 0);
  let taxPaise = lines.reduce((acc, l) => acc + l.taxPaise, 0);

  if (invDisc > 0 && preInvTotal > 0) {
    const newTotal = preInvTotal - invDisc;
    const taxShare = roundDiv(taxPaise * newTotal, preInvTotal);
    taxPaise = taxShare;
    taxablePaise = newTotal - taxPaise;
  }

  const cgstPaise = Math.floor(taxPaise / 2);
  const sgstPaise = taxPaise - cgstPaise;
  const rawNet = taxablePaise + taxPaise;

  let roundOffPaise = 0;
  let netTotalPaise = rawNet;
  if (roundToRupee) {
    const roundedRupees = roundDiv(rawNet, 100) * 100;
    roundOffPaise = roundedRupees - rawNet;
    netTotalPaise = roundedRupees;
  }

  return {
    grossPaise,
    lineDiscountPaise,
    invoiceDiscountPaise: invDisc,
    totalDiscountPaise: lineDiscountPaise + invDisc,
    taxablePaise,
    taxPaise,
    cgstPaise,
    sgstPaise,
    roundOffPaise,
    netTotalPaise,
  };
}

/**
 * Formats integer paise as Indian Rupee currency string (e.g. ₹4,82,360.00).
 */
export function formatInr(paise: number, showDecimals = true): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const negative = safe < 0;
  const absPaise = Math.abs(safe);
  const rupees = Math.floor(absPaise / 100);
  const rem = absPaise % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const sign = negative ? '-' : '';
  if (!showDecimals && rem === 0) {
    return `${sign}₹${formattedRupees}`;
  }
  return `${sign}₹${formattedRupees}.${String(rem).padStart(2, '0')}`;
}

export function formatInrCompact(paise: number): string {
  const safe = Number.isFinite(paise) ? paise : 0;
  const rupees = safe / 100;
  if (Math.abs(rupees) >= 10000000) {
    return `₹${(rupees / 10000000).toFixed(2)}Cr`;
  }
  if (Math.abs(rupees) >= 100000) {
    return `₹${(rupees / 100000).toFixed(2)}L`;
  }
  return formatInr(safe, false);
}

export function rupeesToPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? Number(rupees.trim()) : rupees;
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Invalid rupee amount');
  }
  return Math.round(num * 100);
}

export function paiseToRupeesNumber(paise: number): number {
  return Math.trunc(paise) / 100;
}
