import { ClipboardPaste, Download, FileSpreadsheet, Pencil, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { importItems } from '../data/actions';
import { useItems, useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { UNITS } from '../lib/money';
import { changesTo, checkRow, downloadSample, nameKey, readFile, readText, rowToItem, SHEET_COLUMNS, SheetError, summaryOf } from '../lib/sheet';
import type { CheckedRow, DraftRow, Field, ParsedSheet } from '../lib/sheet';
import type { ItemDraft } from '../lib/types';
import { Segmented } from '../ui/fields';
import { useGrowing, useIsWide } from '../ui/hooks';
import { categoriesOf } from '../ui/ItemForm';
import { PageHeader } from '../ui/layout';
import './upload.css';

let nextKey = 1;
const blankRow = (): DraftRow => ({ key: nextKey++, name: '', category: '', unit: '', cost: '', price: '', stock: '', alertAt: '' });
const isBlank = (row: DraftRow) => SHEET_COLUMNS.every(({ field }) => row[field].trim() === '');
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

interface Result extends CheckedRow {
  draft: ItemDraft;
  /** What is different from the item the shop already has. Undefined for a new item. */
  changes: string[] | undefined;
}

const hasIssue = (result: Result | undefined) => result !== undefined && Object.keys(result.issues).length > 0;
const isSame = (result: Result | undefined) => result?.changes?.length === 0;

type Mode = 'replace' | 'add';

export default function UploadItems() {
  const { uid, shop } = useShop();
  const { items } = useItems();
  const money = useMoney();
  const isWide = useIsWide();
  const navigate = useNavigate();
  const [rows, setRows] = useState<DraftRow[] | null>(null);
  const [removed, setRemoved] = useState<ReadonlySet<number>>(new Set());
  const [fields, setFields] = useState<Set<Field>>();
  const [mode, setMode] = useState<Mode>('replace');

  const byName = useMemo(() => new Map(items.map((item) => [nameKey(item.name), item])), [items]);
  const check = useCallback(
    (list: DraftRow[], how: Mode): Map<number, Result> => {
      const uses = new Map<string, number>();
      for (const row of list) uses.set(nameKey(row.name), (uses.get(nameKey(row.name)) ?? 0) + 1);
      return new Map(
        list.map((row) => {
          const name = nameKey(row.name);
          // Every row that shares a name is flagged, so the owner decides which one is right.
          const result = checkRow(row, byName.get(name), (uses.get(name) ?? 0) > 1);
          const draft = rowToItem(row, result.existing, shop.defaultAlertAt, how === 'add');
          return [row.key, { ...result, draft, changes: result.existing && changesTo(result.existing, draft, money) }] as const;
        }),
      );
    },
    [byName, shop.defaultAlertAt, money],
  );

  const kept = useMemo(() => (rows ?? []).filter((row) => !removed.has(row.key)), [rows, removed]);
  const filled = useMemo(() => kept.filter((row) => !isBlank(row)), [kept]);
  const checked = useMemo(() => check(filled, mode), [check, filled, mode]);
  const { shown, end } = useGrowing(kept, '');

  const open = (sheet: ParsedSheet) => {
    // What needs a decision comes first, and what stays as it is comes last.
    const keyed = sheet.rows.map((row) => ({ ...row, key: nextKey++ }));
    const results = check(keyed, 'replace');
    const rank = (row: DraftRow) => (hasIssue(results.get(row.key)) ? 0 : isSame(results.get(row.key)) ? 2 : 1);
    setRows(keyed.toSorted((a, b) => rank(a) - rank(b)));
    setFields(sheet.fields);
    setMode('replace');
  };

  const change = useCallback((key: number, field: Field, value: string) => {
    setRows((current) => current && current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  }, []);

  const remove = useCallback((row: DraftRow) => {
    setRemoved((current) => new Set(current).add(row.key));
    if (isBlank(row)) return;
    const undo = () =>
      setRemoved((current) => {
        const next = new Set(current);
        next.delete(row.key);
        return next;
      });
    showToast(`${row.name.trim() || 'The row'} is left out.`, { action: { label: 'Undo', run: undo } });
  }, []);

  if (!rows) return <Start onSheet={open} onType={() => setRows([blankRow(), blankRow(), blankRow()])} />;

  const good = filled.filter((row) => !hasIssue(checked.get(row.key)));
  const changed = good.filter((row) => !isSame(checked.get(row.key)));
  const updates = changed.filter((row) => checked.get(row.key)?.existing).length;
  const problems = filled.length - good.length;
  const restocks = filled.filter((row) => checked.get(row.key)?.existing && row.stock.trim() !== '').length;
  const tally = [
    changed.length > updates && count(changed.length - updates, 'new item'),
    updates > 0 && count(updates, 'update'),
    good.length > changed.length && `${good.length - changed.length} with no change`,
  ].filter(Boolean);
  /** The sheet has no such column, and some new item still has nothing filled in for it. */
  const isMissing = (field: Field) =>
    fields !== undefined && !fields.has(field) && filled.some((row) => !checked.get(row.key)?.existing && row[field].trim() === '');

  const save = () => {
    importItems(
      uid,
      changed.flatMap((row) => checked.get(row.key) ?? []),
      mode === 'add' ? 'add' : 'count',
    );
    if (problems === 0) {
      showToast(`${count(changed.length, 'item')} saved`);
      void navigate('/items');
      return;
    }
    setRows(filled.filter((row) => hasIssue(checked.get(row.key))));
    showToast(`${count(changed.length, 'item')} saved. ${count(problems, 'row')} still to fix.`, { tone: 'warn' });
  };

  return (
    <>
      <PageHeader title="Check your items">
        <button
          type="button"
          className="btn"
          onClick={() => {
            setRows(null);
            setFields(undefined);
          }}
        >
          <RotateCcw size={18} /> Start again
        </button>
      </PageHeader>
      <p className="upload-intro">
        Nothing is saved yet. Check the amounts and correct any that are wrong. Leave the quantity empty for things made fresh on order.
      </p>
      {isMissing('cost') && (
        <p className="notice notice-offline upload-note">
          Your sheet has no “Making amount” column. Add the amounts here, or the whole selling amount will count as profit.
        </p>
      )}
      {isMissing('stock') && (
        <p className="notice notice-offline upload-note">
          Your sheet has no “Available quantity” column. Add the quantities here, or you will get no alerts for new items.
        </p>
      )}
      {restocks > 0 && (
        <div className="upload-mode">
          <span>You already have {restocks === filled.length ? 'these items' : `${restocks} of these items`}. The quantity here:</span>
          <Segmented
            label="Quantity of items you already have"
            value={mode}
            options={[
              { value: 'replace', label: 'Replaces stock' },
              { value: 'add', label: 'Adds to stock' },
            ]}
            onChange={setMode}
          />
        </div>
      )}

      <datalist id="upload-categories">
        {categoriesOf(items).map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="upload-units">
        {UNITS.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>

      <div className="grid-sheet">
        {isWide && (
          <div className="grid-row grid-head" aria-hidden="true">
            {SHEET_COLUMNS.map(({ field, header }) => (
              <span key={field}>{header}</span>
            ))}
            <span />
          </div>
        )}
        {shown.map((row) => (
          <GridRow
            key={row.key}
            row={row}
            isWide={isWide}
            {...describe(checked.get(row.key), items.length > 0, money)}
            onChange={change}
            onRemove={remove}
          />
        ))}
        {end ? (
          <div ref={end} />
        ) : (
          <div className="grid-foot">
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setRows([...rows, blankRow()])}>
              <Plus size={17} /> Add a row
            </button>
          </div>
        )}
      </div>

      <div className="upload-bar">
        <p aria-live="polite">
          {tally.join(', ')}
          {problems > 0 && (
            <span className="is-out">
              {tally.length > 0 && ', '}
              {count(problems, 'row')} to fix
            </span>
          )}
        </p>
        <button type="button" className="btn btn-primary" disabled={changed.length === 0} onClick={save}>
          {changed.length === 0 ? 'Nothing to save' : `Save ${count(changed.length, 'item')}`}
        </button>
      </div>
    </>
  );
}

interface RowNote {
  issues: CheckedRow['issues'];
  summary: string;
  note: string;
  tone: 'out' | 'low' | 'new' | 'plain';
}

/** What to say about a row. `sayNew` is off for the first upload, when every item is new. */
function describe(result: Result | undefined, sayNew: boolean, money: (amount: number) => string): RowNote {
  if (!result) return { issues: {}, summary: '', note: '', tone: 'plain' };
  const { issues, hint, draft, changes } = result;
  const problems = Object.values(issues);
  if (problems.length > 0) return { issues, summary: '', note: `${problems.join('. ')}.`, tone: 'out' };

  const status = changes ? (changes.length > 0 ? changes : ['No change']) : sayNew ? ['New item'] : [];
  return {
    issues,
    summary: summaryOf(draft, money),
    note: [...status, hint ?? []]
      .flat()
      .map((part, index) => (index === 0 ? part : part.charAt(0).toLowerCase() + part.slice(1)))
      .join(', '),
    tone: hint ? 'low' : changes ? 'plain' : 'new',
  };
}

interface GridRowProps extends RowNote {
  row: DraftRow;
  /** Phones show one line for each item, which opens to be edited. */
  isWide: boolean;
  onChange: (key: number, field: Field, value: string) => void;
  onRemove: (row: DraftRow) => void;
}

const LISTS: Partial<Record<Field, string>> = { category: 'upload-categories', unit: 'upload-units' };

const GridRow = memo(
  function GridRow({ row, isWide, issues, summary, note, tone, onChange, onRemove }: GridRowProps) {
    const [isOpen, setIsOpen] = useState(tone === 'out' || isBlank(row));
    const box = useRef<HTMLDivElement>(null);
    const line = useRef<HTMLButtonElement>(null);

    // The tapped button is replaced, so the keyboard position moves to what replaced it.
    const toggle = () => {
      flushSync(() => setIsOpen(!isOpen));
      (box.current ?? line.current)?.focus({ preventScroll: true });
    };

    if (!isWide && !isOpen) {
      return (
        <button ref={line} type="button" className={tone === 'out' ? 'grid-line has-issue' : 'grid-line'} onClick={toggle}>
          <span>
            <strong>{row.name.trim() || 'No name yet'}</strong>
            {summary && <span className="small muted">{summary}</span>}
            {note && <span className={`small tone-${tone}`}>{note}</span>}
          </span>
          <Pencil size={17} aria-label="Edit" />
        </button>
      );
    }
    return (
      <div ref={box} tabIndex={-1} className={tone === 'out' ? 'grid-row has-issue' : 'grid-row'} role="group" aria-label={row.name || 'New row'}>
        {SHEET_COLUMNS.map(({ field, header, numeric }) => (
          <label key={field} className={`cell cell-${field}`}>
            <span>{header}</span>
            <input
              value={row[field]}
              onChange={(event) => onChange(row.key, field, event.target.value)}
              inputMode={numeric ? 'decimal' : 'text'}
              list={LISTS[field]}
              aria-invalid={issues[field] ? true : undefined}
              placeholder={field === 'stock' && row.name ? 'Fresh' : undefined}
              autoComplete="off"
            />
          </label>
        ))}
        {isWide && (
          <button type="button" className="icon-btn" onClick={() => onRemove(row)} aria-label={`Leave out ${row.name || 'this row'}`}>
            <X size={18} />
          </button>
        )}
        {note && <p className={`grid-note tone-${tone}`}>{note}</p>}
        {!isWide && (
          <div className="grid-actions">
            <button type="button" className="btn btn-quiet btn-small" onClick={() => onRemove(row)}>
              <Trash2 size={16} /> Leave out
            </button>
            <button type="button" className="btn btn-small" onClick={toggle}>
              Done
            </button>
          </div>
        )}
      </div>
    );
  },
  // Every keystroke checks all rows again and makes new objects, so compare what is actually shown.
  (a, b) =>
    a.row === b.row &&
    a.isWide === b.isWide &&
    a.summary === b.summary &&
    a.note === b.note &&
    a.tone === b.tone &&
    a.onChange === b.onChange &&
    a.onRemove === b.onRemove,
);

function Start({ onSheet, onType }: { onSheet: (sheet: ParsedSheet) => void; onType: () => void }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [pasted, setPasted] = useState('');

  const read = async (work: () => Promise<ParsedSheet>) => {
    setBusy(true);
    setError(undefined);
    try {
      onSheet(await work());
    } catch (problem) {
      setError(problem instanceof SheetError ? problem.message : 'This could not be read. Try the sample sheet.');
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Upload items" />
      <div className="upload-start">
        <section
          className={over ? 'card drop is-over' : 'card drop'}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            const file = event.dataTransfer.files[0];
            if (file) void read(() => readFile(file));
          }}
        >
          <FileSpreadsheet size={44} strokeWidth={1.5} aria-hidden="true" />
          <h2>Upload an Excel or CSV file</h2>
          <p className="muted">One item in each row, with its making amount, selling amount and available quantity.</p>
          <div className="btn-row">
            <input
              id="sheet-file"
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,.txt"
              className="hidden-text"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void read(() => readFile(file));
              }}
            />
            <label htmlFor="sheet-file" className="btn btn-primary">
              <Upload size={19} aria-hidden="true" /> {busy ? 'Reading…' : 'Choose file'}
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => downloadSample().catch(() => setError('The sample could not be made. Try again.'))}
            >
              <Download size={19} /> Get sample sheet
            </button>
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </section>

        <section className="card">
          <h2>Or paste from Excel or Google Sheets</h2>
          <p className="muted">Copy the cells with their headings and paste them here.</p>
          <textarea
            className="input"
            rows={5}
            aria-label="Pasted cells"
            placeholder={'Item name\tSelling amount\tMaking amount\tQuantity\nSamosa\t15\t7\t40'}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
          />
          <div className="btn-row">
            <button type="button" className="btn" disabled={!pasted.trim() || busy} onClick={() => void read(() => readText(pasted))}>
              <ClipboardPaste size={18} /> Use pasted cells
            </button>
            <button type="button" className="btn btn-quiet" onClick={onType}>
              Type them in instead
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
