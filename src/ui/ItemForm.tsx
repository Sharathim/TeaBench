import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { saveItem, setItemHidden } from '../data/actions';
import { useStockLog } from '../data/queries';
import { useItems, useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { clock, dayKey, dayLabel } from '../lib/dates';
import { formatNumber, parseNumber, round2, round3, UNITS } from '../lib/money';
import { nameKey } from '../lib/sheet';
import { compareNames } from '../lib/stock';
import type { Item, StockChange } from '../lib/types';
import { NumberField, TextField } from './fields';
import { useToday } from './hooks';
import { ItemArt } from './ItemArt';
import { PhotoPicker } from './PhotoPicker';
import { Sheet } from './Sheet';

const COMMON_CATEGORIES = ['Tea', 'Coffee', 'Snacks', 'Biscuits', 'Cold drinks', 'Tea powder'];

export const categoriesOf = (items: Item[]) => [...new Set(items.map((item) => item.category))].sort(compareNames);

interface FormState {
  name: string;
  category: string;
  unit: string;
  cost: string;
  price: string;
  trackStock: boolean;
  stock: string;
  alertAt: string;
  imageUrl: string;
}

const plain = (n: number) => String(round3(n));

function startingForm(item: Item | null, defaultAlertAt: number, category = ''): FormState {
  if (!item) {
    return { name: '', category, unit: 'cup', cost: '', price: '', trackStock: true, stock: '', alertAt: plain(defaultAlertAt), imageUrl: '' };
  }
  return {
    ...item,
    cost: plain(item.cost),
    price: plain(item.price),
    stock: plain(item.stock),
    alertAt: plain(item.alertAt),
  };
}

type Errors = Partial<Record<keyof FormState, string>>;

export function ItemForm({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const { uid, shop } = useShop();
  const { items } = useItems();
  const money = useMoney();
  const [form, setForm] = useState(() => startingForm(item, shop.defaultAlertAt));
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [round, setRound] = useState(0);

  const suggestions = useMemo(() => [...new Set([...categoriesOf(items), ...COMMON_CATEGORIES])], [items]);
  const currency = money(0).replace(/[\d.,\s]/g, '');

  const set = <K extends keyof FormState>(key: K) => (value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setTouched(true);
  };

  const check = (): Errors => {
    const found: Errors = {};
    const key = nameKey(form.name);
    if (!key) found.name = 'Give the item a name.';
    else if (items.some((other) => other.id !== item?.id && nameKey(other.name) === key)) found.name = 'You already have an item with this name.';
    const amounts: [keyof FormState, string, boolean][] = [
      ['cost', form.cost, false],
      ['price', form.price, true],
      ...(form.trackStock ? ([['stock', form.stock, false], ['alertAt', form.alertAt, false]] as [keyof FormState, string, boolean][]) : []),
    ];
    for (const [field, text, required] of amounts) {
      const value = parseNumber(text);
      if (Number.isNaN(value)) found[field] = 'Use numbers only.';
      else if (value === null && required) found[field] = 'Enter an amount.';
      // Stock may already be below zero after overselling. Leaving it as it is must not block saving.
      else if (value !== null && value < 0 && !(field === 'stock' && item && value === round3(item.stock))) found[field] = 'This cannot be below 0.';
    }
    return found;
  };

  const save = (another: boolean) => {
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const name = form.name.trim().replace(/\s+/g, ' ');
    saveItem(
      uid,
      {
        name,
        category: form.category.trim() || 'Other',
        unit: form.unit,
        cost: round2(parseNumber(form.cost) ?? 0),
        price: round2(parseNumber(form.price) ?? 0),
        trackStock: form.trackStock,
        stock: form.trackStock ? round3(parseNumber(form.stock) ?? 0) : (item?.stock ?? 0),
        alertAt: form.trackStock ? round3(parseNumber(form.alertAt) ?? 0) : (item?.alertAt ?? shop.defaultAlertAt),
        imageUrl: form.imageUrl,
      },
      item ?? undefined,
    );
    showToast(`${name} saved`);
    if (!another) {
      onClose();
      return;
    }
    // Items are usually entered shelf by shelf, so the next one starts in the same category.
    setForm({ ...startingForm(null, shop.defaultAlertAt, form.category), unit: form.unit, trackStock: form.trackStock });
    setTouched(false);
    setRound(round + 1);
  };

  const remove = (target: Item) => {
    setItemHidden(uid, target, true);
    showToast(`${target.name} deleted`, { action: { label: 'Undo', run: () => setItemHidden(uid, target, false) } });
    onClose();
  };

  const cost = parseNumber(form.cost);
  const price = parseNumber(form.price);
  const margin = cost !== null && price !== null && !Number.isNaN(cost + price) ? round2(price - cost) : null;

  return (
    <Sheet
      side
      title={item ? 'Edit item' : 'Add item'}
      onClose={onClose}
      guarded={touched}
      onSubmit={() => save(false)}
      footer={
        <>
          {item ? (
            <button type="button" className="btn btn-danger" onClick={() => remove(item)}>
              <Trash2 size={18} /> Delete
            </button>
          ) : (
            <button type="button" className="btn" disabled={uploading} onClick={() => save(true)}>
              Save, add another
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={uploading}>
            Save
          </button>
        </>
      }
    >
      <div className="form-grid" key={round}>
        <PhotoPicker
          noun="photo"
          url={form.imageUrl}
          onChange={set('imageUrl')}
          onBusy={setUploading}
          preview={<ItemArt item={form} size={72} />}
        />
        <TextField label="Item name" value={form.name} onChange={set('name')} error={errors.name} autoCapitalize="sentences" data-autofocus />
        <div className="form-pair">
          <TextField label="Category" value={form.category} onChange={set('category')} suggestions={suggestions} placeholder="Tea" />
          <div className="field">
            <label className="field-label" htmlFor="item-unit">
              Sold by
            </label>
            <select id="item-unit" className="input" value={form.unit} onChange={(event) => set('unit')(event.target.value)}>
              {[...new Set([...UNITS, form.unit])].map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-pair">
          <NumberField label="Making amount" value={form.cost} onChange={set('cost')} error={errors.cost} prefix={currency} />
          <NumberField label="Selling amount" value={form.price} onChange={set('price')} error={errors.price} prefix={currency} />
        </div>
        {margin !== null && (
          <p className={margin < 0 ? 'margin-note is-loss' : 'margin-note'}>
            {margin < 0
              ? `You lose ${money(-margin)} on each ${form.unit}.`
              : `You earn ${money(margin)} on each ${form.unit}${price ? ` (${Math.round((margin / price) * 100)}%)` : ''}.`}
          </p>
        )}
        {cost === null && price !== null && price > 0 && (
          <p className="margin-note is-missing">Without a making amount, all of {money(price)} counts as profit in your reports.</p>
        )}
        <label className="switch">
          <span>
            <strong>Count the stock</strong>
            <br />
            <span className="small muted">Turn off for things made fresh on order, like tea.</span>
          </span>
          <input type="checkbox" role="switch" checked={form.trackStock} onChange={(event) => set('trackStock')(event.target.checked)} />
        </label>
        {form.trackStock && (
          <div className="form-pair">
            <NumberField label="Available quantity" value={form.stock} onChange={set('stock')} error={errors.stock} placeholder="0" />
            <NumberField label="Alert me at" value={form.alertAt} onChange={set('alertAt')} error={errors.alertAt} />
          </div>
        )}
        {item && <StockHistory itemId={item.id} />}
      </div>
    </Sheet>
  );
}

const CHANGE_LABELS: Record<StockChange['kind'], string> = { add: 'New stock', waste: 'Wasted', count: 'Corrected' };

function StockHistory({ itemId }: { itemId: string }) {
  const { data: changes } = useStockLog(itemId);
  const today = useToday();
  if (!changes?.length) return null;
  return (
    <section className="history">
      <h3>Stock changes</h3>
      <ul>
        {changes.map((change) => (
          <li key={change.id}>
            <span>
              {CHANGE_LABELS[change.kind]}
              {change.note && <span className="muted">: {change.note}</span>}
              <span className="small muted">
                {dayLabel(dayKey(change.at), today)}, {clock(change.at)}
              </span>
            </span>
            <strong className="num">
              {change.qty > 0 ? '+' : '−'}
              {formatNumber(Math.abs(change.qty))}
            </strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
