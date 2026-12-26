import { describe, expect, it } from 'vitest';
import { addDays, addMonths, dayLabel, daysInMonth, startOfWeek } from './dates';
import { bestColumn, buildReport, emptySummary, netProfitOf, periodPhrase, periodStart, periodTitle, reportSource, shiftPeriod, usualSales } from './report';
import type { Slot, Summary } from './types';

const slot = (sales: number, cost = sales / 2, bills = 1): Slot => ({ bills, sales, cost, waste: 0, expenses: 0 });
const summary = (id: string, over: Partial<Summary>): Summary => ({ ...emptySummary(id), ...over });
const docs = (...list: Summary[]) => new Map(list.map((doc) => [doc.id, doc]));

describe('dates', () => {
  it('crosses months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02');
    expect(daysInMonth('2028-02')).toBe(29);
  });
  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-26')).toBe('2026-12-21');
    expect(startOfWeek('2026-12-21')).toBe('2026-12-21');
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21');
  });
  it('names nearby days', () => {
    expect(dayLabel('2026-12-26', '2026-12-26')).toBe('Today');
    expect(dayLabel('2026-12-25', '2026-12-26')).toBe('Yesterday');
  });
});

describe('periods', () => {
  it('moves between periods', () => {
    expect(shiftPeriod('week', '2026-12-28', -1)).toBe('2026-12-21');
    expect(shiftPeriod('month', '2026-01-01', -1)).toBe('2025-12-01');
    expect(shiftPeriod('year', '2026-01-01', 1)).toBe('2027-01-01');
    expect(periodStart('month', '2026-12-26')).toBe('2026-12-01');
  });
  it('asks only for the totals it needs', () => {
    expect(reportSource('day', '2026-12-26')).toEqual({ kind: 'days', from: '2026-12-25', to: '2026-12-26' });
    expect(reportSource('week', '2026-12-21')).toEqual({ kind: 'days', from: '2026-12-14', to: '2026-12-27' });
    expect(reportSource('month', '2026-01-01')).toEqual({ kind: 'months', from: '2025-12', to: '2026-01' });
    expect(reportSource('year', '2026-01-01')).toEqual({ kind: 'months', from: '2025-01', to: '2026-12' });
  });
  it('reads naturally', () => {
    expect(periodTitle('week', '2026-12-21', '2026-12-26')).toBe('This week');
    expect(periodPhrase('week', '2026-11-30', '2026-12-26')).toBe('in the week of 30 Nov – 6 Dec');
    expect(periodPhrase('month', '2026-12-01', '2026-12-26')).toBe('this month');
  });
});

describe('buildReport', () => {
  const now = new Date(2026, 11, 23, 14, 30); // Wednesday, 2:30 pm

  it('compares half a week with the same half of last week', () => {
    const report = buildReport('week', '2026-12-21', docs(
      summary('2026-12-14', slot(100)), summary('2026-12-16', slot(50)), summary('2026-12-18', slot(999)),
      summary('2026-12-21', slot(120)), summary('2026-12-23', slot(60)),
    ), now);
    expect(report.totals.sales).toBe(180);
    expect(report.previous.sales).toBe(150);
    expect(report.previousLabel).toBe('the same days last week');
    expect(report.columns).toHaveLength(7);
    expect(report.columns[0]).toMatchObject({ label: 'Mon', sales: 120, profit: 60 });
  });

  it('compares today with yesterday up to the same hour', () => {
    const report = buildReport('day', '2026-12-23', docs(
      summary('2026-12-22', { ...slot(500), slots: { '09': slot(80), '14': slot(20), '19': slot(400) } }),
      summary('2026-12-23', { ...slot(70), slots: { '05': slot(30), '10': slot(40) } }),
    ), now);
    expect(report.previous.sales).toBe(100);
    expect(report.columns[0]).toMatchObject({ key: '05', label: '5 am' });
    expect(report.columns.at(-1)?.key).toBe('21');
  });

  it('uses the whole period before once a period is over', () => {
    const report = buildReport('month', '2026-11-01', docs(
      summary('2026-10', { ...slot(900), slots: { '04': slot(500), '31': slot(400) } }),
      summary('2026-11', { ...slot(1000), slots: { '30': slot(1000) } }),
    ), now);
    expect(report.previous.sales).toBe(900);
    expect(report.previousLabel).toBe('the month before');
    expect(report.columns).toHaveLength(30);
    expect(report.columns.at(-1)).toMatchObject({ key: '2026-11-30', sales: 1000 });
  });

  it('compares a running year up to the same date last year', () => {
    const report = buildReport('year', '2026-01-01', docs(
      summary('2025-11', slot(10)), summary('2025-12', { ...slot(500), slots: { '05': slot(20), '30': slot(480) } }),
      summary('2026-12', slot(70)),
    ), now);
    expect(report.previous.sales).toBe(30);
    expect(report.columns).toHaveLength(12);
    expect(report.columns[11]).toMatchObject({ label: 'Dec', sales: 70 });
  });

  it('does not compare with a time when the shop was mostly not open yet', () => {
    const months = (year: number, from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => summary(`${year}-${String(from + i).padStart(2, '0')}`, slot(100)));
    const opened = (month: number) => buildReport('year', '2025-01-01', docs(...months(2024, month, 12), ...months(2025, 1, 12)), now);
    expect(opened(11).previous.sales).toBe(0);
    expect(opened(7).previous.sales).toBe(600);
  });

  it('merges items across days and drops fully cancelled ones', () => {
    const chai = { name: 'Chai', category: 'Tea' };
    const report = buildReport('week', '2026-12-21', docs(
      summary('2026-12-21', { items: { a: { ...chai, qty: 2, sales: 30, cost: 12 }, b: { name: 'Bun', category: 'Snacks', qty: 0, sales: 0, cost: 0 } } }),
      summary('2026-12-22', { items: { a: { ...chai, qty: 1, sales: 15, cost: 6 } } }),
    ), now);
    expect(report.items).toEqual([{ id: 'a', ...chai, qty: 3, sales: 45, cost: 18, profit: 27 }]);
    expect(report.categories).toEqual([{ name: 'Tea', sales: 45, profit: 27 }]);
  });

  it('takes wastage and expenses off the net profit', () => {
    expect(netProfitOf({ bills: 1, sales: 1000, cost: 400, waste: 50, expenses: 250 })).toBe(300);
  });

  it('finds the best day only when there is something to compare', () => {
    const { columns } = buildReport('week', '2026-12-21', docs(summary('2026-12-21', slot(10)), summary('2026-12-22', slot(40))), now);
    expect(bestColumn('week', columns)).toMatchObject({ label: 'Best day', column: { key: '2026-12-22' } });
    expect(bestColumn('week', columns.slice(0, 1))).toBeNull();
  });

  it('averages only the days the shop was open', () => {
    expect(usualSales([summary('x', slot(100)), undefined, summary('y', slot(0)), summary('z', slot(200))])).toBe(150);
    expect(usualSales([])).toBe(0);
  });
});
