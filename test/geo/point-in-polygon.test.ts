import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeBBox,
  containsPoint,
  isOnSegment,
  locateInRing,
} from '../../src/geo/point-in-polygon.ts';
import type { Position } from '../../src/domain/types.ts';

const outer: Position[] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
  [0, 0],
];
const hole: Position[] = [
  [4, 4],
  [6, 4],
  [6, 6],
  [4, 6],
  [4, 4],
];
const area = { rings: [outer, hole], bbox: computeBBox(outer) };

const shp001Ring: Position[] = [
  [-38.466682, -12.987768],
  [-38.455036, -12.987768],
  [-38.455036, -12.978328],
  [-38.466682, -12.978328],
  [-38.466682, -12.987768],
];
const shp002Ring: Position[] = [
  [-38.460922, -12.984551],
  [-38.449826, -12.984551],
  [-38.449826, -12.97553],
  [-38.460922, -12.97553],
  [-38.460922, -12.984551],
];
const shp001 = { rings: [shp001Ring], bbox: computeBBox(shp001Ring) };
const shp002 = { rings: [shp002Ring], bbox: computeBBox(shp002Ring) };

test('ponto interno', () => {
  assert.equal(containsPoint(area, [3, 3]), true);
});
test('ponto externo', () => {
  assert.equal(containsPoint(area, [11, 5]), false);
});
test('ponto fora do bbox retorna false', () => {
  assert.equal(containsPoint(area, [-1, -1]), false);
});
test('borda do contorno conta como dentro', () => {
  assert.equal(containsPoint(area, [10, 5]), true);
});
test('vértice conta como dentro', () => {
  assert.equal(containsPoint(area, [0, 0]), true);
});
test('dentro do buraco é fora', () => {
  assert.equal(containsPoint(area, [5, 5]), false);
});
test('borda do buraco conta como dentro', () => {
  assert.equal(containsPoint(area, [5, 4]), true);
});
test('locateInRing distingue BOUNDARY', () => {
  assert.equal(locateInRing(outer, [5, 0]), 'BOUNDARY');
});
test('computeBBox', () => {
  assert.deepEqual(computeBBox(outer), [0, 0, 10, 10]);
});

test('ponto do PDF está dentro de SHP-002', () => {
  assert.equal(containsPoint(shp002, [-38.454799, -12.9783002]), true);
});
test('ponto do PDF está fora de SHP-001', () => {
  assert.equal(containsPoint(shp001, [-38.454799, -12.9783002]), false);
});
test('ordem lat/lon trocada não é aceita por engano', () => {
  assert.equal(containsPoint(shp002, [-12.9783002, -38.454799]), false);
});

test('isOnSegment: sobre o segmento, fora da caixa e fora da reta', () => {
  assert.equal(isOnSegment([1, 1], [0, 0], [2, 2]), true);
  assert.equal(isOnSegment([3, 3], [0, 0], [2, 2]), false);
  assert.equal(isOnSegment([1, 1.5], [0, 0], [2, 2]), false);
});
