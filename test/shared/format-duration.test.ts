import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDuration } from '../../src/shared/format-duration.ts';

test('0 → "0s"', () => {
  assert.equal(formatDuration(0), '0s');
});
test('59_999 → "59s"', () => {
  assert.equal(formatDuration(59_999), '59s');
});
test('125_000 → "2m 05s"', () => {
  assert.equal(formatDuration(125_000), '2m 05s');
});
test('300_000 → "5m 00s"', () => {
  assert.equal(formatDuration(300_000), '5m 00s');
});
test('3_723_000 → "1h 02m 03s"', () => {
  assert.equal(formatDuration(3_723_000), '1h 02m 03s');
});
test('90_061_000 → "1d 01h 01m 01s"', () => {
  assert.equal(formatDuration(90_061_000), '1d 01h 01m 01s');
});
