import { describe, expect, it } from 'vitest';
import { billTotals, cashSuggestions, toBillLine } from './bill';
import { shoppingList, stockLevel, stockStatus, stockText } from './stock';
import type { Item } from './types';

const item = (over: Partial<Item> = {}): Item => ({
  id: 'a', name: 'Samosa', category: 'Snacks', unit: 'piece', price: 15, cost: 7,
  trackStock: true, stock: 20, alertAt: 10, imageUrl: '', ...over,
});

describe('billTotals', () => {
  const lines = [toBillLine(item(), 2), toBillLine(item({ id: 'b', price: 0.1, cost: 0.05 }), 3)];

  it('adds up without floating point drift', () => {
    expect(billTotals(lines, { kind: 'amount', value: 0 })).toEqual({ subtotal: 30.3, discount: 0, total: 30.3, cost: 14.15 });
  });
  it('applies a percentage discount', () => {
    expect(billTotals(lines, { kind: 'percent', value: 10 })).toMatchObject({ discount: 3.03, total: 27.27 });
  });
  it('never lets a discount push the bill below zero or raise it', () => {
    expect(billTotals(lines, { kind: 'amount', value: 500 }).total).toBe(0);
    expect(billTotals(lines, { kind: 'amount', value: -5 }).total).toBe(30.3);
  });
});

describe('cashSuggestions', () => {
  it('offers the notes a customer is likely to give', () => {
    expect(cashSuggestions(85)).toEqual([90, 100, 200]);
    expect(cashSuggestions(15)).toEqual([20, 50, 100]);
    expect(cashSuggestions(100)).toEqual([200, 500]);
    expect(cashSuggestions(0)).toEqual([]);
  });
});

describe('stock', () => {
  it('reports the right status at the edges', () => {
    expect(stockStatus(item({ stock: 11 }))).toBe('ok');
    expect(stockStatus(item({ stock: 10 }))).toBe('low');
    expect(stockStatus(item({ stock: 0 }))).toBe('out');
    expect(stockStatus(item({ stock: -2 }))).toBe('out');
    expect(stockStatus(item({ stock: 0, trackStock: false }))).toBe('fresh');
  });
  it('puts the alert level at one third of the glass', () => {
    expect(stockLevel(item({ stock: 10 }))).toBeCloseTo(1 / 3);
    expect(stockLevel(item({ stock: 500 }))).toBe(1);
    expect(stockLevel(item({ stock: 0 }))).toBe(0);
  });
  it('explains negative stock instead of hiding it', () => {
    expect(stockText(item({ stock: -2 }))).toBe('Oversold by 2 pieces');
  });
  it('lists only what must be bought, most urgent first', () => {
    const text = shoppingList([item(), item({ id: 'b', name: 'Rusk', stock: 4 }), item({ id: 'c', name: 'Bun', stock: 0 })], 'My shop');
    expect(text.split('\n')).toEqual([
      'To buy for My shop',
      '• Bun: out of stock (alert at 10 pieces)',
      '• Rusk: 4 pieces left (alert at 10 pieces)',
    ]);
  });
});
