import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DeviceState } from '../../src/domain/types.ts';
import { DeviceStateStore } from '../../src/tracking/device-state-store.ts';

const t0 = new Date('2026-01-01T10:00:00Z');

test('store guarda e devolve por identifier', () => {
  const store = new DeviceStateStore();
  const state: DeviceState = { status: 'INSIDE', since: t0 };
  assert.equal(store.size, 0);
  assert.equal(store.get('SHP-002'), undefined);
  store.set('SHP-002', state);
  assert.equal(store.size, 1);
  assert.deepEqual(store.get('SHP-002'), state);
  assert.equal(store.get('SHP-999'), undefined);
});

test('set sobrescreve o estado do mesmo identifier', () => {
  const store = new DeviceStateStore();
  store.set('SHP-002', { status: 'INSIDE', since: t0 });
  store.set('SHP-002', { status: 'OUTSIDE', since: t0 });
  assert.equal(store.size, 1);
  assert.equal(store.get('SHP-002')?.status, 'OUTSIDE');
});
