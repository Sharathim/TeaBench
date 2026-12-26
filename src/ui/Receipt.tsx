import { useState, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Printer, Share2 } from 'lucide-react';
import { useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { lineTotal } from '../lib/bill';
import { clock, fullDate } from '../lib/dates';
import { formatNumber, formatQty, round2 } from '../lib/money';
import type { Bill, Shop } from '../lib/types';
import './receipt.css';

export function Receipt({ bill }: { bill: Bill }) {
  const { shop } = useShop();
  const money = useMoney();
  const change = bill.received === null ? 0 : round2(bill.received - bill.total);
  return (
    <article className="receipt" aria-label={`Bill ${bill.no}`}>
      <header>
        {shop.logoUrl && <img src={shop.logoUrl} alt="" />}
        <strong>{shop.name}</strong>
        {shop.address && <span>{shop.address}</span>}
        {shop.phone && <span>Phone {shop.phone}</span>}
        {shop.taxId && <span>GSTIN {shop.taxId}</span>}
      </header>
      <div className="receipt-meta">
        <span>Bill #{bill.no}</span>
        <span>
          {fullDate(bill.at)}, {clock(bill.at)}
        </span>
      </div>
      {bill.note && <div className="receipt-note">{bill.note}</div>}
      {bill.status === 'cancelled' && <div className="receipt-cancelled">Cancelled</div>}
      <table>
        <tbody>
          {bill.lines.map((line) => (
            <tr key={line.itemId}>
              <td>
                {line.name}
                <span>
                  {formatQty(line.qty, line.unit)} × {money(line.price)}
                </span>
              </td>
              <td>{money(lineTotal(line))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {bill.discount > 0 && (
            <>
              <tr>
                <td>Items</td>
                <td>{money(bill.subtotal)}</td>
              </tr>
              <tr>
                <td>Discount</td>
                <td>−{money(bill.discount)}</td>
              </tr>
            </>
          )}
          <tr className="receipt-total">
            <td>Total</td>
            <td>{money(bill.total)}</td>
          </tr>
          {bill.received !== null && change > 0 && (
            <>
              <tr>
                <td>Cash received</td>
                <td>{money(bill.received)}</td>
              </tr>
              <tr>
                <td>Change</td>
                <td>{money(change)}</td>
              </tr>
            </>
          )}
        </tfoot>
      </table>
      {shop.billNote && <footer>{shop.billNote}</footer>}
    </article>
  );
}

// The bill being printed is drawn in its own box at the end of the page, which is all the printer sees.
let printing: Bill | null = null;
const listeners = new Set<() => void>();
const setPrinting = (bill: Bill | null) => {
  printing = bill;
  for (const listener of listeners) listener();
};

async function printBill(bill: Bill) {
  flushSync(() => setPrinting(bill));
  const logo = document.querySelector<HTMLImageElement>('.print-root img');
  if (logo) await Promise.race([logo.decode().catch(() => undefined), new Promise((done) => setTimeout(done, 1500))]);
  window.addEventListener('afterprint', () => setPrinting(null), { once: true });
  window.print();
}

export function PrintRoot() {
  const bill = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => printing,
  );
  const { paper } = useShop().shop;
  // The printable strip is a little narrower than the roll.
  return (
    bill &&
    createPortal(
      <div className="print-root" style={{ width: paper === 58 ? '48mm' : '72mm' }}>
        <Receipt bill={bill} />
      </div>,
      document.body,
    )
  );
}

function billText(bill: Bill, shop: Shop, money: (amount: number) => string): string {
  return [
    `*${shop.name}*`,
    `Bill #${bill.no}, ${fullDate(bill.at)}, ${clock(bill.at)}`,
    '',
    ...bill.lines.map((line) => `${formatNumber(line.qty)} × ${line.name}: ${money(lineTotal(line))}`),
    ...(bill.discount > 0 ? [`Discount: −${money(bill.discount)}`] : []),
    `*Total: ${money(bill.total)}*`,
    ...(shop.billNote ? ['', shop.billNote] : []),
  ].join('\n');
}

/** Phones open their own share menu. Computers open WhatsApp Web, which is where most bills are sent. */
export async function shareText(text: string) {
  if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
    // Closing the share menu is not an error.
    await navigator.share({ text }).catch(() => undefined);
    return;
  }
  const opened = window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  if (opened) {
    opened.opener = null;
    return;
  }
  // The browser blocked the new tab, so offer the text itself.
  await navigator.clipboard?.writeText(text).then(
    () => showToast('Copied. Paste it into any chat.'),
    () => undefined,
  );
}

export function ReceiptActions({ bill }: { bill: Bill }) {
  const { shop } = useShop();
  const money = useMoney();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await printBill(bill);
          setBusy(false);
        }}
      >
        <Printer size={19} /> Print
      </button>
      <button type="button" className="btn" onClick={() => shareText(billText(bill, shop, money))}>
        <Share2 size={19} /> Share
      </button>
    </>
  );
}
