import { clearIndexedDbPersistence, doc, getDocFromCache, terminate, writeBatch } from 'firebase/firestore';
import type { WriteBatch } from 'firebase/firestore';
import { billTotals, lineCost, lineTotal } from '../lib/bill';
import { addDays, addMonths, dayKey, daysInMonth, hourKey, monthOf, toDate } from '../lib/dates';
import { db } from '../lib/firebase';
import { round2 } from '../lib/money';
import { emptySummary } from '../lib/report';
import { DEFAULT_SHOP } from '../lib/types';
import type { Bill, BillLine, ItemDraft, Slot, Summary } from '../lib/types';
import { shopCollection, shopRef } from './refs';
import type { ShopCollection } from './refs';

/**
 * Sample data for trying the app before Firebase is connected. It goes through
 * the same database code as the real app, only with the network switched off.
 */
const UID = 'demo';
const FLAG = 'tb.demo';
const READY = 'ready';

type Sample = [name: string, category: string, unit: string, cost: number, price: number, stock: number | null, alertAt: number, popularity: number];

const SAMPLES: Sample[] = [
  ['Masala chai', 'Tea', 'cup', 6, 15, null, 0, 62],
  ['Ginger chai', 'Tea', 'cup', 6, 15, null, 0, 34],
  ['Kulhad chai', 'Tea', 'cup', 10, 25, 46, 20, 18],
  ['Lemon tea', 'Tea', 'cup', 4, 12, null, 0, 11],
  ['Green tea', 'Tea', 'cup', 5, 20, null, 0, 7],
  ['Filter coffee', 'Coffee', 'cup', 8, 20, null, 0, 21],
  ['Cold coffee', 'Coffee', 'glass', 22, 50, null, 0, 6],
  ['Samosa', 'Snacks', 'piece', 7, 15, 0, 15, 38],
  ['Vada pav', 'Snacks', 'piece', 12, 25, 28, 10, 22],
  ['Onion pakoda', 'Snacks', 'plate', 14, 30, 16, 6, 12],
  ['Veg puff', 'Snacks', 'piece', 10, 20, 7, 8, 14],
  ['Bun maska', 'Buns', 'piece', 10, 25, 24, 8, 13],
  ['Cream bun', 'Buns', 'piece', 12, 20, 19, 8, 8],
  ['Glucose biscuits', 'Biscuits', 'packet', 8, 10, 6, 12, 16],
  ['Butter cookies', 'Biscuits', 'packet', 17, 25, 41, 12, 9],
  ['Osmania biscuit', 'Biscuits', 'piece', 3, 5, 120, 30, 26],
  ['Rusk', 'Biscuits', 'packet', 25, 35, 22, 8, 4],
  ['Water bottle 1 L', 'Cold drinks', 'bottle', 12, 20, 64, 24, 17],
  ['Buttermilk', 'Cold drinks', 'glass', 8, 15, 30, 10, 9],
  ['Mango drink', 'Cold drinks', 'bottle', 15, 25, 9, 12, 8],
  ['Lemon soda', 'Cold drinks', 'bottle', 10, 25, 33, 12, 7],
  ['Assam tea powder 250 g', 'Tea powder', 'packet', 95, 140, 3, 5, 2],
  ['Masala tea powder 100 g', 'Tea powder', 'packet', 48, 75, 14, 5, 2],
  ['Green tea bags', 'Tea powder', 'box', 110, 160, 8, 3, 1],
  ['Loose Nilgiri tea', 'Tea powder', 'kg', 320, 480, 6.5, 2, 0.5],
];

/** How busy each hour is, from 6 am to 9 pm. */
const HOURS = [3, 7, 10, 9, 7, 6, 4, 4, 4, 6, 10, 12, 9, 6, 4, 2];
const WEEKDAYS = [1.2, 0.95, 0.9, 0.95, 1, 1.05, 1.2];
const HISTORY_MONTHS = 14;
const HISTORY_DAYS = 45;
/** Large batches are slow to store: see BATCH_SIZE in actions.ts. */
const SMALL_BATCH = 8;

/** Each day has its own fixed sequence, so the sample shop looks the same for everyone. */
let state = 0;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const itemId = (index: number) => `sample-${String(index + 1).padStart(2, '0')}`;

function picker(weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  return () => {
    let point = random() * total;
    return weights.findIndex((weight) => (point -= weight) < 0);
  };
}
const pickItem = picker(SAMPLES.map((sample) => sample[7]));
const pickHour = picker(HOURS);

type SampleBill = Omit<Bill, 'id' | 'no'>;

function makeLine(index: number): BillLine {
  const [name, category, unit, cost, price, stock] = SAMPLES[index]!;
  const several = category === 'Tea' || category === 'Snacks' || unit === 'piece';
  const qty = unit === 'kg' ? 0.25 : several ? 1 + Math.floor(random() * random() * 5) : 1;
  return { itemId: itemId(index), name, category, unit, qty, price, cost, tracked: stock !== null };
}

function makeBill(at: Date): SampleBill {
  const picked = new Set(Array.from({ length: 1 + Math.floor(random() * 2.6) }, pickItem));
  const lines = [...picked].map(makeLine);
  const totals = billTotals(lines, { kind: 'amount', value: random() < 0.03 ? 5 : 0 });
  const received = random() < 0.5 ? null : Math.ceil(totals.total / 50) * 50;
  return { at, day: dayKey(at), hour: hourKey(at), lines, ...totals, received, note: '', status: 'paid' };
}

function makeDay(day: string, now: Date): SampleBill[] {
  state = Number(day.replaceAll('-', ''));
  const date = toDate(day);
  const monthsAgo = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth();
  const growth = 1 - monthsAgo * 0.018;
  const count = Math.round(124 * growth * (WEEKDAYS[date.getDay()] ?? 1) * (0.86 + random() * 0.28));
  return Array.from({ length: count }, () => {
    const at = new Date(date);
    at.setHours(6 + pickHour(), Math.floor(random() * 60), Math.floor(random() * 60));
    return makeBill(at);
  })
    .filter((bill) => bill.at <= now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

const emptySlot = (): Slot => ({ bills: 0, sales: 0, cost: 0, waste: 0, expenses: 0 });

function addSale(summary: Summary, slotKey: string, bill: SampleBill) {
  const slot = (summary.slots[slotKey] ??= emptySlot());
  for (const target of [summary, slot]) {
    target.bills += 1;
    target.sales = round2(target.sales + bill.total);
    target.cost = round2(target.cost + bill.cost);
  }
  summary.gross = round2(summary.gross + bill.subtotal);
  summary.discount = round2(summary.discount + bill.discount);
  for (const line of bill.lines) {
    const stat = (summary.items[line.itemId] ??= { name: line.name, category: line.category, qty: 0, sales: 0, cost: 0 });
    stat.qty = round2(stat.qty + line.qty);
    stat.sales = round2(stat.sales + lineTotal(line));
    stat.cost = round2(stat.cost + lineCost(line));
  }
}

const EXPENSES: [dayOfMonth: string, category: string, note: string, amount: number][] = [
  ['01', 'Rent', '', 14000],
  ['05', 'Salary', 'Helper', 11000],
  ['10', 'Electricity', '', 1850],
  ['18', 'Repairs', 'Stove service', 650],
];

type Write = (batch: WriteBatch) => void;
const put =
  (collection: ShopCollection, id: string, data: object): Write =>
  (batch) =>
    batch.set(doc(shopCollection(UID, collection), id), data);

/** One month of trading. The newest days come first in each list. */
function makeMonth(month: string, now: Date) {
  const today = dayKey(now);
  const summary = emptySummary(month);
  const days: Write[] = [];
  const bills: SampleBill[] = [];
  const expenses: Write[] = [];

  for (let date = 1; date <= daysInMonth(month); date++) {
    const slotKey = String(date).padStart(2, '0');
    const day = `${month}-${slotKey}`;
    if (day > today) break;
    const daySummary = emptySummary(day);
    const sold = makeDay(day, now);
    for (const bill of sold) {
      addSale(daySummary, bill.hour, bill);
      addSale(summary, slotKey, bill);
    }
    if (day >= addDays(today, -1)) bills.unshift(...sold.toReversed());

    const spent = EXPENSES.filter(([dayOfMonth]) => dayOfMonth === slotKey);
    for (const [, category, note, amount] of spent) {
      expenses.unshift(put('expenses', `${day}-${category}`, { day, category, note, amount, at: toDate(day) }));
    }
    const waste = day === today ? 0 : Math.round(random() * 60);
    const paid = spent.reduce((sum, entry) => sum + entry[3], 0);
    for (const target of [daySummary, summary, (summary.slots[slotKey] ??= emptySlot())]) {
      target.waste += waste;
      target.expenses += paid;
    }
    if (day >= addDays(today, -HISTORY_DAYS)) days.unshift(putSummary('days', daySummary));
  }
  return { total: putSummary('months', summary), days, bills, expenses };
}

function putSummary(collection: 'days' | 'months', { id, ...data }: Summary) {
  return put(collection, id, data);
}

function send(writes: Write[]) {
  for (let start = 0; start < writes.length; start += SMALL_BATCH) {
    const batch = writeBatch(db);
    for (const write of writes.slice(start, start + SMALL_BATCH)) write(batch);
    void batch.commit();
  }
}

/** Changes are stored one after another, so this answers once everything sent before it is in place. */
const stored = () => getDocFromCache(shopRef(UID)).catch(() => undefined);
const pause = () => new Promise((resolve) => setTimeout(resolve, 40));

/**
 * Writes what the first screens need straight away, and older history in small
 * steps while the shop is already on screen. `done` counts the steps finished on
 * an earlier visit, so a reload half way carries on instead of starting over.
 */
async function fillShop(done: number) {
  const now = new Date();
  const month = monthOf(dayKey(now));
  const current = makeMonth(month, now);
  const last = makeMonth(addMonths(month, -1), now);
  const days = [...current.days, ...last.days];
  const sold = [...current.bills, ...last.bills];
  const bills = sold.map((bill, index) => put('bills', `sample-${bill.day}-${index}`, { ...bill, no: 4000 + sold.length - index }));

  const first: Write[] = [
    (batch) => batch.set(shopRef(UID), { ...DEFAULT_SHOP, address: '12 Station Road, near the bus stand', phone: '98765 43210', lastBillNo: 4000 + sold.length }),
    ...SAMPLES.map(([name, category, unit, cost, price, stock, alertAt], index) => {
      const item: ItemDraft = { name, category, unit, cost, price, trackStock: stock !== null, stock: stock ?? 0, alertAt, imageUrl: '' };
      return put('items', itemId(index), { ...item, archived: false, createdAt: now, updatedAt: now });
    }),
    current.total,
    last.total,
    ...days.slice(0, 8),
    ...bills.slice(0, 5),
  ];
  const rest = [...current.expenses, ...last.expenses, ...days.slice(8), ...bills.slice(5)];
  const steps = [() => first];
  for (let start = 0; start < rest.length; start += SMALL_BATCH) steps.push(() => rest.slice(start, start + SMALL_BATCH));
  for (let ago = 2; ago < HISTORY_MONTHS; ago++) {
    steps.push(() => {
      const { total, expenses } = makeMonth(addMonths(month, -ago), now);
      return [total, ...expenses];
    });
  }

  for (const [index, step] of steps.entries()) {
    if (index < done) continue;
    send(step());
    // One small step at a time: a bill saved meanwhile never has to queue behind the sample data.
    await stored();
    localStorage.setItem(FLAG, String(index + 1));
    await pause();
  }
  localStorage.setItem(FLAG, READY);
}

let filling: Promise<void> | undefined;

/** Fills the sample shop on the first visit. Later visits keep whatever was changed. */
export function prepareDemo() {
  const progress = localStorage.getItem(FLAG);
  if (progress !== READY) filling ??= fillShop(Number(progress));
}

export async function resetDemo() {
  await terminate(db);
  await clearIndexedDbPersistence(db);
  localStorage.removeItem(FLAG);
  localStorage.removeItem(`tb.cart.${UID}`);
  location.assign('/');
}
