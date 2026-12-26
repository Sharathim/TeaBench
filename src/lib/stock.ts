import { formatQty, round3 } from './money';
import type { Item } from './types';

export type StockStatus = 'ok' | 'low' | 'out' | 'fresh';

/** Puts names in order, with "Tea 2" before "Tea 10". Much faster on long lists than localeCompare. */
export const compareNames = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

type Stocked = Pick<Item, 'trackStock' | 'stock' | 'alertAt'>;

export function stockStatus(item: Stocked): StockStatus {
  if (!item.trackStock) return 'fresh';
  const stock = round3(item.stock);
  if (stock <= 0) return 'out';
  return stock <= item.alertAt ? 'low' : 'ok';
}

/**
 * How full the chai glass is drawn, from 0 to 1. The alert level always sits at
 * one third, so "tea below the line" means the same thing for every item.
 */
export function stockLevel(item: Stocked): number {
  if (!item.trackStock) return 1;
  if (round3(item.stock) <= 0) return 0;
  if (item.alertAt <= 0) return 1;
  return Math.min(1, Math.max(0.07, item.stock / (item.alertAt * 3)));
}

export function stockText(item: Stocked & Pick<Item, 'unit'>): string {
  if (!item.trackStock) return 'Made fresh';
  const stock = round3(item.stock);
  if (stock < 0) return `Oversold by ${formatQty(-stock, item.unit)}`;
  if (stock === 0) return 'Out of stock';
  return `${formatQty(stock, item.unit)} left`;
}

/** Items to buy, the most urgent first. */
export function needsRestock(items: Item[]): Item[] {
  return items
    .filter((item) => {
      const status = stockStatus(item);
      return status === 'low' || status === 'out';
    })
    .sort((a, b) => stockLevel(a) - stockLevel(b) || compareNames(a.name, b.name));
}

export function shoppingList(items: Item[], shopName: string): string {
  const lines = needsRestock(items).map(
    (item) => `• ${item.name}: ${stockText(item).toLowerCase()} (alert at ${formatQty(item.alertAt, item.unit)})`,
  );
  return [`To buy for ${shopName}`, ...lines].join('\n');
}
