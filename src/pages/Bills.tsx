import { Ban, ReceiptText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { cancelBill } from '../data/actions';
import { cart } from '../data/cart';
import { useBills, useBillsByNumber } from '../data/queries';
import { useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { addDays, clock, dayLabel, weekdayAndDay } from '../lib/dates';
import { formatNumber, parseNumber, round2 } from '../lib/money';
import type { Bill } from '../lib/types';
import { DateButton, PeriodStepper, SearchBox } from '../ui/fields';
import { useGrowing, useToday } from '../ui/hooks';
import { Bones, EmptyState, PageHeader } from '../ui/layout';
import { Receipt, ReceiptActions } from '../ui/Receipt';
import { Sheet } from '../ui/Sheet';
import './bills.css';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default function Bills() {
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const asked = params.get('day') ?? '';
  const day = DAY.test(asked) && asked <= today ? asked : today;
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(params.get('bill'));

  const no = parseNumber(query.replace('#', ''));
  const searching = no !== null && !Number.isNaN(no);
  const byDay = useBills(day);
  const byNumber = useBillsByNumber(searching ? no : -1);
  const { data: bills, loading } = searching ? byNumber : byDay;
  const open = bills?.find((bill) => bill.id === openId);
  const { shown, end } = useGrowing(bills ?? [], searching ? `#${no}` : day);

  const goTo = (next: string) => {
    setOpenId(null);
    setParams(next === today ? {} : { day: next }, { replace: true });
  };

  const paid = useMemo(() => bills?.filter((bill) => bill.status === 'paid') ?? [], [bills]);
  const money = useMoney();

  return (
    <>
      <PageHeader title="Bills" />
      <div className="toolbar">
        <PeriodStepper
          title={dayLabel(day, today)}
          detail={day >= addDays(today, -1) ? weekdayAndDay(day) : undefined}
          onPrevious={() => goTo(addDays(day, -1))}
          onNext={day < today ? () => goTo(addDays(day, 1)) : undefined}
        />
        <DateButton label="Go to a date" value={day} max={today} onChange={goTo} />
        <SearchBox label="Find a bill number" value={query} onChange={setQuery} inputMode="numeric" />
      </div>

      <section className="card bills">
        {!bills ? (
          <Bones rows={6} height={44} />
        ) : bills.length === 0 ? (
          <EmptyState title={searching ? `No bill #${no}` : 'No bills on this day'}>
            {searching ? 'Check the number and try again.' : 'Every bill you save is kept here.'}
          </EmptyState>
        ) : (
          <div className={loading ? 'is-loading' : undefined}>
            {!searching && (
              <p className="bills-sum">
                <strong>{money(round2(paid.reduce((sum, bill) => sum + bill.total, 0)))}</strong> from {paid.length}{' '}
                {paid.length === 1 ? 'bill' : 'bills'}
              </p>
            )}
            <ul>
              {shown.map((bill) => (
                <li key={bill.id}>
                  <button type="button" className={bill.status === 'cancelled' ? 'is-cancelled' : undefined} onClick={() => setOpenId(bill.id)}>
                    <span className="num bill-no">#{bill.no}</span>
                    <span className="bill-what">
                      <span className="clip">
                        {bill.note && <strong>{bill.note}: </strong>}
                        {bill.lines.map((line) => `${formatNumber(line.qty)} ${line.name}`).join(', ')}
                      </span>
                      <span className="small muted">{searching ? `${dayLabel(bill.day, today)}, ${clock(bill.at)}` : clock(bill.at)}</span>
                    </span>
                    {bill.status === 'cancelled' && <span className="tag tag-out">Cancelled</span>}
                    <strong className="num">{money(bill.total)}</strong>
                  </button>
                </li>
              ))}
            </ul>
            {end && <div ref={end} />}
          </div>
        )}
      </section>
      {open && <BillSheet bill={open} onClose={() => setOpenId(null)} />}
    </>
  );
}

function BillSheet({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { uid } = useShop();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);

  const cancel = () => {
    cancelBill(uid, bill);
    showToast(`Bill #${bill.no} cancelled. The items are back in stock.`, {
      action: {
        label: 'Redo bill',
        run: () => {
          cart.startWith(bill.lines.map(({ itemId, qty }) => ({ itemId, qty })), bill.note);
          void navigate('/new-bill');
        },
      },
    });
    onClose();
  };

  return (
    <Sheet
      title={`Bill #${bill.no}`}
      onClose={onClose}
      footer={
        asking ? (
          <div className="cancel-ask">
            <p>
              <strong>Cancel this bill?</strong> The items go back into stock and the sale comes off your reports. This cannot be undone.
            </p>
            <div className="btn-row">
              <button type="button" className="btn" onClick={() => setAsking(false)}>
                Keep bill
              </button>
              <button type="button" className="btn btn-danger" onClick={cancel}>
                Cancel bill
              </button>
            </div>
          </div>
        ) : (
          <>
            <ReceiptActions bill={bill} />
            {bill.status === 'paid' && (
              <button type="button" className="btn btn-danger push" onClick={() => setAsking(true)}>
                <Ban size={18} /> Cancel bill
              </button>
            )}
          </>
        )
      }
    >
      <div className="receipt-paper">
        <Receipt bill={bill} />
      </div>
      <p className="bill-profit small muted">
        <ReceiptText size={16} aria-hidden="true" />
        <ProfitNote bill={bill} />
      </p>
    </Sheet>
  );
}

function ProfitNote({ bill }: { bill: Bill }) {
  const money = useMoney();
  return <>Profit on this bill: {money(bill.total - bill.cost)}. Only you see this.</>;
}
