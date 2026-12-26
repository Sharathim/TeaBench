export interface Shop {
  name: string;
  address: string;
  phone: string;
  taxId: string;
  billNote: string;
  logoUrl: string;
  currency: string;
  /** Receipt roll width in millimetres. */
  paper: 58 | 80;
  /** Alert level suggested for new items. */
  defaultAlertAt: number;
  lastBillNo: number;
}

export const DEFAULT_SHOP: Shop = {
  name: 'Tea Bench',
  address: '',
  phone: '',
  taxId: '',
  billNote: 'Thank you, visit again!',
  logoUrl: '',
  currency: 'INR',
  paper: 80,
  defaultAlertAt: 10,
  lastBillNo: 0,
};

export interface Item {
  id: string;
  name: string;
  category: string;
  unit: string;
  /** Selling amount for one unit. */
  price: number;
  /** Making amount for one unit. */
  cost: number;
  /** False for things made fresh on order, which never run out in the system. */
  trackStock: boolean;
  /** Can go below zero when a sale is billed before new stock is recorded. */
  stock: number;
  alertAt: number;
  imageUrl: string;
}

export type ItemDraft = Omit<Item, 'id'>;

export interface BillLine {
  itemId: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  /** Price and cost are copied at sale time so old reports never change. */
  price: number;
  cost: number;
  tracked: boolean;
}

export interface Bill {
  id: string;
  no: number;
  at: Date;
  /** Local calendar day (YYYY-MM-DD) and hour (00-23) the sale counts towards. */
  day: string;
  hour: string;
  lines: BillLine[];
  subtotal: number;
  discount: number;
  total: number;
  cost: number;
  /** Cash handed over, or null when it was not entered. */
  received: number | null;
  note: string;
  status: 'paid' | 'cancelled';
}

export interface Expense {
  id: string;
  amount: number;
  category: string;
  note: string;
  day: string;
  at: Date;
}

export type StockChangeKind = 'add' | 'waste' | 'count';

export interface StockChange {
  id: string;
  kind: StockChangeKind;
  qty: number;
  note: string;
  at: Date;
}

export interface Slot {
  bills: number;
  sales: number;
  cost: number;
  waste: number;
  expenses: number;
}

export interface Totals extends Slot {
  /** Before discount. `sales` is after discount. */
  gross: number;
  discount: number;
}

export interface ItemStat {
  name: string;
  category: string;
  qty: number;
  sales: number;
  cost: number;
}

/**
 * Running totals for one day or one month, updated together with every bill.
 * Reports read a handful of these and never have to load the bills themselves.
 */
export interface Summary extends Totals {
  /** YYYY-MM-DD for a day, YYYY-MM for a month. */
  id: string;
  /** Hours (00-23) inside a day, or days (01-31) inside a month. */
  slots: Record<string, Slot>;
  items: Record<string, ItemStat>;
}
