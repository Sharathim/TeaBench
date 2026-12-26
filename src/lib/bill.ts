import { round2, round3 } from './money';
import type { BillLine, Item } from './types';

export interface Discount {
  kind: 'amount' | 'percent';
  value: number;
}

export interface BillTotals {
  subtotal: number;
  discount: number;
  total: number;
  cost: number;
}

export const lineTotal = (line: { qty: number; price: number }) => round2(line.qty * line.price);
export const lineCost = (line: { qty: number; cost: number }) => round2(line.qty * line.cost);

const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));

export function billTotals(lines: BillLine[], discount: Discount): BillTotals {
  const subtotal = sum(lines.map(lineTotal));
  const asked = discount.kind === 'percent' ? (subtotal * discount.value) / 100 : discount.value;
  // A discount can make a bill free but never negative.
  const applied = round2(Math.min(Math.max(asked, 0), subtotal));
  return {
    subtotal,
    discount: applied,
    total: round2(subtotal - applied),
    cost: sum(lines.map(lineCost)),
  };
}

export const toBillLine = (item: Item, qty: number): BillLine => ({
  itemId: item.id,
  name: item.name,
  category: item.category,
  unit: item.unit,
  qty: round3(qty),
  price: item.price,
  cost: item.cost,
  tracked: item.trackStock,
});

/** The next few amounts a customer is likely to hand over: 85 -> 90, 100, 200 */
export function cashSuggestions(total: number): number[] {
  if (total <= 0) return [];
  const rounded = [10, 50, 100, 200, 500].map((note) => Math.ceil(total / note) * note);
  return [...new Set(rounded)]
    .filter((amount) => amount > total)
    .sort((a, b) => a - b)
    .slice(0, 3);
}
