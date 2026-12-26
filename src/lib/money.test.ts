import { describe, expect, it } from 'vitest';
import { formatAxis, formatMoney, formatQty, parseNumber, round2 } from './money';

describe('parseNumber', () => {
  it.each([
    ['15', 15],
    ['₹1,250.50', 1250.5],
    ['Rs. 15/-', 15],
    ['1,00,000', 100000],
    ['12 pcs', 12],
    ['12,50', 12.5],
    ['.5', 0.5],
    ['-3', -3],
    ['−3', -3],
  ])('reads %s', (text, expected) => expect(parseNumber(text)).toBe(expected));

  it('tells an empty cell from a wrong one', () => {
    expect(parseNumber('   ')).toBeNull();
    expect(parseNumber('abc')).toBeNaN();
    expect(parseNumber('10-12')).toBeNaN();
  });
});

describe('formatting', () => {
  it('shows paise only when needed and never "-0"', () => {
    expect(formatMoney(15, 'INR')).toBe('₹15');
    expect(formatMoney(12.5, 'INR')).toBe('₹12.50');
    expect(formatMoney(123456, 'INR')).toBe('₹1,23,456');
    expect(formatMoney(-0.001, 'INR')).toBe('₹0');
    expect(formatMoney(-6511, 'INR')).toBe('−₹6,511');
  });

  it('shortens axis amounts the way the currency is spoken', () => {
    expect(formatAxis(150000, 'INR', true)).toBe('₹1.5L');
    expect(formatAxis(20000, 'INR', true)).toBe('₹20K');
    expect(formatAxis(1500000, 'USD', true)).toBe('$1.5M');
  });

  it('uses plurals and hides floating point noise', () => {
    expect(formatQty(1, 'box')).toBe('1 box');
    expect(formatQty(3, 'box')).toBe('3 boxes');
    expect(formatQty(0.1 + 0.2, 'kg')).toBe('0.3 kg');
    expect(round2(1.005)).toBe(1.01);
  });
});
