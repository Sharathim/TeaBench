import { collection, doc } from 'firebase/firestore';
import type { FirestoreError, QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { emptySummary } from '../lib/report';
import type { Bill, Expense, Item, StockChange, Summary } from '../lib/types';

/** Everything a shop owns lives under shops/{owner's user id}. */
export const shopRef = (uid: string) => doc(db, 'shops', uid);

export type ShopCollection = 'items' | 'bills' | 'expenses' | 'days' | 'months';
export const shopCollection = (uid: string, name: ShopCollection) => collection(db, 'shops', uid, name);
export const stockLog = (uid: string, itemId: string) => collection(db, 'shops', uid, 'items', itemId, 'log');

type Snapshot = QueryDocumentSnapshot;

const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const date = (snapshot: Snapshot, field: string): Date => snapshot.get(field)?.toDate?.() ?? new Date(0);

export function toItem(snapshot: Snapshot): Item {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    name: text(data.name),
    category: text(data.category, 'Other'),
    unit: text(data.unit, 'piece'),
    price: number(data.price),
    cost: number(data.cost),
    trackStock: data.trackStock !== false,
    stock: number(data.stock),
    alertAt: number(data.alertAt),
    imageUrl: text(data.imageUrl),
  };
}

export const toBill = (snapshot: Snapshot): Bill =>
  ({ ...snapshot.data(), id: snapshot.id, at: date(snapshot, 'at') }) as Bill;

export const toExpense = (snapshot: Snapshot): Expense =>
  ({ ...snapshot.data(), id: snapshot.id, at: date(snapshot, 'at') }) as Expense;

export const toStockChange = (snapshot: Snapshot): StockChange =>
  ({ ...snapshot.data(), id: snapshot.id, at: date(snapshot, 'at') }) as StockChange;

export const toSummary = (snapshot: Snapshot): Summary => ({
  ...emptySummary(snapshot.id),
  ...snapshot.data(),
  id: snapshot.id,
});

/** Says what went wrong, and what to do about it, in the owner's words. */
export function explain(error: unknown): string {
  switch ((error as FirestoreError | undefined)?.code) {
    case 'permission-denied':
      return 'The database did not allow it.';
    case 'resource-exhausted':
      return 'Today’s free database limit is used up. It resets once a day.';
    case 'not-found':
      return 'The Firestore database was not found.';
    case 'unavailable':
      return 'The database cannot be reached right now.';
    default:
      return 'Please try again.';
  }
}
