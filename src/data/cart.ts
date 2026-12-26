import { useSyncExternalStore } from 'react';
import { round3 } from '../lib/money';

/**
 * The bills being made right now. Several can stay open, because tea shop
 * customers often sit, order more, and pay at the end. They are kept on this
 * device only, so a refresh or a flat battery does not lose them.
 */
export interface CartLine {
  itemId: string;
  qty: number;
}

export interface OpenBill {
  id: string;
  lines: CartLine[];
  /** Customer name or table. Also used as the tab name. */
  note: string;
  discount: string;
  discountKind: 'amount' | 'percent';
  received: string;
}

interface CartState {
  bills: OpenBill[];
  activeId: string;
}

let counter = 0;
const newBill = (): OpenBill => ({
  id: `${Date.now().toString(36)}-${counter++}`,
  lines: [],
  note: '',
  discount: '',
  discountKind: 'amount',
  received: '',
});

function startingState(): CartState {
  const bill = newBill();
  return { bills: [bill], activeId: bill.id };
}

let state = startingState();
let storageKey = '';
const listeners = new Set<() => void>();

function set(next: CartState) {
  state = next;
  try {
    if (storageKey) localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage is full or blocked. The open bills still work until the page is closed.
  }
  for (const listener of listeners) listener();
}

/** Loads the open bills of the owner who signed in. */
export function openCart(uid: string) {
  storageKey = `tb.cart.${uid}`;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as CartState | null;
    state = saved?.bills?.some((bill) => bill.id === saved.activeId) ? saved : startingState();
  } catch {
    state = startingState();
  }
}

const editActive = (change: (bill: OpenBill) => Partial<OpenBill>) =>
  set({
    ...state,
    bills: state.bills.map((bill) => (bill.id === state.activeId ? { ...bill, ...change(bill) } : bill)),
  });

export const cart = {
  setQty(itemId: string, qty: number) {
    const next = round3(qty);
    editActive(({ lines }) => {
      if (next <= 0) return { lines: lines.filter((line) => line.itemId !== itemId) };
      return lines.some((line) => line.itemId === itemId)
        ? { lines: lines.map((line) => (line.itemId === itemId ? { ...line, qty: next } : line)) }
        : { lines: [...lines, { itemId, qty: next }] };
    });
  },
  /** Adds to what is already on the bill, or takes away with a negative step. */
  add(itemId: string, step = 1) {
    const current = activeBill(state).lines.find((line) => line.itemId === itemId)?.qty ?? 0;
    cart.setQty(itemId, current + step);
  },
  edit(changes: Partial<Pick<OpenBill, 'note' | 'discount' | 'discountKind' | 'received' | 'lines'>>) {
    editActive(() => changes);
  },
  openAnother() {
    const bill = newBill();
    set({ bills: [...state.bills, bill], activeId: bill.id });
  },
  switchTo(id: string) {
    set({ ...state, activeId: id });
  },
  /** Removes the current bill after it is saved or cleared, and moves on to the next open one. */
  finish() {
    const bills = state.bills.filter((bill) => bill.id !== state.activeId);
    const next = bills[0] ?? newBill();
    set({ bills: bills.length ? bills : [next], activeId: next.id });
  },
  /** Puts lines on an empty bill, for example to redo one that was cancelled. */
  startWith(lines: CartLine[], note: string) {
    if (activeBill(state).lines.length > 0) cart.openAnother();
    cart.edit({ lines, note });
  },
};

export function activeBill(from: CartState): OpenBill {
  return from.bills.find((bill) => bill.id === from.activeId) ?? from.bills[0] ?? newBill();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `select` must return something that already exists in the state, not a new object. */
export function useCart<T>(select: (state: CartState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}
