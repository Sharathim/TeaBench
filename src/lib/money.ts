/** Money is kept to 2 decimals and quantities to 3, so sums never show 0.30000000000000004. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

export const CURRENCIES = [
  { code: 'INR', label: 'Indian rupee (₹)' },
  { code: 'LKR', label: 'Sri Lankan rupee (Rs)' },
  { code: 'NPR', label: 'Nepalese rupee (Rs)' },
  { code: 'BDT', label: 'Bangladeshi taka (৳)' },
  { code: 'PKR', label: 'Pakistani rupee (Rs)' },
  { code: 'AED', label: 'UAE dirham (AED)' },
  { code: 'MYR', label: 'Malaysian ringgit (RM)' },
  { code: 'SGD', label: 'Singapore dollar ($)' },
  { code: 'USD', label: 'US dollar ($)' },
  { code: 'GBP', label: 'British pound (£)' },
  { code: 'EUR', label: 'Euro (€)' },
];

/** South Asian currencies group digits as 1,00,000 and shorten to lakh and crore. */
const LAKH_CURRENCIES = new Set(['INR', 'LKR', 'NPR', 'BDT', 'PKR']);

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, decimals: number) {
  const key = `${currency}${decimals}`;
  let found = formatters.get(key);
  if (!found) {
    found = new Intl.NumberFormat(LAKH_CURRENCIES.has(currency) ? 'en-IN' : 'en', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    formatters.set(key, found);
  }
  return found;
}

/** Shows paise only when there are some: ₹15, ₹12.50. */
export function formatMoney(amount: number, currency: string): string {
  const value = round2(amount) || 0;
  return formatter(currency, Number.isInteger(value) ? 0 : 2).format(value).replace('-', '−');
}

/** Short money for chart axes, where space is tight: ₹12K, ₹1.5L. */
export function formatAxis(amount: number, currency: string, compact: boolean): string {
  if (!compact) return formatMoney(amount, currency);
  const abs = Math.abs(amount);
  const steps: [number, string][] = LAKH_CURRENCIES.has(currency)
    ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']]
    : [[1e6, 'M'], [1e3, 'K']];
  const step = steps.find(([size]) => abs >= size);
  if (!step) return formatMoney(amount, currency);
  const short = Math.round((amount / step[0]) * 10) / 10;
  return formatMoney(short, currency).replace(/(\.\d)0$/, '$1') + step[1];
}

const quantity = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
export const formatNumber = (n: number) => quantity.format(round3(n) || 0);

export const UNITS = ['cup', 'glass', 'piece', 'plate', 'packet', 'box', 'bottle', 'kg', 'g', 'litre', 'ml'];

const PLURALS: Record<string, string> = {
  cup: 'cups',
  glass: 'glasses',
  piece: 'pieces',
  plate: 'plates',
  packet: 'packets',
  box: 'boxes',
  bottle: 'bottles',
  litre: 'litres',
};

export const pluralUnit = (unit: string) => PLURALS[unit] ?? unit;

/** Short forms people write in their own lists. */
const UNIT_WORDS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PLURALS).map(([unit, plural]) => [plural, unit])),
  pc: 'piece', pcs: 'piece', no: 'piece', nos: 'piece', each: 'piece', unit: 'piece', units: 'piece',
  pkt: 'packet', pkts: 'packet', pack: 'packet', packs: 'packet',
  btl: 'bottle', btls: 'bottle',
  kgs: 'kg', kilo: 'kg', kilos: 'kg', gm: 'g', gms: 'g', gram: 'g', grams: 'g',
  l: 'litre', lt: 'litre', ltr: 'litre', ltrs: 'litre', liter: 'litre', liters: 'litre', mls: 'ml',
};

/** "Pcs." -> "piece". Words we do not know are kept as they are. */
export function readUnit(text: string): string {
  const word = text.trim().toLowerCase().replace(/\.$/, '');
  return UNIT_WORDS[word] ?? word;
}

/** "1 cup", "8 packets", "2.5 kg" */
export function formatQty(qty: number, unit: string): string {
  const value = round3(qty);
  const word = Math.abs(value) === 1 ? unit : pluralUnit(unit);
  return `${formatNumber(value)} ${word}`.trim();
}

/** Loose goods can be sold in fractions, so their +/- buttons move in quarters. */
export const qtyStep = (unit: string) => (unit === 'kg' || unit === 'litre' ? 0.25 : 1);

/**
 * Reads what a person typed or pasted as an amount: "₹1,250.50", "Rs. 15/-", "12 pcs".
 * Returns null for an empty cell and NaN for something that is not a number.
 */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  // "12,50" is a decimal comma: a thousands comma is always followed by three digits at the end.
  const unified = /^\D*\d+,\d{1,2}\D*$/.test(trimmed) ? trimmed.replace(',', '.') : trimmed;
  const cleaned = unified
    .replace('−', '-')
    .replace(/[,\s]/g, '')
    .replace(/^(rs\.?|inr|[₹$€£৳])/i, '')
    .replace(/(\/-|[a-z]+\.?)$/i, '');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

/** For form fields: an empty or broken entry counts as zero. */
export const toAmount = (text: string) => {
  const value = parseNumber(text);
  return value === null || Number.isNaN(value) ? 0 : value;
};
