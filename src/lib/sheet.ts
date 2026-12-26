import type { CellObject, Row } from 'write-excel-file/universal-single-thread';
import { formatNumber, formatQty, parseNumber, readUnit, round2, round3 } from './money';
import type { Item, ItemDraft } from './types';

/** One row of an uploaded sheet, kept as text so the owner can fix it on screen. */
export interface DraftRow {
  key: number;
  name: string;
  category: string;
  unit: string;
  cost: string;
  price: string;
  stock: string;
  alertAt: string;
}

export type Field = Exclude<keyof DraftRow, 'key'>;

interface SheetColumn {
  field: Field;
  header: string;
  width: number;
  numeric: boolean;
  /** Other headings people use for the same thing. */
  aliases: string[];
}

export const SHEET_COLUMNS: SheetColumn[] = [
  { field: 'name', header: 'Item name', width: 28, numeric: false, aliases: ['item', 'items', 'name', 'product', 'product name', 'particulars', 'description'] },
  { field: 'category', header: 'Category', width: 16, numeric: false, aliases: ['group', 'type', 'section'] },
  { field: 'unit', header: 'Unit', width: 10, numeric: false, aliases: ['units', 'uom', 'measure', 'sold by'] },
  { field: 'cost', header: 'Making amount', width: 16, numeric: true, aliases: ['making', 'making cost', 'making price', 'cost', 'cost price', 'cost amount', 'purchase price', 'purchase rate', 'buying price', 'buying amount', 'buy price', 'cp'] },
  { field: 'price', header: 'Selling amount', width: 16, numeric: true, aliases: ['selling', 'selling price', 'selling rate', 'sale price', 'sales price', 'sell price', 'price', 'mrp', 'rate', 'amount', 'sp'] },
  { field: 'stock', header: 'Available quantity', width: 18, numeric: true, aliases: ['available', 'available qty', 'available stock', 'quantity', 'qty', 'stock', 'in stock', 'current stock', 'opening stock', 'balance'] },
  { field: 'alertAt', header: 'Alert at', width: 10, numeric: true, aliases: ['alert', 'alert level', 'low stock alert', 'low stock', 'minimum', 'min', 'min stock', 'min qty', 'minimum stock', 'minimum quantity', 'reorder level', 'reorder at'] },
];

export const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** "Selling Amount (₹)*" -> "selling amount" */
const headerKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();

const FIELD_BY_HEADER = new Map(
  SHEET_COLUMNS.flatMap(({ field, header, aliases }) => [header, ...aliases].map((text) => [headerKey(text), field] as const)),
);

const cellText = (cell: unknown): string => {
  if (cell === null || cell === undefined || typeof cell === 'boolean' || cell instanceof Date) return '';
  return typeof cell === 'number' ? String(round3(cell)) : String(cell).trim();
};

export class SheetError extends Error {}

export interface ParsedSheet {
  rows: DraftRow[];
  /** Columns the sheet has. Missing ones are left alone on items that already exist. */
  fields: Set<Field>;
}

/** Finds the heading row, matches its columns to ours, and turns the rest into drafts. */
export function readTable(table: unknown[][]): ParsedSheet {
  const cells = table.map((row) => row.map(cellText));
  for (const [index, row] of cells.slice(0, 15).entries()) {
    const columns = new Map<Field, number>();
    row.forEach((text, column) => {
      const field = FIELD_BY_HEADER.get(headerKey(text));
      if (field && !columns.has(field)) columns.set(field, column);
    });
    if (!columns.has('name') || columns.size < 2) continue;

    const at = (source: string[], field: Field) => source[columns.get(field) ?? -1] ?? '';
    const rows = cells
      .slice(index + 1)
      .filter((source) => [...columns.values()].some((column) => source[column]))
      .map((source, key) => ({
        key,
        name: at(source, 'name'),
        category: at(source, 'category'),
        unit: readUnit(at(source, 'unit')),
        cost: at(source, 'cost'),
        price: at(source, 'price'),
        stock: at(source, 'stock'),
        alertAt: at(source, 'alertAt'),
      }));
    if (rows.length === 0) throw new SheetError('The sheet has headings but no items under them.');
    return { rows, fields: new Set(columns.keys()) };
  }
  throw new SheetError(
    'We could not find the headings. The first row needs “Item name” and “Selling amount”. The sample sheet shows the layout.',
  );
}

export async function readFile(file: File): Promise<ParsedSheet> {
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return readText(await file.text());
  const { readSheet } = await import('read-excel-file/universal-single-thread');
  try {
    return readTable(await readSheet(file));
  } catch (error) {
    if (error instanceof SheetError) throw error;
    const code = (error as { code?: string }).code;
    throw new SheetError(
      code === 'XLS_FILE_NOT_SUPPORTED'
        ? 'This is an old .xls file. In Excel, choose Save As and pick “Excel Workbook (.xlsx)”, then upload it again.'
        : 'We could not open this file. Upload an Excel (.xlsx) or CSV file.',
    );
  }
}

/** Reads CSV text, or cells copied straight out of Excel or Google Sheets. */
export async function readText(text: string): Promise<ParsedSheet> {
  const { default: Papa } = await import('papaparse');
  return readTable(Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' }).data);
}

export type RowIssues = Partial<Record<Field, string>>;

export interface CheckedRow {
  issues: RowIssues;
  /** Worth a look, but it does not stop the row from being saved. */
  hint: string | undefined;
  existing: Item | undefined;
}

/** Checks one row. A row with no issues can be saved. */
export function checkRow(row: DraftRow, existing: Item | undefined, isRepeat: boolean): CheckedRow {
  const issues: RowIssues = {};
  if (row.name.trim() === '') issues.name = 'Add a name';
  else if (isRepeat) issues.name = 'This name is in the sheet twice';

  for (const { field, numeric } of SHEET_COLUMNS) {
    if (!numeric) continue;
    const value = parseNumber(row[field]);
    if (Number.isNaN(value)) issues[field] = 'Use numbers only';
    // An oversold item is exported with its stock below zero. Uploading it unchanged is fine.
    else if (value !== null && value < 0 && !(field === 'stock' && value === round3(existing?.stock ?? 0))) issues[field] = 'Cannot be below 0';
    else if (value === null && field === 'price' && !existing) issues.price = 'Add a selling amount';
  }
  const cost = parseNumber(row.cost) ?? existing?.cost ?? 0;
  const price = parseNumber(row.price) ?? existing?.price ?? 0;
  return { issues, hint: cost > price ? 'Sells for less than its making amount' : undefined, existing };
}

/** Turns a checked row into what is saved. Empty cells keep what an existing item already has. */
export function rowToItem(row: DraftRow, existing: Item | undefined, defaultAlertAt: number, addToStock: boolean): ItemDraft {
  const stock = parseNumber(row.stock);
  const current = existing?.stock ?? 0;
  return {
    name: row.name.trim().replace(/\s+/g, ' '),
    category: row.category.trim() || existing?.category || 'Other',
    unit: readUnit(row.unit) || existing?.unit || 'piece',
    cost: round2(parseNumber(row.cost) ?? existing?.cost ?? 0),
    price: round2(parseNumber(row.price) ?? existing?.price ?? 0),
    trackStock: stock !== null || (existing?.trackStock ?? false),
    stock: round3(stock === null ? current : stock + (addToStock ? current : 0)),
    alertAt: round3(parseNumber(row.alertAt) ?? existing?.alertAt ?? defaultAlertAt),
    imageUrl: existing?.imageUrl ?? '',
  };
}

type Money = (amount: number) => string;

function show(item: ItemDraft, field: Field, money: Money): string {
  if (field === 'cost' || field === 'price') return money(item[field]);
  if (field === 'stock') return item.trackStock ? formatNumber(item.stock) : 'made fresh';
  return String(item[field]);
}

/** What saving would change on an item the shop already has: "Selling amount ₹15 → ₹18". */
export function changesTo(existing: Item, draft: ItemDraft, money: Money): string[] {
  return SHEET_COLUMNS.flatMap(({ field, header }) => {
    const [before, after] = [show(existing, field, money), show(draft, field, money)];
    return before === after ? [] : `${header} ${before} → ${after}`;
  });
}

/** One line about a row, for phones: "Making ₹7, selling ₹15, 40 pieces" */
export function summaryOf(draft: ItemDraft, money: Money): string {
  const stock = draft.trackStock ? formatQty(draft.stock, draft.unit) : 'made fresh';
  const making = draft.cost > 0 ? `Making ${money(draft.cost)}` : 'No making amount';
  return `${making}, selling ${money(draft.price)}, ${stock}`;
}

const heading = (value: string): CellObject => ({ value, fontWeight: 'bold', backgroundColor: '#D9EEEE' });

async function download(sheets: { sheet: string; widths: number[]; data: Row[] }[], fileName: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/universal-single-thread');
  const blob = await writeXlsxFile(
    sheets.map(({ sheet, widths, data }) => ({
      sheet,
      data,
      columns: widths.map((width) => ({ width })),
      stickyRowsCount: 1,
    })),
  ).toBlob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** The same columns as the upload, so an exported sheet can be edited and uploaded again. */
export function itemsToRows(items: Pick<Item, Field | 'trackStock'>[]): Row[] {
  return [
    SHEET_COLUMNS.map(({ header }) => heading(header)),
    ...items.map((item) => [
      item.name,
      item.category,
      item.unit,
      item.cost,
      item.price,
      item.trackStock ? round3(item.stock) : null,
      item.trackStock ? item.alertAt : null,
    ]),
  ];
}

const itemWidths = SHEET_COLUMNS.map(({ width }) => width);

export const downloadItems = (items: Item[], fileName: string) =>
  download([{ sheet: 'Items', widths: itemWidths, data: itemsToRows(items) }], fileName);

export const downloadSample = () =>
  download(
    [
      {
        sheet: 'Items',
        widths: itemWidths,
        data: itemsToRows([
          { name: 'Masala chai', category: 'Tea', unit: 'cup', cost: 6, price: 15, trackStock: false, stock: 0, alertAt: 0 },
          { name: 'Samosa', category: 'Snacks', unit: 'piece', cost: 7, price: 15, trackStock: true, stock: 40, alertAt: 10 },
          { name: 'Butter biscuits', category: 'Biscuits', unit: 'packet', cost: 17, price: 20, trackStock: true, stock: 36, alertAt: 12 },
          { name: 'Assam tea powder 250 g', category: 'Tea powder', unit: 'packet', cost: 95, price: 140, trackStock: true, stock: 18, alertAt: 5 },
        ]),
      },
    ],
    'tea-bench-sample-sheet.xlsx',
  );

export const downloadTables = (
  tables: { sheet: string; headers: string[]; rows: (string | number)[][] }[],
  fileName: string,
) =>
  download(
    tables.map(({ sheet, headers, rows }) => ({
      sheet,
      widths: headers.map((_, index) => (index === 0 ? 28 : 16)),
      data: [headers.map(heading), ...rows],
    })),
    fileName,
  );
