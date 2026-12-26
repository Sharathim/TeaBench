import { Banknote, CircleCheck, Minus, Percent, Plus, Tag, Trash2, TriangleAlert } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { saveBill } from '../data/actions';
import { activeBill, cart, useCart } from '../data/cart';
import { useSummaries } from '../data/queries';
import { useItems, useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { billTotals, cashSuggestions, lineTotal, toBillLine } from '../lib/bill';
import { addMonths, monthOf } from '../lib/dates';
import { formatNumber, formatQty, parseNumber, qtyStep, round2, round3, toAmount } from '../lib/money';
import { rankItems } from '../lib/report';
import { nameKey } from '../lib/sheet';
import { stockStatus } from '../lib/stock';
import type { Bill, BillLine, Item } from '../lib/types';
import { NumberField, QtyStepper, SearchBox, Segmented, TextField } from '../ui/fields';
import { useGrowing, useIsWide, useToday } from '../ui/hooks';
import { ItemArt } from '../ui/ItemArt';
import { EmptyState, PageHeader } from '../ui/layout';
import { ReceiptActions } from '../ui/Receipt';
import { Sheet } from '../ui/Sheet';
import './billing.css';

const ALL = 'All';

export default function Billing() {
  const { shop } = useShop();
  const { items } = useItems();
  const money = useMoney();
  const isWide = useIsWide();
  const isEmpty = useCart((state) => activeBill(state).lines.length === 0);
  const popular = usePopularity();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL);
  const [saved, setSaved] = useState<Bill | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const search = nameKey(useDeferredValue(query));
  const ordered = useMemo(() => {
    const place = (item: Item) => popular?.get(item.id) ?? Number.MAX_SAFE_INTEGER;
    return popular ? items.toSorted((a, b) => place(a) - place(b)) : [];
  }, [items, popular]);
  const categories = useMemo(() => [...new Set(ordered.map((item) => item.category))], [ordered]);
  const visible = useMemo(
    () => ordered.filter((item) => (search ? nameKey(item.name).includes(search) : category === ALL || item.category === category)),
    [ordered, search, category],
  );
  const { shown, end } = useGrowing(visible, `${category} ${search}`);

  const add = useCallback((item: Item, direction: 1 | -1) => {
    setSaved(null);
    cart.add(item.id, direction * qtyStep(item.unit));
  }, []);

  // "/" jumps to search, so a keyboard user can type, press Enter, and carry on.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
      if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (items.length === 0) {
    return (
      <>
        <PageHeader title="New bill" />
        <section className="card">
          <EmptyState title="There is nothing to sell yet" actions={<Link to="/items/upload" className="btn btn-primary">Add items</Link>}>
            Add your items first. Then tap them here to make a bill.
          </EmptyState>
        </section>
      </>
    );
  }

  const closePanel = () => {
    setPanelOpen(false);
    setSaved(null);
  };
  const panel = saved ? <SavedBill bill={saved} onNext={closePanel} /> : <BillPanel onSaved={setSaved} />;
  const anotherBill = (
    <button
      type="button"
      className="btn btn-quiet btn-small"
      onClick={() => {
        cart.openAnother();
        closePanel();
      }}
    >
      <Plus size={17} /> Another bill
    </button>
  );

  return (
    <div className="billing">
      <div className="billing-items">
        <PageHeader title="New bill" />
        <div className="billing-filters">
          <SearchBox
            label="Search items"
            value={query}
            onChange={setQuery}
            inputRef={searchRef}
            onEnter={() => {
              const first = visible[0];
              if (!query.trim() || !first) return;
              add(first, 1);
              setQuery('');
            }}
          />
          <div className="chips" role="group" aria-label="Category">
            {[ALL, ...categories].map((name) => (
              <button
                key={name}
                type="button"
                className="chip"
                aria-pressed={!search && category === name}
                onClick={() => {
                  setCategory(name);
                  setQuery('');
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        {popular && visible.length === 0 ? (
          <p className="muted no-match">No item matches “{query}”.</p>
        ) : (
          <ul className="tiles">
            {shown.map((item) => (
              <Tile key={item.id} item={item} money={money} onAdd={add} />
            ))}
          </ul>
        )}
        {end && <div ref={end} />}
      </div>

      {isWide ? (
        <aside className="bill-panel" aria-label="Bill">
          {!saved && (
            <div className="bill-head">
              <h2>Bill #{shop.lastBillNo + 1}</h2>
              {!isEmpty && anotherBill}
            </div>
          )}
          {panel}
        </aside>
      ) : (
        <>
          <BillBar onOpen={() => setPanelOpen(true)} />
          {panelOpen && (
            <Sheet title={saved ? `Bill #${saved.no} saved` : `Bill #${shop.lastBillNo + 1}`} action={!saved && !isEmpty && anotherBill} onClose={closePanel}>
              {panel}
            </Sheet>
          )}
        </>
      )}
    </div>
  );
}

const ORDER_KEY = 'tb.order';
const toPlaces = (ids: string[]) => new Map(ids.map((id, place) => [id, place]));

function savedOrder(): Map<string, number> | null {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(ORDER_KEY) ?? 'null');
    return Array.isArray(ids) ? toPlaces(ids) : null;
  } catch {
    return null;
  }
}

/**
 * Where each item stands among the best sellers. The order from the last visit
 * is used while the page is open, so tiles never move under a finger. On a new
 * device it is null for a moment, until the sales arrive.
 */
function usePopularity(): Map<string, number> | null {
  const month = monthOf(useToday());
  const { data } = useSummaries('months', addMonths(month, -1), month);
  const [order, setOrder] = useState(savedOrder);
  const latest = useMemo(
    () =>
      data &&
      rankItems([...data.values()])
        .sort((a, b) => b.qty - a.qty)
        .map((item) => item.id),
    [data],
  );
  if (latest && !order) setOrder(toPlaces(latest));

  useEffect(() => {
    try {
      if (latest) localStorage.setItem(ORDER_KEY, JSON.stringify(latest));
    } catch {
      // Without storage the order is worked out again on the next visit.
    }
  }, [latest]);

  // No sales to go by, for example offline on a new device: show the items from A to Z.
  useEffect(() => {
    if (order) return;
    const timer = setTimeout(() => setOrder((current) => current ?? new Map()), 500);
    return () => clearTimeout(timer);
  }, [order]);
  return order;
}

interface TileProps {
  item: Item;
  money: (amount: number) => string;
  onAdd: (item: Item, direction: 1 | -1) => void;
}

const Tile = memo(function Tile({ item, money, onAdd }: TileProps) {
  const qty = useCart((state) => activeBill(state).lines.find((line) => line.itemId === item.id)?.qty ?? 0);
  const status = stockStatus(item);
  const byWeight = qtyStep(item.unit) < 1;
  return (
    <li className={qty > 0 ? 'tile is-picked' : 'tile'}>
      <button type="button" onClick={() => onAdd(item, 1)} aria-label={`Add ${item.name}, ${money(item.price)}`}>
        <ItemArt item={item} size={54} />
        <span className="tile-name">{item.name}</span>
        <span className="tile-price">
          {money(item.price)}
          {byWeight && <span className="small muted"> / {item.unit}</span>}
        </span>
      </button>
      {status === 'out' && <span className="tag tag-out">None left</span>}
      {status === 'low' && <span className="tag tag-low">{formatNumber(item.stock)} left</span>}
      {qty > 0 && (
        <div className="tile-qty">
          <button type="button" onClick={() => onAdd(item, -1)} aria-label={`One less ${item.name}`}>
            <Minus size={18} />
          </button>
          <span className="num" key={qty}>
            {formatNumber(qty)}
          </span>
        </div>
      )}
    </li>
  );
});

/** The current bill with live item details. Items deleted meanwhile drop out. */
function useBillLines() {
  const { byId } = useItems();
  const bill = useCart(activeBill);
  const lines = useMemo(
    () =>
      bill.lines.flatMap(({ itemId, qty }) => {
        const item = byId.get(itemId);
        return item ? [{ item, line: toBillLine(item, qty) }] : [];
      }),
    [bill.lines, byId],
  );
  const discount = { kind: bill.discountKind, value: toAmount(bill.discount) };
  return { bill, lines, discount, totals: billTotals(lines.map(({ line }) => line), discount) };
}

function BillBar({ onOpen }: { onOpen: () => void }) {
  const { lines, totals } = useBillLines();
  const money = useMoney();
  const others = useCart((state) => state.bills.length) - 1;
  const count = lines.length;
  if (count === 0 && others === 0) return null;
  return (
    <div className="bill-bar">
      <button type="button" className="btn btn-cta btn-wide" onClick={onOpen}>
        <span>
          {count === 0 ? 'Open bills' : 'View bill'}
          {count > 0 && (
            <small>
              {count} {count === 1 ? 'item' : 'items'}
              {others > 0 && `, ${others} more open`}
            </small>
          )}
        </span>
        <strong className="num">{count > 0 ? money(totals.total) : others + 1}</strong>
      </button>
    </div>
  );
}

function BillPanel({ onSaved }: { onSaved: (bill: Bill) => void }) {
  const { uid, shop } = useShop();
  const money = useMoney();
  const { bill, lines, discount, totals } = useBillLines();
  // Which extra fields are open. It belongs to one bill, so switching bills starts fresh.
  const [opened, setOpened] = useState({ billId: '', discount: false, note: false });
  const extras = opened.billId === bill.id ? opened : { billId: bill.id, discount: false, note: false };
  const showDiscount = extras.discount || bill.discount !== '';
  const showNote = extras.note || bill.note !== '';
  const currency = money(0).replace(/[\d.,\s]/g, '');

  const received = parseNumber(bill.received);
  const change = received === null || Number.isNaN(received) ? null : round2(received - totals.total);

  const save = useCallback(() => {
    if (lines.length === 0) return;
    const saved = saveBill(uid, shop.lastBillNo, {
      lines: lines.map(({ line }) => line),
      discount,
      received: change === null ? null : received,
      note: bill.note,
    });
    cart.finish();
    warnAboutStock(lines);
    onSaved(saved);
  }, [uid, shop.lastBillNo, lines, discount, change, received, bill.note, onSaved]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) save();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [save]);

  return (
    <div className="bill">
      <OpenBills />

      {lines.length === 0 ? (
        <EmptyState title="Tap an item to start">The amount adds up here as you go.</EmptyState>
      ) : (
        <>
          <ul className="bill-lines">
            {lines.map(({ item, line }) => (
              <BillRow key={item.id} item={item} line={line} money={money} />
            ))}
          </ul>

          <div className="bill-extras">
            <button
              type="button"
              className="btn btn-quiet btn-small"
              aria-expanded={showDiscount}
              onClick={() => {
                if (showDiscount) cart.edit({ discount: '' });
                setOpened({ ...extras, discount: !showDiscount });
              }}
            >
              <Percent size={16} /> Discount
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-small"
              aria-expanded={showNote}
              onClick={() => {
                if (showNote) cart.edit({ note: '' });
                setOpened({ ...extras, note: !showNote });
              }}
            >
              <Tag size={16} /> Name or table
            </button>
            <button type="button" className="btn btn-danger btn-small" onClick={() => clearBill(bill.lines, bill.note)}>
              <Trash2 size={16} /> Clear
            </button>
          </div>
          {showNote && (
            <TextField label="Name or table" value={bill.note} onChange={(note) => cart.edit({ note })} maxLength={40} autoFocus={extras.note} />
          )}
          {showDiscount && (
            <div className="discount-row">
              <NumberField
                label="Discount"
                value={bill.discount}
                onChange={(value) => cart.edit({ discount: value })}
                autoFocus={extras.discount}
              />
              <Segmented
                label="Discount type"
                value={bill.discountKind}
                options={[
                  { value: 'amount', label: currency },
                  { value: 'percent', label: '%' },
                ]}
                onChange={(discountKind) => cart.edit({ discountKind })}
              />
            </div>
          )}

          <dl className="bill-totals">
            {totals.discount > 0 && (
              <>
                <div>
                  <dt>Items</dt>
                  <dd className="num">{money(totals.subtotal)}</dd>
                </div>
                <div>
                  <dt>Discount</dt>
                  <dd className="num">−{money(totals.discount)}</dd>
                </div>
              </>
            )}
            <div className="bill-total">
              <dt>Total</dt>
              <dd aria-live="polite">{money(totals.total)}</dd>
            </div>
          </dl>

          <div className="cash">
            <NumberField
              label="Cash received"
              optional
              value={bill.received}
              onChange={(value) => cart.edit({ received: value })}
              prefix={currency}
            />
            <div className="chips">
              {cashSuggestions(totals.total).map((amount) => (
                <button
                  key={amount}
                  type="button"
                  className="chip"
                  aria-pressed={received === amount}
                  onClick={() => cart.edit({ received: String(amount) })}
                >
                  {money(amount)}
                </button>
              ))}
            </div>
            {change !== null && change !== 0 && (
              <p className={change > 0 ? 'change' : 'change is-short'} role="status">
                {change > 0 ? 'Give back' : 'Still to pay'} <strong>{money(Math.abs(change))}</strong>
              </p>
            )}
          </div>

          <div className="bill-foot">
            <button type="button" className="btn btn-cta btn-wide" onClick={save} title="Ctrl + Enter">
              <Banknote size={21} /> Save bill
              <strong>{money(totals.total)}</strong>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const BillRow = memo(function BillRow({ item, line, money }: { item: Item; line: BillLine; money: (amount: number) => string }) {
  const short = item.trackStock && line.qty > item.stock;
  return (
    <li>
      <div className="bill-row-name">
        <strong className="clip">{item.name}</strong>
        <span className="small muted">
          {money(item.price)} per {item.unit}
        </span>
      </div>
      <QtyStepper name={item.name} value={line.qty} step={qtyStep(item.unit)} onChange={(qty) => cart.setQty(item.id, qty)} />
      <span className="bill-row-total num">{money(lineTotal(line))}</span>
      {short && (
        <p className="bill-row-note">
          <TriangleAlert size={15} aria-hidden="true" />
          {item.stock > 0 ? `Only ${formatQty(item.stock, item.unit)} in stock` : 'None in stock'}. You can still sell it.
        </p>
      )}
    </li>
  );
});

/** Shown only when more than one bill is open, for customers who pay at the end. */
function OpenBills() {
  const bills = useCart((state) => state.bills);
  const activeId = useCart((state) => state.activeId);
  if (bills.length < 2) return null;
  return (
    <div className="chips open-bills" role="group" aria-label="Open bills">
      {bills.map((bill, index) => (
        <button key={bill.id} type="button" className="chip" aria-pressed={bill.id === activeId} onClick={() => cart.switchTo(bill.id)}>
          {bill.note.trim() || `Open ${index + 1}`}
        </button>
      ))}
    </div>
  );
}

function clearBill(lines: { itemId: string; qty: number }[], note: string) {
  cart.finish();
  showToast('Bill cleared', { action: { label: 'Undo', run: () => cart.startWith(lines, note) } });
}

/** Speaks up only when this sale crossed a line, not on every sale of an item that is already low. */
function warnAboutStock(lines: { item: Item; line: BillLine }[]) {
  const crossed = lines.flatMap(({ item, line }) => {
    const before = stockStatus(item);
    const after = { ...item, stock: round3(item.stock - line.qty) };
    const status = stockStatus(after);
    if (status === before || (status !== 'low' && status !== 'out')) return [];
    return [status === 'out' ? `${item.name} is finished` : `${item.name} is running low, ${formatQty(after.stock, item.unit)} left`];
  });
  if (crossed.length > 0) showToast(`${crossed.join('. ')}.`, { tone: 'warn' });
}

function SavedBill({ bill, onNext }: { bill: Bill; onNext: () => void }) {
  const money = useMoney();
  const change = bill.received === null ? 0 : round2(bill.received - bill.total);
  // A quick double tap on "Save bill" would otherwise land on a button here.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="saved" inert={!ready}>
      <CircleCheck size={52} aria-hidden="true" />
      <div role="status">
        <h2>Bill #{bill.no} saved</h2>
        <p className="saved-amount">{money(bill.total)}</p>
        {change > 0 && (
          <p className="change">
            Give back <strong>{money(change)}</strong>
          </p>
        )}
      </div>
      <button type="button" className="btn btn-primary btn-wide" onClick={onNext}>
        Next bill
      </button>
      <div className="saved-actions">
        <ReceiptActions bill={bill} />
      </div>
    </div>
  );
}
