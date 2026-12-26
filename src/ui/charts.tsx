import { useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useMoney, useShop } from '../data/shop';
import { formatAxis, round2 } from '../lib/money';
import type { Column } from '../lib/report';
import './charts.css';

/** Round numbers for the scale, in at most five steps: 0, 1000, 2000 */
export function niceTicks(min: number, max: number): number[] {
  const rough = (max - min || 1) / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5].find((size) => size * power >= rough) ?? 10) * power;
  const ticks: number[] = [];
  for (let tick = Math.floor(min / step) * step; tick < max + step; tick += step) ticks.push(round2(tick));
  return ticks;
}

interface ColumnChartProps {
  columns: Column[];
  label: string;
  height?: number;
  /** Which columns get text under them, so labels never crowd. */
  showLabel?: (index: number) => boolean;
}

/**
 * One bar per hour, day or month. The full bar is what was sold, split into
 * profit and what the items cost to make.
 */
export function ColumnChart({ columns, label, height = 220, showLabel = () => true }: ColumnChartProps) {
  const money = useMoney();
  const { currency } = useShop().shop;
  const [active, setActive] = useState<number | null>(null);

  const ticks = niceTicks(Math.min(0, ...columns.map((c) => c.profit)), Math.max(20, ...columns.map((c) => c.sales)));
  const bottom = ticks[0] ?? 0;
  const top = ticks.at(-1) ?? 1;
  const compact = Math.max(top, -bottom) >= 10_000;
  const at = (value: number) => ((value - bottom) / (top - bottom)) * 100;
  const current = active === null ? undefined : columns[active];

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * columns.length);
    setActive(Math.min(columns.length - 1, Math.max(0, index)));
  };

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = columns.length - 1;
    const next = {
      ArrowRight: Math.min(last, (active ?? -1) + 1),
      ArrowLeft: Math.max(0, (active ?? columns.length) - 1),
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };

  return (
    <figure className="chart">
      <figcaption className="legend">
        <span>
          <i style={{ background: 'var(--chart-profit)' }} /> Profit
        </span>
        <span>
          <i style={{ background: 'var(--chart-cost)' }} /> Making amount
        </span>
      </figcaption>
      <div className="chart-body">
        <div className="chart-ticks num" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} style={{ bottom: `${at(tick)}%` }}>
              {formatAxis(tick, currency, compact)}
            </span>
          ))}
        </div>
          <div
            className="chart-plot"
            style={{ minHeight: height }}
            role="group"
            tabIndex={0}
            aria-label={`${label}. Use the left and right arrow keys to read each bar.`}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={(event) => event.pointerType === 'mouse' && setActive(null)}
            onKeyDown={move}
            onBlur={() => setActive(null)}
          >
            {ticks.map((tick) => (
              <div key={tick} className={tick === 0 ? 'chart-line chart-zero' : 'chart-line'} style={{ bottom: `${at(tick)}%` }} />
            ))}
            {columns.map((column, index) => {
              const profit = Math.max(0, column.profit);
              return (
                <div key={column.key} className={index === active ? 'chart-col is-active' : 'chart-col'}>
                  {column.sales > profit && (
                    <span
                      className="bar bar-cost"
                      style={{ bottom: `calc(${at(profit)}% + ${profit > 0 ? 2 : 0}px)`, height: `calc(${at(column.sales) - at(profit)}% - ${profit > 0 ? 2 : 0}px)` }}
                    />
                  )}
                  {profit > 0 && (
                    <span className={column.sales > profit ? 'bar bar-profit' : 'bar bar-profit is-top'} style={{ bottom: `${at(0)}%`, height: `${at(profit) - at(0)}%` }} />
                  )}
                  {column.profit < 0 && (
                    <span className="bar bar-loss" style={{ bottom: `${at(column.profit)}%`, height: `${at(0) - at(column.profit)}%` }} />
                  )}
                </div>
              );
            })}
            {current && active !== null && (
              <div className={tipSide(active, columns.length)} style={{ left: `${((active + 0.5) / columns.length) * 100}%` }} role="status">
                <span className="small">{current.title}</span>
                <strong>{money(current.sales)} sales</strong>
                <span>
                  <i style={{ background: 'var(--chart-profit)' }} /> <b>{money(current.profit)}</b> {current.profit < 0 ? 'loss' : 'profit'}
                </span>
                <span>
                  <i style={{ background: 'var(--chart-cost)' }} /> <b>{money(current.cost)}</b> making
                </span>
                <span className="small">
                  {current.bills} {current.bills === 1 ? 'bill' : 'bills'}
                </span>
              </div>
            )}
          </div>
          <div className="chart-labels" aria-hidden="true">
            {columns.map((column, index) => (
              <span key={column.key}>{showLabel(index) && <span>{column.label}</span>}</span>
            ))}
          </div>
      </div>
    </figure>
  );
}

function tipSide(index: number, count: number): string {
  const position = (index + 0.5) / count;
  if (position < 0.25) return 'chart-tip is-left';
  return position > 0.75 ? 'chart-tip is-right' : 'chart-tip';
}

interface RankBarsProps {
  rows: { key: string; name: string; value: number; text: string; detail?: string }[];
}

/** Bars from largest to smallest, on one shared scale. */
export function RankBars({ rows }: RankBarsProps) {
  const largest = Math.max(...rows.map((row) => row.value), 1e-9);
  return (
    <ol className="ranks">
      {rows.map((row) => (
        <li key={row.key}>
          <span className="clip">{row.name}</span>
          <span className="rank-value num">
            {row.text}
            {row.detail && <span className="muted"> {row.detail}</span>}
          </span>
          <span className="rank-bar" style={{ width: `${Math.max(1, (Math.max(0, row.value) / largest) * 100)}%` }} />
        </li>
      ))}
    </ol>
  );
}
