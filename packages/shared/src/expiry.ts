/**
 * Date-only expiry helpers and conservative pharmacy safety rules.
 * All comparisons use YYYY-MM-DD in the store's local timezone (default Asia/Kolkata).
 */

export type ExpiryBand = 'expired' | 'd0_30' | 'd31_60' | 'd61_90' | 'safe';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_YEAR_RE = /^(\d{4})-(\d{2})$/;

export function getStoreTodayIso(timezone = 'Asia/Kolkata', now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

/**
 * Normalizes a YYYY-MM-DD or YYYY-MM expiry string.
 * For YYYY-MM (month precision), uses the conservative FIRST day of that month
 * for blocking uncertainty OR returns end-of-month if explicitly requested.
 * By default for pharmacy safety, month-only labels block from the 1st of the expiry month.
 */
export function normalizeExpiryDate(input: string, precision: 'day' | 'month' = 'day'): string {
  const trimmed = input.trim();
  const dayMatch = ISO_DATE_RE.exec(trimmed);
  if (dayMatch) {
    const y = Number(dayMatch[1]);
    const m = Number(dayMatch[2]);
    const d = Number(dayMatch[3]);
    if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) {
      throw new Error(`Invalid expiry date: ${input}`);
    }
    if (precision === 'month') {
      return `${dayMatch[1]}-${dayMatch[2]}-01`;
    }
    return trimmed;
  }
  const monthMatch = MONTH_YEAR_RE.exec(trimmed);
  if (monthMatch) {
    const m = Number(monthMatch[2]);
    if (m < 1 || m > 12) {
      throw new Error(`Invalid expiry month: ${input}`);
    }
    return `${monthMatch[1]}-${monthMatch[2]}-01`;
  }
  throw new Error(`Unsupported expiry format: ${input}. Expected YYYY-MM-DD or YYYY-MM`);
}

export function parseIsoDateUtcMs(isoDate: string): number {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function daysUntilExpiry(expiryDate: string, todayIso: string): number {
  const normalized = expiryDate.length === 7 ? `${expiryDate}-01` : expiryDate;
  const expMs = parseIsoDateUtcMs(normalized);
  const todayMs = parseIsoDateUtcMs(todayIso);
  return Math.round((expMs - todayMs) / 86400000);
}

/**
 * Conservative rule: expired on or before todayIso -> NOT eligible for sale.
 */
export function isBatchExpired(expiryDate: string, todayIso: string): boolean {
  return daysUntilExpiry(expiryDate, todayIso) <= 0;
}

export function getExpiryBand(expiryDate: string, todayIso: string): ExpiryBand {
  const days = daysUntilExpiry(expiryDate, todayIso);
  if (days <= 0) return 'expired';
  if (days <= 30) return 'd0_30';
  if (days <= 60) return 'd31_60';
  if (days <= 90) return 'd61_90';
  return 'safe';
}

export function formatExpiryShort(expiryDate: string): string {
  const normalized = expiryDate.length === 7 ? `${expiryDate}-01` : expiryDate;
  const match = ISO_DATE_RE.exec(normalized);
  if (!match) return expiryDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mIdx = Number(match[2]) - 1;
  return `${match[3]} ${months[mIdx] ?? match[2]} ${match[1]}`;
}

export interface FefoBatchCandidate {
  id: string;
  expiryDate: string;
  availableQty: number;
  status: string;
  createdAt: string;
}

export interface FefoAllocation {
  batchId: string;
  quantity: number;
  expiryDate: string;
}

/**
 * First-Expiry-First-Out (FEFO) batch allocator.
 * Strictly excludes expired, quarantined, recalled, and non-available batches.
 */
export function allocateFefo(
  candidates: FefoBatchCandidate[],
  requestedQty: number,
  todayIso: string
): FefoAllocation[] {
  const qty = Math.trunc(requestedQty);
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error('Requested quantity must be a positive integer');
  }

  const eligible = candidates
    .filter((b) => b.status === 'available' && b.availableQty > 0 && !isBatchExpired(b.expiryDate, todayIso))
    .sort((a, b) => {
      if (a.expiryDate !== b.expiryDate) {
        return a.expiryDate.localeCompare(b.expiryDate);
      }
      if (a.createdAt !== b.createdAt) {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return a.id.localeCompare(b.id);
    });

  let remaining = qty;
  const allocations: FefoAllocation[] = [];

  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, batch.availableQty);
    allocations.push({
      batchId: batch.id,
      quantity: take,
      expiryDate: batch.expiryDate,
    });
    remaining -= take;
  }

  if (remaining > 0) {
    throw new Error(`Insufficient eligible non-expired stock. Short by ${remaining} unit(s).`);
  }

  return allocations;
}
