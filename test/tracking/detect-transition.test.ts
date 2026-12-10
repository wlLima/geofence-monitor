import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DeviceState } from '../../src/domain/types.ts';
import { detectTransition } from '../../src/tracking/detect-transition.ts';

const t0 = new Date('2026-01-01T10:00:00Z');
const after = (ms: number): Date => new Date(t0.getTime() + ms);

test('primeira leitura é INITIAL', () => {
  const r = detectTransition('SHP-002', undefined, 'INSIDE', t0);
  assert.equal(r.kind, 'INITIAL');
  assert.deepEqual(r.next, { status: 'INSIDE', since: t0 });
});

test('mesmo estado é UNCHANGED e preserva since', () => {
  const prev: DeviceState = { status: 'INSIDE', since: t0 };
  const t1 = after(60_000);
  const r = detectTransition('SHP-002', prev, 'INSIDE', t1);
  assert.equal(r.kind, 'UNCHANGED');
  assert.equal(r.next, prev);
});

test('INSIDE → OUTSIDE gera transição com duração', () => {
  const prev: DeviceState = { status: 'INSIDE', since: t0 };
  const t1 = after(300_000);
  const r = detectTransition('SHP-002', prev, 'OUTSIDE', t1);
  assert.equal(r.kind, 'TRANSITION');
  assert.deepEqual(r.transition, {
    identifier: 'SHP-002',
    from: 'INSIDE',
    to: 'OUTSIDE',
    startedAt: t0,
    endedAt: t1,
    durationMs: 300_000,
  });
  assert.deepEqual(r.next, { status: 'OUTSIDE', since: t1 });
});

test('OUTSIDE → INSIDE gera transição', () => {
  const prev: DeviceState = { status: 'OUTSIDE', since: t0 };
  const t1 = after(120_000);
  const r = detectTransition('SHP-003', prev, 'INSIDE', t1);
  assert.equal(r.kind, 'TRANSITION');
  assert.equal(r.transition.from, 'OUTSIDE');
  assert.equal(r.transition.to, 'INSIDE');
  assert.equal(r.transition.durationMs, 120_000);
  assert.deepEqual(r.next, { status: 'INSIDE', since: t1 });
});

test('evento anterior a since é OUT_OF_ORDER e não muda o estado', () => {
  const prev: DeviceState = { status: 'INSIDE', since: after(60_000) };
  const snapshot = structuredClone(prev);
  const r = detectTransition('SHP-002', prev, 'OUTSIDE', t0);
  assert.equal(r.kind, 'OUT_OF_ORDER');
  assert.deepEqual(r.next, prev);
  assert.deepEqual(prev, snapshot);
});

test('mesmo timestamp de since não é fora de ordem', () => {
  const prev: DeviceState = { status: 'INSIDE', since: t0 };
  const r = detectTransition('SHP-002', prev, 'OUTSIDE', t0);
  assert.equal(r.kind, 'TRANSITION');
  assert.equal(r.transition.durationMs, 0);
});

test('não muta o estado anterior', () => {
  const prev: DeviceState = { status: 'INSIDE', since: t0 };
  const snapshot = structuredClone(prev);
  detectTransition('SHP-002', prev, 'INSIDE', after(1_000));
  detectTransition('SHP-002', prev, 'OUTSIDE', after(2_000));
  assert.deepEqual(prev, snapshot);
});
