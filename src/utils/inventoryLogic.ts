export type ExpiryStatus =
  | 'EXPIRED'
  | 'EXPIRING_30'
  | 'EXPIRING_60'
  | 'EXPIRING_90'
  | 'SAFE';

export type StockHealthStatus = 'OUT_OF_STOCK' | 'LOW_STOCK' | 'IN_STOCK';

export interface ExpiryClassification {
  status: ExpiryStatus;
  label: string;
  shortLabel: string;
  daysRemaining: number;
  isDispenseBlocked: boolean;
  tone: 'danger' | 'warning' | 'info' | 'success';
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Parse a YYYY-MM-DD date string strictly into UTC midnight timestamp
 * so timezone offsets never shift expiry calculations by a day.
 */
export function parseIsoDateUtc(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid date format: "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = Date.UTC(year, month - 1, day);
  const check = new Date(parsed);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: "${dateStr}".`);
  }
  return parsed;
}

export function getTodayIsoUtc(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilExpiry(
  expiryDate: string,
  referenceDate: string = getTodayIsoUtc(),
): number {
  const expiryMs = parseIsoDateUtc(expiryDate);
  const refMs = parseIsoDateUtc(referenceDate);
  return Math.floor((expiryMs - refMs) / MS_PER_DAY);
}

export function classifyExpiry(
  expiryDate: string,
  referenceDate: string = getTodayIsoUtc(),
): ExpiryClassification {
  const daysRemaining = daysUntilExpiry(expiryDate, referenceDate);

  if (daysRemaining < 0) {
    return {
      status: 'EXPIRED',
      label: 'Expired',
      shortLabel: 'Expired',
      daysRemaining,
      isDispenseBlocked: true,
      tone: 'danger',
    };
  }
  if (daysRemaining <= 30) {
    return {
      status: 'EXPIRING_30',
      label: 'Expiring within 30 days',
      shortLabel: '≤ 30 days',
      daysRemaining,
      isDispenseBlocked: false,
      tone: 'danger',
    };
  }
  if (daysRemaining <= 60) {
    return {
      status: 'EXPIRING_60',
      label: 'Expiring within 60 days',
      shortLabel: '≤ 60 days',
      daysRemaining,
      isDispenseBlocked: false,
      tone: 'warning',
    };
  }
  if (daysRemaining <= 90) {
    return {
      status: 'EXPIRING_90',
      label: 'Expiring within 90 days',
      shortLabel: '≤ 90 days',
      daysRemaining,
      isDispenseBlocked: false,
      tone: 'info',
    };
  }
  return {
    status: 'SAFE',
    label: 'Safe expiry period',
    shortLabel: 'Safe',
    daysRemaining,
    isDispenseBlocked: false,
    tone: 'success',
  };
}

export function classifyStockHealth(
  quantity: number,
  minThreshold: number,
): StockHealthStatus {
  if (quantity <= 0) return 'OUT_OF_STOCK';
  if (quantity <= minThreshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export interface StockValidationResult {
  allowed: boolean;
  newQuantity: number;
  error?: string;
}

/**
 * Validates stock movement rules:
 * - No negative resulting stock.
 * - Expired medicines cannot be dispensed via Stock-Out.
 * - Transaction quantity must be a positive integer for IN/OUT, or >= 0 for ADJUST.
 */
export function validateStockTransaction(params: {
  currentQuantity: number;
  transactionType: 'IN' | 'OUT' | 'ADJUST';
  quantity: number;
  expiryDate: string;
  referenceDate?: string;
}): StockValidationResult {
  const { currentQuantity, transactionType, quantity, expiryDate, referenceDate } = params;

  if (!Number.isInteger(quantity)) {
    return {
      allowed: false,
      newQuantity: currentQuantity,
      error: 'Quantity must be a whole number.',
    };
  }

  if (transactionType === 'IN') {
    if (quantity <= 0) {
      return {
        allowed: false,
        newQuantity: currentQuantity,
        error: 'Stock-in quantity must be greater than zero.',
      };
    }
    return {
      allowed: true,
      newQuantity: currentQuantity + quantity,
    };
  }

  if (transactionType === 'OUT') {
    if (quantity <= 0) {
      return {
        allowed: false,
        newQuantity: currentQuantity,
        error: 'Stock-out quantity must be greater than zero.',
      };
    }
    const expiry = classifyExpiry(expiryDate, referenceDate);
    if (expiry.isDispenseBlocked) {
      return {
        allowed: false,
        newQuantity: currentQuantity,
        error: 'Expired medicines cannot be dispensed as available stock.',
      };
    }
    if (quantity > currentQuantity) {
      return {
        allowed: false,
        newQuantity: currentQuantity,
        error: `Insufficient stock. Only ${currentQuantity} unit(s) available.`,
      };
    }
    return {
      allowed: true,
      newQuantity: currentQuantity - quantity,
    };
  }

  // ADJUST sets stock to an absolute audited count
  if (quantity < 0) {
    return {
      allowed: false,
      newQuantity: currentQuantity,
      error: 'Adjusted stock quantity cannot be negative.',
    };
  }
  return {
    allowed: true,
    newQuantity: quantity,
  };
}

export function formatCurrency(value: number | string): string {
  const num = typeof value === 'string' ? Number.parseFloat(value) : value;
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  const dt = isoMatch
    ? new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])))
    : new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection characters
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}
