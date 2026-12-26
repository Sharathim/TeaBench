import { Download, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSummaries } from '../data/queries';
import { useMoney } from '../data/shop';
import { showToast } from '../data/toasts';
import { formatNumber, round2 } from '../lib/money';
import {
  bestColumn,
  buildReport,
  netProfitOf,
  periodPhrase,
  periodStart,
  periodTitle,
  profitOf,
  reportSource,
  shiftPeriod,
  weekRange,
} from '../lib/report';
import type { Column, Period, RankedItem, Report } from '../lib/report';
import { downloadTables } from '../lib/sheet';
import { ColumnChart, RankBars } from '../ui/charts';
import { PeriodStepper, Segmented } from '../ui/fields';
import { useToday } from '../ui/hooks';
import { Bones, EmptyState, PageHeader } from '../ui/layout';
import './reports.css';

const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

const COLUMN_NAME: Record<Period, string> = { day: 'Hour', week: 'Day', month: 'Day', year: 'Month' };

/** Keeps the text under the bars from running together. */
const LABELS: Record<Period, (index: number) => boolean> = {
  day: (index) => index % 3 === 0,
  week: () => true,
  month: (index) => index === 0 || (index + 1) % 5 === 0,
  year: () => true,
};

export default function Reports() {
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find(({ value }) => value === params.get('view'))?.value ?? 'day';
  const asked = params.get('date') ?? '';
  const start = periodStart(period, /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today);
  const source = reportSource(period, start);
  const { data, at, loading } = useSummaries(source.kind, source.from, source.to);

  // While the next period loads, the last finished report stays on screen.
  const [shown, setShown] = useState<{ report: Report; period: Period; start: string } | null>(null);
  const fresh = useMemo(
    () => (data && at && !loading ? { report: buildReport(period, start, data, at), period, start } : null),
    [data, at, loading, period, start],
  );
  if (fresh && fresh !== shown) setShown(fresh);
  const view = fresh ?? shown;

  const go = (next: Period, date: string) => setParams({ view: next, date }, { replace: true });
  const next = shiftPeriod(period, start, 1);

  return (
    <>
      <PageHeader title="Reports" />
      <div className="toolbar report-filters">
        <Segmented
          label="Report for"
          value={period}
          options={PERIODS}
          // Going from a past week to its month keeps the same time; from the current one it stays current.
          onChange={(value) => go(value, periodStart(period, today) === start ? today : start)}
        />
        <PeriodStepper
          title={periodTitle(period, start, today)}
          detail={period === 'week' && periodTitle(period, start, today).endsWith('week') ? weekRange(start) : undefined}
          onPrevious={() => go(period, shiftPeriod(period, start, -1))}
          onNext={next <= today ? () => go(period, next) : undefined}
        />
      </div>
      {view ? (
        <div className={fresh ? undefined : 'is-loading'}>
          <ReportView {...view} today={today} />
        </div>
      ) : (
        <Bones rows={3} height={150} />
      )}
    </>
  );
}

function ReportView({ report, period, start, today }: { report: Report; period: Period; start: string; today: string }) {
  const money = useMoney();
  const { totals, previous, previousLabel, columns } = report;
  const phrase = periodPhrase(period, start, today);
  const best = bestColumn(period, columns);
  const change = round2(totals.sales - previous.sales);
  const hasActivity = totals.bills > 0 || totals.expenses !== 0 || totals.waste !== 0;

  if (!hasActivity) {
    return (
      <section className="card">
        <EmptyState title={`No sales ${phrase}`}>Save a bill and the numbers show up here straight away.</EmptyState>
      </section>
    );
  }

  const average = (slot: { sales: number; bills: number }) => (slot.bills > 0 ? slot.sales / slot.bills : 0);

  return (
    <div className="report">
      <p className="report-headline">
        You sold <strong>{money(totals.sales)}</strong> {phrase}
        {previous.sales > 0 && change !== 0 && (
          <>
            , {money(Math.abs(change))} {change > 0 ? 'more' : 'less'} than {previousLabel}
          </>
        )}
        .{best && ` ${best.label}: ${best.column.title}.`}
      </p>

      <dl className="tiles-row">
        <Stat label="Sales" value={money(totals.sales)} now={totals.sales} before={previous.sales} />
        <Stat label="Profit" value={money(profitOf(totals))} now={profitOf(totals)} before={profitOf(previous)} />
        <Stat label="Bills" value={formatNumber(totals.bills)} now={totals.bills} before={previous.bills} />
        <Stat label="Average bill" value={money(average(totals))} now={average(totals)} before={average(previous)} />
      </dl>

      <section className="card">
        <div className="card-head">
          <h2>Sales by {COLUMN_NAME[period].toLowerCase()}</h2>
        </div>
        <ColumnChart columns={columns} label={`Sales ${phrase}`} height={240} showLabel={LABELS[period]} />
      </section>

      <div className="report-pair">
        <BestSellers items={report.items} />
        <div className="report-stack">
          <section className="card">
            <div className="card-head">
              <h2>What you keep</h2>
            </div>
            <Statement totals={totals} />
          </section>
          {report.categories.length > 1 && (
            <section className="card">
              <div className="card-head">
                <h2>Sales by category</h2>
              </div>
              <RankBars rows={report.categories.slice(0, 8).map((category) => ({ key: category.name, name: category.name, value: category.sales, text: money(category.sales) }))} />
            </section>
          )}
        </div>
      </div>

      <Breakdown columns={columns} period={period} items={report.items} fileName={`report-${period}-${start}.xlsx`} />
    </div>
  );
}

function Stat({ label, value, now, before }: { label: string; value: string; now: number; before: number }) {
  const percent = before > 0 ? Math.round(((now - before) / before) * 100) : null;
  const Icon = percent !== null && percent < 0 ? TrendingDown : TrendingUp;
  return (
    <div className="card stat">
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {percent === 0 && <span className="delta muted">No change</span>}
        {percent !== null && percent !== 0 && (
          <span className={percent > 0 ? 'delta is-up' : 'delta is-down'}>
            <Icon size={16} aria-hidden="true" />
            {percent > 0 ? '+' : '−'}
            {formatNumber(Math.abs(percent))}%
          </span>
        )}
      </dd>
    </div>
  );
}

type Rank = 'qty' | 'sales' | 'profit';

function BestSellers({ items }: { items: RankedItem[] }) {
  const money = useMoney();
  const [by, setBy] = useState<Rank>('qty');
  const rows = items
    .toSorted((a, b) => b[by] - a[by])
    .slice(0, 12)
    .map((item) => ({ key: item.id, name: item.name, value: item[by], text: by === 'qty' ? formatNumber(item.qty) : money(item[by]) }));
  return (
    <section className="card">
      <div className="card-head best-head">
        <h2>Best sellers</h2>
        <Segmented
          label="Rank by"
          value={by}
          options={[
            { value: 'qty', label: 'Quantity' },
            { value: 'sales', label: 'Sales' },
            { value: 'profit', label: 'Profit' },
          ]}
          onChange={setBy}
        />
      </div>
      {rows.length > 0 ? <RankBars rows={rows} /> : <p className="muted">Nothing was sold in this time.</p>}
    </section>
  );
}

/** Reads like a sum on paper, from what came in down to what is left. */
function Statement({ totals }: { totals: Report['totals'] }) {
  const money = useMoney();
  const net = netProfitOf(totals);
  const less = (label: string, amount: number) => (
    <div>
      <dt className="muted">{label}</dt>
      <dd className="num">{amount > 0 ? `−${money(amount)}` : money(0)}</dd>
    </div>
  );
  return (
    <dl className="statement">
      <div>
        <dt>Sales{totals.discount > 0 && <span className="small muted"> after {money(totals.discount)} discount</span>}</dt>
        <dd className="num">{money(totals.sales)}</dd>
      </div>
      {less('Making amount', totals.cost)}
      <div className="statement-profit">
        <dt>Profit</dt>
        <dd className="num">{money(profitOf(totals))}</dd>
      </div>
      {less('Wasted stock', totals.waste)}
      {less('Expenses', totals.expenses)}
      <div className="statement-net">
        <dt>{net < 0 ? 'Loss' : 'You keep'}</dt>
        <dd className={net < 0 ? 'num is-out' : 'num'}>{money(Math.abs(net))}</dd>
      </div>
    </dl>
  );
}

const HEADERS = ['Bills', 'Sales', 'Making amount', 'Profit', 'Wasted stock', 'Expenses', 'You keep'];

function Breakdown({ columns, period, items, fileName }: { columns: Column[]; period: Period; items: RankedItem[]; fileName: string }) {
  const money = useMoney();
  const active = columns.filter((column) => column.bills > 0 || column.waste !== 0 || column.expenses !== 0);
  const values = (column: Column) => [column.sales, column.cost, column.profit, column.waste, column.expenses, netProfitOf(column)];

  const save = () =>
    downloadTables(
      [
        {
          sheet: 'Sales',
          headers: [COLUMN_NAME[period], ...HEADERS],
          rows: active.map((column) => [column.title, column.bills, ...values(column)]),
        },
        {
          sheet: 'Items sold',
          headers: ['Item', 'Category', 'Quantity', 'Sales', 'Making amount', 'Profit'],
          rows: items.toSorted((a, b) => b.qty - a.qty).map((item) => [item.name, item.category, item.qty, item.sales, item.cost, item.profit]),
        },
      ],
      fileName,
    ).catch(() => showToast('The file could not be made. Try again.', { tone: 'error' }));

  return (
    <section className="card breakdown">
      <div className="card-head">
        <h2>All the numbers</h2>
        <button type="button" className="btn btn-small" onClick={save}>
          <Download size={17} /> Excel
        </button>
      </div>
      <div className="table-scroll" tabIndex={0} role="group" aria-label="All the numbers">
        <table className="num">
          <thead>
            <tr>
              <th scope="col">{COLUMN_NAME[period]}</th>
              {HEADERS.map((header) => (
                <th key={header} scope="col">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {active.map((column) => (
              <tr key={column.key}>
                <th scope="row">{column.title}</th>
                <td>{formatNumber(column.bills)}</td>
                {values(column).map((value, index) => (
                  <td key={HEADERS[index + 1]}>{value === 0 ? <span className="muted">–</span> : money(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
