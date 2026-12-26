import { readSheet } from 'read-excel-file/universal-single-thread';
import { describe, expect, it } from 'vitest';
import writeXlsxFile from 'write-excel-file/universal-single-thread';
import { changesTo, checkRow, itemsToRows, readTable, readText, rowToItem, SheetError, summaryOf } from './sheet';
import type { DraftRow } from './sheet';
import type { Item } from './types';

const row = (over: Partial<DraftRow> = {}): DraftRow => ({
  key: 0, name: 'Rusk', category: '', unit: '', cost: '25', price: '35', stock: '10', alertAt: '', ...over,
});
const existing: Item = {
  id: 'x', name: 'Rusk', category: 'Biscuits', unit: 'packet', price: 30, cost: 20, trackStock: true, stock: 5, alertAt: 8, imageUrl: 'photo',
};

describe('reading a sheet', () => {
  it('understands common headings in any order, below a title row', () => {
    const { rows, fields } = readTable([
      ['My shop stock', null, null, null],
      ['Qty', 'Selling Price (₹)', 'Item Name *', 'Making Amount'],
      [40, 15, 'Samosa', 7],
      [null, null, null, null],
      ['12', '₹20', ' Cream  bun ', ''],
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: 'Samosa', price: '15', cost: '7', stock: '40' });
    expect(fields.has('category')).toBe(false);
  });

  it('reads CSV and cells pasted from Excel', async () => {
    const csv = await readText('\uFEFFItem,Price,Stock\r\n"Tea, green",20,5\r\n');
    expect(csv.rows[0]).toMatchObject({ name: 'Tea, green', price: '20', stock: '5' });
    const pasted = await readText('Item name\tSelling amount\nLemon tea\t12\nBlack tea\t10');
    expect(pasted.rows.map((r) => r.name)).toEqual(['Lemon tea', 'Black tea']);
  });

  it('understands the short unit names people write', () => {
    const { rows } = readTable([['Item', 'Unit', 'Price'], ['Bun', 'Pcs.', 5], ['Rusk', 'Pkt', 35], ['Milk', 'Ltr', 60], ['Sweet box', 'Tin', 90], ['Cake', null, 10]]);
    expect(rows.map((r) => r.unit)).toEqual(['piece', 'packet', 'litre', 'tin', '']);
  });

  it('explains what is missing', () => {
    expect(() => readTable([['a', 'b'], [1, 2]])).toThrow(SheetError);
    expect(() => readTable([['Item name', 'Price']])).toThrow(/no items/);
  });

  it('survives an export and re-upload without changes', async () => {
    const items = [existing, { ...existing, id: 'y', name: 'Chai', trackStock: false, stock: 0, alertAt: 0, cost: 6.5 }];
    const file = await writeXlsxFile(itemsToRows(items)).toArrayBuffer();
    const { rows } = readTable(await readSheet(file));
    expect(rows.map((r, i) => rowToItem(r, items[i], 10, false))).toEqual(items.map(({ id: _id, ...rest }) => rest));
  });
});

describe('checking rows', () => {
  it('accepts a good row and flags bad ones', () => {
    expect(checkRow(row(), undefined, false).issues).toEqual({});
    expect(checkRow(row({ name: ' ' }), undefined, false).issues.name).toBeTruthy();
    expect(checkRow(row(), undefined, true).issues.name).toMatch(/twice/);
    expect(checkRow(row({ price: '' }), undefined, false).issues.price).toBeTruthy();
    expect(checkRow(row({ price: '' }), existing, false).issues).toEqual({});
    expect(checkRow(row({ stock: 'ten' }), undefined, false).issues.stock).toBeTruthy();
    expect(checkRow(row({ cost: '-1' }), undefined, false).issues.cost).toBeTruthy();
  });

  it('points out an item that sells below its making amount, without blocking it', () => {
    const { issues, hint } = checkRow(row({ cost: '40' }), undefined, false);
    expect(issues).toEqual({});
    expect(hint).toMatch(/less than/);
    expect(checkRow(row(), undefined, false).hint).toBeUndefined();
    expect(checkRow(row({ price: '', cost: '31' }), existing, false).hint).toMatch(/less than/);
  });

  it('lets an oversold item come back unchanged, but not any other quantity below zero', () => {
    const oversold = { ...existing, stock: -3 };
    expect(checkRow(row({ stock: '-3' }), oversold, false).issues).toEqual({});
    expect(checkRow(row({ stock: '-4' }), oversold, false).issues.stock).toBeTruthy();
    expect(checkRow(row({ stock: '-3' }), undefined, false).issues.stock).toBeTruthy();
  });

  it('keeps existing details when a cell is empty', () => {
    expect(rowToItem(row({ cost: '', price: '', stock: '' }), existing, 10, false)).toMatchObject({
      category: 'Biscuits', unit: 'packet', cost: 20, price: 30, stock: 5, alertAt: 8, imageUrl: 'photo',
    });
  });

  it('replaces or adds to stock', () => {
    expect(rowToItem(row(), existing, 10, false).stock).toBe(10);
    expect(rowToItem(row(), existing, 10, true).stock).toBe(15);
  });

  it('says what will change', () => {
    const money = (amount: number) => `₹${amount}`;
    const say = (over: Partial<DraftRow>, add = false) => {
      const empty = { cost: '', price: '', stock: '' };
      return changesTo(existing, rowToItem(row({ ...empty, ...over }), existing, 10, add), money);
    };
    expect(say({})).toEqual([]);
    expect(say({ price: '30', stock: '5' })).toEqual([]);
    expect(say({ price: '32', stock: '50' })).toEqual(['Selling amount ₹30 → ₹32', 'Available quantity 5 → 50']);
    expect(say({ stock: '50' }, true)).toEqual(['Available quantity 5 → 55']);
    const fresh = { ...existing, trackStock: false, stock: 0 };
    expect(changesTo(fresh, rowToItem(row({ cost: '', price: '' }), fresh, 10, false), money)).toEqual(['Available quantity made fresh → 10']);
    expect(summaryOf(rowToItem(row({ unit: 'pkt' }), undefined, 10, false), money)).toBe('Making ₹25, selling ₹35, 10 packets');
    expect(summaryOf(rowToItem(row({ cost: '', stock: '' }), undefined, 10, false), money)).toBe('No making amount, selling ₹35, made fresh');
  });

  it('treats an empty quantity on a new item as made fresh', () => {
    expect(rowToItem(row({ stock: '' }), undefined, 10, false)).toMatchObject({ trackStock: false, stock: 0, category: 'Other', unit: 'piece' });
  });
});
