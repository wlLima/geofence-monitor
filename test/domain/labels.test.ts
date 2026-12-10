import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movementLabel, statusLabel } from '../../src/domain/labels.ts';

test('statusLabel', () => {
  assert.equal(statusLabel('INSIDE'), 'DENTRO');
  assert.equal(statusLabel('OUTSIDE'), 'FORA');
});

test('movementLabel', () => {
  assert.equal(movementLabel('INSIDE'), 'ENTRADA');
  assert.equal(movementLabel('OUTSIDE'), 'SAIDA');
});
