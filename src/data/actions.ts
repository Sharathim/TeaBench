import { doc, increment, setDoc, writeBatch } from 'firebase/firestore';
import type { WriteBatch } from 'firebase/firestore';
import { billTotals, lineCost, lineTotal } from '../lib/bill';
import type { Discount } from '../lib/bill';
import { dayKey, hourKey, monthOf } from '../lib/dates';
import { db } from '../lib/firebase';
import { round2, round3 } from '../lib/money';
import type { Bill, BillLine, Expense, Item, ItemDraft, Shop, StockChangeKind, Totals } from '../lib/types';
import { explain, shopCollection, shopRef, stockLog } from './refs';
import { showToast } from './toasts';

/**
 * Every change is a batch that shows on screen at once and is sent in the
 * background, so billing never waits for the network and works offline.
 * That is why nothing here is awaited: offline, the promise only settles
 * once the connection is back. If the server refuses, Firestore undoes the
 * change on screen and the owner is told.
 */
function commit(batch: WriteBatch, failure: string) {
  batch.commit().catch((error: unknown) => {
    console.error(failure, error);
    showToast(`${failure} ${explain(error)}`, { tone: 'error' });
  });
}

/** Adds to the running totals of the day and the month in the same batch as the change itself. */
function addToTotals(batch: WriteBatch, uid: string, day: string, change: Partial<Totals>, sale?: { hour: string; lines: BillLine[]; sign: 1 | -1 }) {
  const plus = (values: Partial<Totals>) =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, increment(round2(value))]));

  const { gross: _gross, discount: _discount, ...slot } = change;
  const month = monthOf(day);
  const items =
    sale &&
    Object.fromEntries(
      sale.lines.map((line) => [
        line.itemId,
        {
          name: line.name,
          category: line.category,
          qty: increment(sale.sign * line.qty),
          sales: increment(sale.sign * lineTotal(line)),
          cost: increment(sale.sign * lineCost(line)),
        },
      ]),
    );

  // An empty map would wipe the saved one, so `items` and `slots` are only sent when they hold something.
  batch.set(
    doc(shopCollection(uid, 'days'), day),
    { ...plus(change), ...(sale && { slots: { [sale.hour]: plus(slot) }, items }) },
    { merge: true },
  );
  batch.set(
    doc(shopCollection(uid, 'months'), month),
    { ...plus(change), slots: { [day.slice(8)]: plus(slot) }, ...(items && { items }) },
    { merge: true },
  );
}

export interface BillDraft {
  lines: BillLine[];
  discount: Discount;
  received: number | null;
  note: string;
}

export function saveBill(uid: string, lastBillNo: number, draft: BillDraft): Bill {
  const ref = doc(shopCollection(uid, 'bills'));
  const at = new Date();
  const bill: Bill = {
    id: ref.id,
    no: lastBillNo + 1,
    at,
    day: dayKey(at),
    hour: hourKey(at),
    lines: draft.lines,
    ...billTotals(draft.lines, draft.discount),
    received: draft.received,
    note: draft.note.trim(),
    status: 'paid',
  };

  const { id: _id, ...data } = bill;
  const batch = writeBatch(db);
  batch.set(ref, data);
  moveStock(batch, uid, bill.lines, -1);
  addToTotals(batch, uid, bill.day, totalsOf(bill, 1), { hour: bill.hour, lines: bill.lines, sign: 1 });
  batch.set(shopRef(uid), { lastBillNo: increment(1) }, { merge: true });
  commit(batch, `Bill #${bill.no} was not saved.`);
  return bill;
}

/** Puts the items back in stock and takes the sale off the reports. The bill stays in the list, marked cancelled. */
export function cancelBill(uid: string, bill: Bill) {
  const batch = writeBatch(db);
  batch.update(doc(shopCollection(uid, 'bills'), bill.id), { status: 'cancelled', cancelledAt: new Date() });
  moveStock(batch, uid, bill.lines, 1);
  addToTotals(batch, uid, bill.day, totalsOf(bill, -1), { hour: bill.hour, lines: bill.lines, sign: -1 });
  commit(batch, `Bill #${bill.no} was not cancelled.`);
}

const totalsOf = (bill: Bill, sign: 1 | -1): Partial<Totals> => ({
  bills: sign,
  gross: sign * bill.subtotal,
  discount: sign * bill.discount,
  sales: sign * bill.total,
  cost: sign * bill.cost,
});

function moveStock(batch: WriteBatch, uid: string, lines: BillLine[], sign: 1 | -1) {
  for (const line of lines) {
    if (line.tracked) batch.update(doc(shopCollection(uid, 'items'), line.itemId), { stock: increment(sign * line.qty) });
  }
}

function logStock(batch: WriteBatch, uid: string, itemId: string, kind: StockChangeKind, qty: number, note = '') {
  batch.set(doc(stockLog(uid, itemId)), { kind, qty, note, at: new Date() });
}

export function saveItem(uid: string, draft: ItemDraft, existing?: Item) {
  const batch = writeBatch(db);
  putItem(batch, uid, draft, existing);
  commit(batch, `${draft.name} was not saved.`);
}

function putItem(batch: WriteBatch, uid: string, draft: ItemDraft, existing: Item | undefined, kind: StockChangeKind = 'count') {
  const items = shopCollection(uid, 'items');
  const now = new Date();
  if (!existing) {
    batch.set(doc(items), { ...draft, archived: false, createdAt: now, updatedAt: now });
    return;
  }
  // Stock is changed by the difference, so a bill saved on another device at the same moment still counts.
  const { stock, ...details } = draft;
  const change = round3(stock - existing.stock);
  batch.update(doc(items, existing.id), { ...details, updatedAt: now, ...(change !== 0 && { stock: increment(change) }) });
  if (change !== 0) logStock(batch, uid, existing.id, kind, change);
}

/**
 * The offline store writes the whole batch again for every record in it, so one
 * batch of 200 takes many times longer than eight of 25.
 */
const BATCH_SIZE = 25;

export function importItems(uid: string, rows: { draft: ItemDraft; existing: Item | undefined }[], kind: StockChangeKind) {
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const { draft, existing } of rows.slice(start, start + BATCH_SIZE)) putItem(batch, uid, draft, existing, kind);
    commit(batch, 'Some items were not saved.');
  }
}

/** Deleted items are only hidden, because old bills and reports still refer to them. */
export function setItemHidden(uid: string, item: Item, archived: boolean) {
  const batch = writeBatch(db);
  batch.update(doc(shopCollection(uid, 'items'), item.id), { archived, updatedAt: new Date() });
  commit(batch, `${item.name} was not ${archived ? 'deleted' : 'restored'}.`);
}

/** `change` is how much the stock goes up or down. Wasted stock is also counted as a loss in the reports. */
export function changeStock(uid: string, item: Item, kind: StockChangeKind, change: number, note: string) {
  const batch = writeBatch(db);
  batch.update(doc(shopCollection(uid, 'items'), item.id), { stock: increment(change), updatedAt: new Date() });
  logStock(batch, uid, item.id, kind, change, note.trim());
  if (kind === 'waste') addToTotals(batch, uid, dayKey(new Date()), { waste: round2(-change * item.cost) });
  commit(batch, `The stock of ${item.name} was not changed.`);
}

export function addExpense(uid: string, expense: Pick<Expense, 'amount' | 'category' | 'note' | 'day'>) {
  const batch = writeBatch(db);
  batch.set(doc(shopCollection(uid, 'expenses')), { ...expense, at: new Date() });
  addToTotals(batch, uid, expense.day, { expenses: expense.amount });
  commit(batch, 'The expense was not saved.');
}

export function deleteExpense(uid: string, expense: Expense) {
  const batch = writeBatch(db);
  batch.delete(doc(shopCollection(uid, 'expenses'), expense.id));
  addToTotals(batch, uid, expense.day, { expenses: -expense.amount });
  commit(batch, 'The expense was not deleted.');
}

export function saveShop(uid: string, changes: Partial<Shop>) {
  setDoc(shopRef(uid), changes, { merge: true }).catch((error: unknown) => {
    console.error(error);
    showToast(`The shop details were not saved. ${explain(error)}`, { tone: 'error' });
  });
}
