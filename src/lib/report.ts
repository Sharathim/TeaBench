import {
  addDays,
  addMonths,
  dayKey,
  dayLabel,
  daysInMonth,
  hourKey,
  hourLabel,
  monthAndYear,
  monthOf,
  monthShort,
  shortDay,
  startOfWeek,
  weekdayAndDay,
  weekdayShort,
} from './dates';
import { round2, round3 } from './money';
import type { ItemStat, Slot, Summary, Totals } from './types';

export type Period = 'day' | 'week' | 'month' | 'year';

export interface Column extends Slot {
  key: string;
  /** Short text under the bar. */
  label: string;
  /** Full text for the tooltip and the table. */
  title: string;
  profit: number;
}

export type RankedItem = ItemStat & { id: string; profit: number };

export interface CategoryStat {
  name: string;
  sales: number;
  profit: number;
}

export interface Report {
  totals: Totals;
  columns: Column[];
  items: RankedItem[];
  categories: CategoryStat[];
  /** The matching part of the period before, so half a week is never judged against a full one. All zero when there is nothing fair to compare with. */
  previous: Slot;
  previousLabel: string;
}

const EMPTY_SLOT: Slot = { bills: 0, sales: 0, cost: 0, waste: 0, expenses: 0 };
const EMPTY_TOTALS: Totals = { ...EMPTY_SLOT, gross: 0, discount: 0 };

export const emptySummary = (id: string): Summary => ({ id, ...EMPTY_TOTALS, slots: {}, items: {} });

function addUp<T extends object>(start: T, parts: (Partial<T> | undefined)[]): T {
  const result = { ...start };
  for (const key of Object.keys(start) as (keyof T)[]) {
    const total = parts.reduce((sum, part) => sum + (Number(part?.[key]) || 0), 0);
    result[key] = round2(total) as T[keyof T];
  }
  return result;
}

/** Profit from selling: what customers paid minus what the items cost to make. */
export const profitOf = (slot: Pick<Slot, 'sales' | 'cost'>) => round2(slot.sales - slot.cost);

/** What is really left after wastage and shop expenses too. */
export const netProfitOf = (slot: Slot) => round2(slot.sales - slot.cost - slot.waste - slot.expenses);

/** The first day of the period that contains `day`. */
export function periodStart(period: Period, day: string): string {
  if (period === 'week') return startOfWeek(day);
  if (period === 'month') return `${monthOf(day)}-01`;
  if (period === 'year') return `${day.slice(0, 4)}-01-01`;
  return day;
}

export function shiftPeriod(period: Period, start: string, count: number): string {
  if (period === 'day') return addDays(start, count);
  if (period === 'week') return addDays(start, count * 7);
  return `${addMonths(start, period === 'month' ? count : count * 12)}-01`;
}

const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));
const yearMonths = (start: string) => Array.from({ length: 12 }, (_, i) => addMonths(start, i));

/** Which running totals a report needs: at most 14 days or 24 months. */
export function reportSource(period: Period, start: string): { kind: 'days' | 'months'; from: string; to: string } {
  const before = shiftPeriod(period, start, -1);
  switch (period) {
    case 'day':
      return { kind: 'days', from: before, to: start };
    case 'week':
      return { kind: 'days', from: before, to: addDays(start, 6) };
    case 'month':
      return { kind: 'months', from: monthOf(before), to: monthOf(start) };
    case 'year':
      return { kind: 'months', from: monthOf(before), to: addMonths(start, 11) };
  }
}

export function periodTitle(period: Period, start: string, today: string): string {
  if (period === 'day') return dayLabel(start, today);
  if (period === 'month') return monthAndYear(start);
  if (period === 'year') return start.slice(0, 4);
  const thisWeek = startOfWeek(today);
  if (start === thisWeek) return 'This week';
  if (start === addDays(thisWeek, -7)) return 'Last week';
  return weekRange(start);
}

export function weekRange(start: string): string {
  const end = addDays(start, 6);
  const from = monthOf(start) === monthOf(end) ? String(Number(start.slice(8))) : shortDay(start);
  return `${from} – ${shortDay(end)}`;
}

/** The period as it reads inside a sentence: "You sold ₹500 this week". */
export function periodPhrase(period: Period, start: string, today: string): string {
  const current = periodStart(period, today) === start;
  switch (period) {
    case 'day':
      if (current) return 'today';
      return start === addDays(today, -1) ? 'yesterday' : `on ${dayLabel(start, today)}`;
    case 'week':
      if (current) return 'this week';
      return start === addDays(startOfWeek(today), -7) ? 'last week' : `in the week of ${weekRange(start)}`;
    case 'month':
      return current ? 'this month' : `in ${monthAndYear(start)}`;
    case 'year':
      return current ? 'this year' : `in ${start.slice(0, 4)}`;
  }
}

function toColumn(key: string, label: string, title: string, slot: Partial<Slot> | undefined): Column {
  const values = addUp(EMPTY_SLOT, [slot]);
  return { key, label, title, ...values, profit: profitOf(values) };
}

function buildColumns(period: Period, start: string, docs: Map<string, Summary>): Column[] {
  switch (period) {
    case 'day': {
      const slots = docs.get(start)?.slots ?? {};
      const hours = Object.keys(slots).map(Number);
      const first = Math.min(7, ...hours);
      const last = Math.max(21, ...hours);
      return Array.from({ length: last - first + 1 }, (_, i) => {
        const hour = first + i;
        const key = String(hour).padStart(2, '0');
        return toColumn(key, hourLabel(hour), `${hourLabel(hour)} to ${hourLabel(hour + 1)}`, slots[key]);
      });
    }
    case 'week':
      return weekDays(start).map((day) => toColumn(day, weekdayShort(day), weekdayAndDay(day), docs.get(day)));
    case 'month': {
      const month = monthOf(start);
      const slots = docs.get(month)?.slots ?? {};
      return Array.from({ length: daysInMonth(month) }, (_, i) => {
        const key = String(i + 1).padStart(2, '0');
        const day = `${month}-${key}`;
        return toColumn(day, String(i + 1), weekdayAndDay(day), slots[key]);
      });
    }
    case 'year':
      return yearMonths(start).map((month) =>
        toColumn(month, monthShort(month), monthAndYear(month), docs.get(month)),
      );
  }
}

const slotsUpTo = (summary: Summary | undefined, last: string) =>
  Object.entries(summary?.slots ?? {})
    .filter(([key]) => key <= last)
    .map(([, slot]) => slot);

type Part = Partial<Slot> | undefined;

/** The hours, days or months to compare with, each on its own, and how to name them in a sentence. */
function comparable(period: Period, start: string, docs: Map<string, Summary>, now: Date): [Part[], string] {
  const today = dayKey(now);
  const current = periodStart(period, today) === start;
  const before = shiftPeriod(period, start, -1);

  switch (period) {
    case 'day':
      return current
        ? [slotsUpTo(docs.get(before), hourKey(now)), 'yesterday by this time']
        : [slotsUpTo(docs.get(before), '23'), 'the day before'];
    case 'week': {
      const days = weekDays(before).filter((day) => !current || day <= addDays(today, -7));
      return [days.map((day) => docs.get(day)), current ? 'the same days last week' : 'the week before'];
    }
    case 'month': {
      const month = docs.get(monthOf(before));
      return current
        ? [slotsUpTo(month, today.slice(8)), 'the same days last month']
        : [slotsUpTo(month, '31'), 'the month before'];
    }
    case 'year': {
      const months = yearMonths(before);
      if (!current) return [months.map((month) => docs.get(month)), 'the year before'];
      const sameMonth = addMonths(today, -12);
      const full = months.filter((month) => month < sameMonth).map((month) => docs.get(month));
      return [[...full, addUp(EMPTY_SLOT, slotsUpTo(docs.get(sameMonth), today.slice(8)))], 'the same time last year'];
    }
  }
}

const countSold = (parts: Part[]) => parts.filter((part) => (part?.sales ?? 0) > 0).length;

function currentDocs(period: Period, start: string, docs: Map<string, Summary>): Summary[] {
  const ids =
    period === 'day' ? [start]
    : period === 'week' ? weekDays(start)
    : period === 'month' ? [monthOf(start)]
    : yearMonths(start);
  return ids.flatMap((id) => docs.get(id) ?? []);
}

export function rankItems(summaries: Summary[]): RankedItem[] {
  const merged = new Map<string, RankedItem>();
  for (const summary of summaries) {
    for (const [id, stat] of Object.entries(summary.items)) {
      const known = merged.get(id) ?? { id, name: stat.name, category: stat.category, qty: 0, sales: 0, cost: 0, profit: 0 };
      merged.set(id, {
        ...known,
        name: stat.name || known.name,
        category: stat.category || known.category,
        qty: round3(known.qty + (stat.qty || 0)),
        sales: round2(known.sales + (stat.sales || 0)),
        cost: round2(known.cost + (stat.cost || 0)),
      });
    }
  }
  // Items whose every bill was cancelled are left at zero, so drop them.
  return [...merged.values()].filter((item) => item.qty > 0).map((item) => ({ ...item, profit: profitOf(item) }));
}

function rankCategories(items: RankedItem[]): CategoryStat[] {
  const totals = new Map<string, CategoryStat>();
  for (const item of items) {
    const known = totals.get(item.category) ?? { name: item.category, sales: 0, profit: 0 };
    totals.set(item.category, {
      ...known,
      sales: round2(known.sales + item.sales),
      profit: round2(known.profit + item.profit),
    });
  }
  return [...totals.values()].sort((a, b) => b.sales - a.sales);
}

export function buildReport(period: Period, start: string, docs: Map<string, Summary>, now: Date): Report {
  const summaries = currentDocs(period, start, docs);
  const items = rankItems(summaries);
  const columns = buildColumns(period, start, docs);
  const [parts, previousLabel] = comparable(period, start, docs, now);
  // A shop that opened last November would look 600% better than "last year". When the time
  // before was mostly without sales, there is nothing fair to compare with.
  const fair = period === 'day' || countSold(parts) * 2 >= countSold(columns);
  return {
    totals: addUp(EMPTY_TOTALS, summaries),
    columns,
    items,
    categories: rankCategories(items),
    previous: fair ? addUp(EMPTY_SLOT, parts) : EMPTY_SLOT,
    previousLabel,
  };
}

/** "Busiest hour: 5 pm to 6 pm". Null when there is nothing to compare yet. */
export function bestColumn(period: Period, columns: Column[]): { label: string; column: Column } | null {
  const active = columns.filter((column) => column.sales > 0);
  if (active.length < 2) return null;
  const column = active.reduce((best, next) => (next.sales > best.sales ? next : best));
  return { label: period === 'day' ? 'Busiest hour' : period === 'year' ? 'Best month' : 'Best day', column };
}

/** The usual sales of a day: the average of recent days that had any sales. */
export function usualSales(days: (Summary | undefined)[]): number {
  const active = days.flatMap((day) => (day && day.sales > 0 ? [day.sales] : []));
  return active.length ? round2(active.reduce((a, b) => a + b, 0) / active.length) : 0;
}
