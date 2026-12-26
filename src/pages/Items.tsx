import { Download, FileUp, Plus, Share2 } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useItems, useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { dayKey } from '../lib/dates';
import { round2 } from '../lib/money';
import { downloadItems, nameKey } from '../lib/sheet';
import { needsRestock, shoppingList, stockLevel, stockStatus, stockText } from '../lib/stock';
import type { Item } from '../lib/types';
import { ChaiGlass } from '../ui/ChaiGlass';
import { SearchBox, Segmented } from '../ui/fields';
import { ItemArt } from '../ui/ItemArt';
import { useGrowing, useIsWide } from '../ui/hooks';
import { categoriesOf, ItemForm } from '../ui/ItemForm';
import { EmptyState, PageHeader } from '../ui/layout';
import { shareText } from '../ui/Receipt';
import { StockSheet } from '../ui/StockSheet';
import './items.css';

type Sort = 'name' | 'stock' | 'price' | 'profit';

const SORTS: Record<Sort, { label: string; compare: (a: Item, b: Item) => number }> = {
  name: { label: 'Name', compare: () => 0 },
  stock: { label: 'Lowest stock', compare: (a, b) => Number(!a.trackStock) - Number(!b.trackStock) || stockLevel(a) - stockLevel(b) },
  price: { label: 'Highest price', compare: (a, b) => b.price - a.price },
  profit: { label: 'Highest profit', compare: (a, b) => b.price - b.cost - (a.price - a.cost) },
};

export default function Items() {
  const { shop } = useShop();
  const { items } = useItems();
  const money = useMoney();
  const isWide = useIsWide();
  const [params, setParams] = useSearchParams();
  const onlyLow = params.get('show') === 'low';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('name');
  const [editing, setEditing] = useState<Item | null>(null);
  const [stocking, setStocking] = useState<Item | null>(null);
  const adding = params.has('add');

  const search = nameKey(useDeferredValue(query));
  const categories = useMemo(() => categoriesOf(items), [items]);
  const low = useMemo(() => needsRestock(items), [items]);
  const visible = useMemo(() => {
    const source = onlyLow ? low : items;
    const found = source.filter(
      (item) => (!category || item.category === category) && (!search || nameKey(`${item.name} ${item.category}`).includes(search)),
    );
    return onlyLow && sort === 'name' ? found : found.toSorted(SORTS[sort].compare);
  }, [items, low, onlyLow, category, search, sort]);
  const { shown, end } = useGrowing(visible, `${onlyLow} ${sort} ${category} ${search}`);

  const update = (key: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader title="Items">
        <Link to="/items/upload" className="btn">
          <FileUp size={19} /> Upload sheet
        </Link>
        <button type="button" className="btn btn-primary" onClick={() => update('add', '1')}>
          <Plus size={20} /> Add item
        </button>
      </PageHeader>

      {items.length === 0 ? (
        <section className="card">
          <EmptyState
            title="No items yet"
            actions={
              <Link to="/items/upload" className="btn btn-primary">
                <FileUp size={19} /> Upload a sheet
              </Link>
            }
          >
            Upload your list from Excel, or use “Add item” to enter them one at a time.
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="toolbar">
            <SearchBox label="Search items" value={query} onChange={setQuery} />
            <Segmented
              label="Show"
              value={onlyLow ? 'low' : 'all'}
              options={[
                { value: 'all', label: `All ${items.length}` },
                { value: 'low', label: `Low ${low.length}` },
              ]}
              onChange={(value) => update('show', value === 'low' ? 'low' : null)}
            />
            <div className="toolbar-selects">
              <select className="input" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                {categories.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <select className="input" aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                {Object.entries(SORTS).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="items-table">
            <div className="items-head" aria-hidden="true">
              <span>Item</span>
              <span>Making</span>
              <span>Selling</span>
              <span>Profit each</span>
              <span>Stock</span>
            </div>
            {visible.length === 0 ? (
              <p className="muted items-none">{onlyLow && !query && !category ? 'Nothing is running low.' : 'No item matches.'}</p>
            ) : (
              <ul>
                {shown.map((item) => (
                  <ItemRow key={item.id} item={item} money={money} isWide={isWide} onEdit={setEditing} onStock={setStocking} />
                ))}
              </ul>
            )}
            {end && <div ref={end} />}
          </div>

          <div className="btn-row items-foot">
            {low.length > 0 && (
              <button type="button" className="btn btn-quiet btn-small" onClick={() => shareText(shoppingList(items, shop.name))}>
                <Share2 size={17} /> Share the buying list
              </button>
            )}
            <button
              type="button"
              className="btn btn-quiet btn-small"
              title="Edit the sheet and upload it again to change many items at once"
              onClick={() =>
                downloadItems(items, `items-${dayKey(new Date())}.xlsx`).catch(() =>
                  showToast('The sheet could not be made. Try again.', { tone: 'error' }),
                )
              }
            >
              <Download size={17} /> Download as Excel
            </button>
          </div>
        </>
      )}

      {(adding || editing) && (
        <ItemForm
          key={editing?.id ?? 'new'}
          item={editing}
          onClose={() => {
            setEditing(null);
            if (adding) update('add', null);
          }}
        />
      )}
      {stocking && <StockSheet item={stocking} onClose={() => setStocking(null)} />}
    </>
  );
}

interface RowProps {
  item: Item;
  money: (amount: number) => string;
  /** Phones get the price and the stock in one line under the name. */
  isWide: boolean;
  onEdit: (item: Item) => void;
  onStock: (item: Item) => void;
}

const ItemRow = memo(function ItemRow({ item, money, isWide, onEdit, onStock }: RowProps) {
  const status = stockStatus(item);
  const profit = round2(item.price - item.cost);
  const stock = (
    <span className="item-stock">
      {item.trackStock && <ChaiGlass level={stockLevel(item)} tone={status === 'out' ? 'out' : 'tea'} height={isWide ? 34 : 20} />}
      <span className={status === 'out' ? 'is-out' : status === 'low' ? 'is-low' : 'muted'}>{stockText(item)}</span>
    </span>
  );
  return (
    <li className="item-row">
      <button type="button" className="item-open" onClick={() => onEdit(item)} aria-label={`Edit ${item.name}`}>
        <ItemArt item={item} size={48} />
        <span className="item-name">
          <strong>{item.name}</strong>
          {isWide ? (
            <span className="small muted">{item.category}</span>
          ) : (
            <span className="item-line">
              <span className="num">{money(item.price)}</span>
              {stock}
            </span>
          )}
        </span>
      </button>
      {isWide && (
        <>
          <span className="num">{money(item.cost)}</span>
          <span className="num item-price">{money(item.price)}</span>
          <span className={profit < 0 ? 'num is-out' : 'num'}>{money(profit)}</span>
          {stock}
        </>
      )}
      <span className="item-action">
        {item.trackStock && (
          <button type="button" className="btn btn-small" onClick={() => onStock(item)} aria-label={`Change stock of ${item.name}`}>
            Stock
          </button>
        )}
      </span>
    </li>
  );
});
