import { useState } from 'react';
import { changeStock } from '../data/actions';
import { useItems, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { formatQty, parseNumber, pluralUnit, round3 } from '../lib/money';
import { stockLevel, stockStatus, stockText } from '../lib/stock';
import type { Item, StockChangeKind } from '../lib/types';
import { ChaiGlass } from './ChaiGlass';
import { NumberField, Segmented, TextField } from './fields';
import { Sheet } from './Sheet';

const KINDS: { value: StockChangeKind; label: string }[] = [
  { value: 'add', label: 'New stock' },
  { value: 'waste', label: 'Wasted' },
  { value: 'count', label: 'Recount' },
];

const LABELS: Record<StockChangeKind, string> = {
  add: 'How many came in?',
  waste: 'How many were thrown away?',
  count: 'How many are there now?',
};

const QUICK: Record<StockChangeKind, number[]> = { add: [5, 10, 25, 50], waste: [1, 2, 5], count: [] };

/** The quickest way to keep stock right. The glass fills as you type. */
export function StockSheet({ item: opened, onClose }: { item: Item; onClose: () => void }) {
  const { uid } = useShop();
  const { byId } = useItems();
  // Follows sales made on another device while this is open.
  const item = byId.get(opened.id) ?? opened;
  const [kind, setKind] = useState<StockChangeKind>('add');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const amount = parseNumber(text);
  const valid = amount !== null && !Number.isNaN(amount) && (kind === 'count' ? amount >= 0 : amount > 0);
  const change = !valid ? 0 : kind === 'add' ? amount : kind === 'waste' ? -amount : round3(amount - item.stock);
  const after = { ...item, stock: round3(item.stock + change) };

  const save = () => {
    if (!valid) {
      setError(kind === 'count' ? 'Enter the number you counted.' : 'Enter a number above 0.');
      return;
    }
    if (change !== 0) {
      changeStock(uid, item, kind, change, note);
      showToast(`${item.name}: ${stockText(after).toLowerCase()}`);
    }
    onClose();
  };

  return (
    <Sheet
      title={item.name}
      onClose={onClose}
      onSubmit={save}
      footer={
        <button type="submit" className="btn btn-primary">
          Save
        </button>
      }
    >
      <div className="form-grid">
        <div className="stock-preview">
          <ChaiGlass level={stockLevel(after)} tone={stockStatus(after) === 'out' ? 'out' : 'tea'} height={92} />
          <div>
            <span className="muted">{change === 0 ? 'Now' : 'After saving'}</span>
            <strong>{stockText(after)}</strong>
            <span className="small muted">Alert at {formatQty(item.alertAt, item.unit)}</span>
          </div>
        </div>
        <Segmented
          wide
          label="What happened"
          value={kind}
          options={KINDS}
          onChange={(next) => {
            setKind(next);
            setError(undefined);
          }}
        />
        <NumberField
          label={LABELS[kind]}
          value={text}
          onChange={(next) => {
            setText(next);
            setError(undefined);
          }}
          suffix={pluralUnit(item.unit)}
          error={error}
          data-autofocus
        />
        {QUICK[kind].length > 0 && (
          <div className="chips">
            {QUICK[kind].map((step) => (
              <button
                key={step}
                type="button"
                className="chip"
                onClick={() => {
                  setText(String(round3((valid ? amount : 0) + step)));
                  setError(undefined);
                }}
              >
                +{step}
              </button>
            ))}
          </div>
        )}
        {kind === 'waste' && (
          <TextField
            label="Reason"
            optional
            value={note}
            onChange={setNote}
            placeholder="Broken, stale, spilled"
            hint="Wasted stock is counted as a loss in your reports."
          />
        )}
      </div>
    </Sheet>
  );
}
