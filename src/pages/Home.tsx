import { ArrowRight, FileUp, PackagePlus, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useRecentBills, useSummaries } from '../data/queries';
import { useItems, useMoney, useShop } from '../data/shop';
import { addDays, clock, dayLabel, longDay } from '../lib/dates';
import { formatNumber } from '../lib/money';
import { buildReport, emptySummary, profitOf, rankItems, usualSales } from '../lib/report';
import { needsRestock, shoppingList, stockLevel, stockStatus, stockText } from '../lib/stock';
import type { Item } from '../lib/types';
import { ChaiGlass } from '../ui/ChaiGlass';
import { ColumnChart, RankBars } from '../ui/charts';
import { useToday } from '../ui/hooks';
import { Bones, EmptyState } from '../ui/layout';
import { shareText } from '../ui/Receipt';
import { StockSheet } from '../ui/StockSheet';
import { WallScene } from '../ui/WallScene';
import './home.css';

const SHOWN = 5;

export default function Home() {
  const today = useToday();
  const { shop } = useShop();
  const { items } = useItems();
  const money = useMoney();
  const { data: days, at } = useSummaries('days', addDays(today, -7), today);
  const { data: bills } = useRecentBills(SHOWN);
  const [stocking, setStocking] = useState<Item | null>(null);
  const low = useMemo(() => needsRestock(items), [items]);

  const now = days?.get(today) ?? emptySummary(today);
  const week = useMemo(() => (days && at ? buildReport('week', addDays(today, -6), days, at) : undefined), [days, at, today]);
  const usual = usualSales(Array.from({ length: 7 }, (_, i) => days?.get(addDays(today, -1 - i))));
  const share = usual > 0 ? now.sales / usual : now.sales > 0 ? 1 : 0;

  const soldToday = rankItems([now]);
  const best = (soldToday.length ? soldToday : (week?.items ?? [])).toSorted((a, b) => b.qty - a.qty).slice(0, SHOWN);

  return (
    <>
      <section className="wall hero">
        <div className="hero-text">
          <p className="hero-date">{longDay(today)}</p>
          <h1>
            <span>Sales today</span>
            {/* Blank until the numbers are in: a false ₹0 would be a scare. */}
            <strong>{days ? money(now.sales) : '\u00A0'}</strong>
          </h1>
          <p className="hero-profit">
            {!days
              ? '\u00A0'
              : now.bills === 0
              ? 'No bills yet. The first one starts the glass.'
              : `Profit ${money(profitOf(now))} from ${formatNumber(now.bills)} ${now.bills === 1 ? 'bill' : 'bills'}`}
          </p>
        </div>
        <WallScene
          level={share}
          tag={
            usual > 0 && (
              <>
                <strong>{Math.round(share * 100)}%</strong>
                <span>of a usual day</span>
              </>
            )
          }
        />
      </section>

      {items.length === 0 ? (
        <section className="card">
          <EmptyState
            title="Add what you sell"
            actions={
              <>
                <Link to="/items/upload" className="btn btn-primary">
                  <FileUp size={19} /> Upload a sheet
                </Link>
                <Link to="/items?add=1" className="btn">
                  <PackagePlus size={19} /> Add one item
                </Link>
              </>
            }
          >
            Upload your whole list from Excel, or add items one at a time. After that you can start billing.
          </EmptyState>
        </section>
      ) : (
        <div className="home-grid">
          <section className="card">
            <div className="card-head">
              <h2>Running low</h2>
              {low.length > 0 && (
                <button type="button" className="btn btn-quiet btn-small" onClick={() => shareText(shoppingList(items, shop.name))}>
                  <Share2 size={17} /> Share list
                </button>
              )}
            </div>
            {low.length === 0 ? (
              <p className="all-good">
                <ChaiGlass level={1} />
                Every item is above its alert level.
              </p>
            ) : (
              <ul className="low-list">
                {low.slice(0, SHOWN).map((item) => (
                  <li key={item.id}>
                    <ChaiGlass level={stockLevel(item)} tone={stockStatus(item) === 'out' ? 'out' : 'tea'} />
                    <div>
                      <strong>{item.name}</strong>
                      <span className={stockStatus(item) === 'out' ? 'is-out' : 'muted'}>{stockText(item)}</span>
                    </div>
                    <button type="button" className="btn btn-small" onClick={() => setStocking(item)} aria-label={`Add stock of ${item.name}`}>
                      Add stock
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {low.length > SHOWN && <More to="/items?show=low">See all {low.length}</More>}
          </section>

          <section className="card chart-card">
            <div className="card-head">
              <h2>Last 7 days</h2>
              <More to="/reports?view=week">Reports</More>
            </div>
            {week ? <ColumnChart columns={week.columns} label="Sales in the last 7 days" height={190} /> : <Bones rows={1} height={236} />}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>{soldToday.length || !best.length ? 'Selling best today' : 'Selling best this week'}</h2>
            </div>
            {!days ? (
              <Bones rows={SHOWN} height={36} />
            ) : best.length === 0 ? (
              <p className="muted">Your best sellers show here after the first bill.</p>
            ) : (
              <RankBars rows={best.map((item) => ({ key: item.id, name: item.name, value: item.qty, text: formatNumber(item.qty), detail: 'sold' }))} />
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Latest bills</h2>
              <More to="/bills">All bills</More>
            </div>
            {!bills ? (
              <Bones rows={SHOWN} height={36} />
            ) : bills.length === 0 ? (
              <p className="muted">Bills you save show here.</p>
            ) : (
              <ul className="latest">
                {bills.map((bill) => (
                  <li key={bill.id} className={bill.status === 'cancelled' ? 'is-cancelled' : undefined}>
                    <Link to={`/bills?day=${bill.day}&bill=${bill.id}`}>
                      <span className="num muted">#{bill.no}</span>
                      <span className="clip">{bill.lines.map((line) => line.name).join(', ')}</span>
                      <span className="small muted">
                        {bill.day === today ? clock(bill.at) : dayLabel(bill.day, today)}
                      </span>
                      <strong className="num">{money(bill.total)}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {stocking && <StockSheet item={stocking} onClose={() => setStocking(null)} />}
    </>
  );
}

function More({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="btn btn-quiet btn-small more">
      {children} <ArrowRight size={17} aria-hidden="true" />
    </Link>
  );
}
