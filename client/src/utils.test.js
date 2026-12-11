import { expect, test } from 'vitest';
import { addDays, nextSelection } from './utils.js';

test('selection stays one continuous block', () => {
  expect(nextSelection([], 10, 3)).toEqual([10]);
  expect(nextSelection([10], 11, 3)).toEqual([10, 11]);
  expect(nextSelection([10], 9, 3)).toEqual([9, 10]);
  expect(nextSelection([10], 14, 3)).toEqual([14]);
  expect(nextSelection([9, 10, 11], 12, 3)).toEqual([12]);
  expect(nextSelection([9, 10, 11], 9, 3)).toEqual([10, 11]);
  expect(nextSelection([9, 10, 11], 10, 3)).toEqual([10]);
});

test('addDays crosses year ends', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});
