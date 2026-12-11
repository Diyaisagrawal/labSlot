import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBookingWindow, hoursFrom } from '../src/utils/bookingRules.js';
import { addDays, isValidDate, nowInZone } from '../src/utils/time.js';

const now = { date: '2026-12-11', hour: 11 };
const check = (date, startHour, duration = 1) => checkBookingWindow({ date, startHour, duration }, now);

test('accepts a future slot inside opening hours', () => {
  assert.equal(check('2026-12-11', 12), null);
  assert.equal(check('2026-12-12', 9, 3), null);
});

test('rejects slots outside opening hours', () => {
  assert.match(check('2026-12-12', 8), /between/);
  assert.match(check('2026-12-12', 17, 2), /between/);
});

test('rejects past and already-started slots', () => {
  assert.match(check('2026-12-10', 12), /passed/);
  assert.match(check('2026-12-11', 11), /passed/);
});

test('enforces the advance-booking limit', () => {
  assert.equal(check(addDays(now.date, 14), 10), null);
  assert.match(check(addDays(now.date, 15), 10), /ahead/);
});

test('date helpers', () => {
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('2028-02-29'), true);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(hoursFrom(10, 3), [10, 11, 12]);
  // 20:00 UTC is already the next day in India
  assert.deepEqual(nowInZone('Asia/Kolkata', new Date('2026-12-11T20:00:00Z')), {
    date: '2026-12-12',
    hour: 1,
  });
});
