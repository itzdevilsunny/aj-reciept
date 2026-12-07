const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one > 0 ? `${TENS[ten]} ${ONES[one]}` : TENS[ten];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  if (hundred > 0 && rest > 0) {
    return `${ONES[hundred]} Hundred ${twoDigitsToWords(rest)}`;
  }
  if (hundred > 0) {
    return `${ONES[hundred]} Hundred`;
  }
  return twoDigitsToWords(rest);
}

/**
 * Converts an integer Rupee value into Indian numbering words:
 * e.g., 262 -> "Rs. Two Hundred Sixty Two Only"
 * e.g., 124560 -> "Rs. One Lakh Twenty Four Thousand Five Hundred Sixty Only"
 */
export function amountInWordsIndian(amount: number): string {
  const rounded = Math.round(Math.abs(Number(amount) || 0));
  if (rounded === 0) {
    return 'Rs. Zero Only';
  }

  let num = rounded;
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  if (crore > 0) {
    parts.push(`${threeDigitsToWords(crore)} Crore`);
  }

  const lakh = Math.floor(num / 100000);
  num %= 100000;
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  }

  const thousand = Math.floor(num / 1000);
  num %= 1000;
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  }

  if (num > 0) {
    parts.push(threeDigitsToWords(num));
  }

  const prefix = Number(amount) < 0 ? 'Minus Rs.' : 'Rs.';
  return `${prefix} ${parts.join(' ').replace(/\s+/g, ' ').trim()} Only`;
}

/**
 * Formats YYYY-MM-DD or ISO date string into DD/MM/YYYY
 */
export function formatDateDDMMYYYY(dateInput?: string | Date | null): string {
  if (!dateInput) return '-';
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Formats Date to HH:MM:SS (24-hour)
 */
export function formatTimeHHMMSS(dateInput: Date = new Date()): string {
  const hh = String(dateInput.getHours()).padStart(2, '0');
  const mm = String(dateInput.getMinutes()).padStart(2, '0');
  const ss = String(dateInput.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Computes automatic paise round-off to nearest whole rupee
 * e.g., 261.65 -> roundOff = +0.35, rounded = 262
 */
export function computeAutoRoundOff(rawTotal: number): { roundOff: number; roundedTotal: number } {
  const roundedTotal = Math.round(rawTotal);
  const roundOff = Number((roundedTotal - rawTotal).toFixed(2));
  return { roundOff, roundedTotal };
}

/**
 * Resolves effective making percentage out of metal value/rate for percentage-only display
 * (supports native 'percent' mode and converts legacy flat/per_gram records cleanly).
 */
export function isReturnItem(purity?: string | null, description?: string | null): boolean {
  const p = String(purity || '').toLowerCase();
  const d = String(description || '').toLowerCase();
  return (
    p.includes('old') ||
    /\bold\b/.test(d) ||
    d.includes('return') ||
    d.includes('वापसी')
  );
}

export function isSilverItem(purity?: string | null, description?: string | null): boolean {
  const p = String(purity || '').toLowerCase();
  const d = String(description || '').toLowerCase();
  if (p.includes('silver') || p.includes('925') || p.includes('999 fine') || p.includes('चांदी')) {
    return true;
  }
  if (p.includes('24k') || p.includes('22k') || p.includes('18k') || p.includes('14k') || p.includes('old')) {
    return false;
  }
  return d.includes('silver') || d.includes('payal') || d.includes('bichiya') || d.includes('chandi');
}

export function getItemMakingPercent(it: any): number {
  const makingType = it?.making_charge_type;
  const makingRate = Number(it?.making_charge_rate ?? 0);
  if (makingType === 'percent') {
    return Number(Math.max(0, makingRate).toFixed(2));
  }
  const netWt = Math.abs(
    Number(it?.net_wt ?? it?.net_weight ?? it?.gross_wt ?? it?.gross_weight ?? 0)
  );
  const rate = Number(it?.rate ?? it?.metal_rate ?? 0);
  const making = Math.abs(Number(it?.making_charge ?? it?.making_charge_total ?? 0));
  const metalVal = netWt * rate;
  if (metalVal > 0 && making > 0) {
    return Number(((making / metalVal) * 100).toFixed(2));
  }
  return 0;
}
