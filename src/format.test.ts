import { describe, expect, it } from 'vitest';
import { formatChange, formatValue } from './format.js';

describe('formatValue', () => {
    it.each([
        [null, null, '-'],
        [undefined, null, '-'],
        [Number.NaN, null, '-'],
        [7, null, '7'],
        [653, null, '653'],
        [1000, null, '1k'],
        [6532, null, '6.5k'],
        [123_456, null, '123k'],
        [1_500_000, null, '1.5M'],
        [2_000_000, null, '2M'],
        [-6532, null, '-6.5k'],
        [4.25, null, '4.3'],
        [3, null, '3'],
        [12.6, null, '13'],
        [541, 'ms', '541 ms'],
        [1234, 'ms', '1.2 s'],
        [2000, 'ms', '2 s'],
    ])('writes %s (%s) as %s', (n, unit, expected) => {
        expect(formatValue(n, unit)).toBe(expected);
    });

    it('takes no unit by default', () => {
        expect(formatValue(12)).toBe('12');
    });
});

describe('formatChange', () => {
    it.each([
        [4.4, '+4%'],
        [-12.2, '-12%'],
        [0.2, '±0%'],
    ])('writes %s as %s', (change, expected) => {
        expect(formatChange(change)).toBe(expected);
    });
});
