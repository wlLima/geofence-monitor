import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AreaConfigError, AreaRegistry } from '../../src/geo/area-registry.ts';

const AREAS_FILE = join(import.meta.dirname, '..', '..', 'config_areas.geojson');

const ring = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
  [0, 0],
];

function feature(
  properties: unknown = { identifier: 'A-1', area_name: 'Area Um' },
  coordinates: unknown = [ring],
  type = 'Polygon',
): unknown {
  return { type: 'Feature', properties, geometry: { type, coordinates } };
}

function collection(...features: unknown[]): unknown {
  return { type: 'FeatureCollection', features };
}

function rejects(data: unknown, message?: RegExp): void {
  assert.throws(
    () => AreaRegistry.fromGeoJson(data),
    (err: unknown) => {
      assert.ok(err instanceof AreaConfigError);
      if (message) assert.match(err.message, message);
      return true;
    },
  );
}

test('carrega o arquivo real com 8 áreas', async () => {
  const r = await AreaRegistry.load(AREAS_FILE);
  assert.equal(r.size, 8);
  assert.equal(r.find('SHP-002')?.name, 'Salvador Shopping');
  assert.deepEqual(r.find('SHP-002')?.bbox, [-38.460922, -12.984551, -38.449826, -12.97553]);
});

test('identifier desconhecido retorna undefined', () => {
  const r = AreaRegistry.fromGeoJson(collection(feature()));
  assert.equal(r.find('X'), undefined);
  assert.equal(r.find('A-1')?.name, 'Area Um');
});

test('rejeita o que não é FeatureCollection', () => {
  rejects(null);
  rejects({ type: 'Feature' });
  rejects({ type: 'FeatureCollection', features: 'x' });
});

test('rejeita geometria que não é Polygon', () => {
  rejects(
    collection(feature(), feature({ identifier: 'B' }, [[ring]], 'MultiPolygon')),
    /feature\[1\]/,
  );
});

test('rejeita feature sem identifier', () => {
  rejects(collection(feature({ area_name: 'x' })), /feature\[0\]/);
  rejects(collection(feature({ identifier: '' })), /feature\[0\]/);
  rejects(collection(feature(null)), /feature\[0\]/);
});

test('rejeita identifier duplicado', () => {
  rejects(collection(feature(), feature()), /feature\[1\]/);
});

test('rejeita anel não fechado', () => {
  rejects(collection(feature(undefined, [ring.slice(0, 4)])), /feature\[0\]/);
});

test('rejeita anel com menos de 4 posições', () => {
  rejects(
    collection(
      feature(undefined, [
        [
          [0, 0],
          [1, 1],
          [0, 0],
        ],
      ]),
    ),
    /feature\[0\]/,
  );
});

test('rejeita coordenada não numérica', () => {
  const bad = [
    [0, 0],
    [1, 0],
    ['1', 1],
    [0, 0],
  ];
  rejects(collection(feature(undefined, [bad])), /feature\[0\]/);
  const nan = [
    [0, 0],
    [1, 0],
    [Number.NaN, 1],
    [0, 0],
  ];
  rejects(collection(feature(undefined, [nan])), /feature\[0\]/);
});

test('usa identifier como nome quando area_name falta', () => {
  const r = AreaRegistry.fromGeoJson(collection(feature({ identifier: 'Z-9' })));
  assert.equal(r.find('Z-9')?.name, 'Z-9');
});

test('load com JSON inválido lança AreaConfigError citando o caminho', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'areas-'));
  try {
    const file = join(dir, 'ruim.geojson');
    await writeFile(file, '{ nao eh json');
    await assert.rejects(AreaRegistry.load(file), (err: unknown) => {
      assert.ok(err instanceof AreaConfigError);
      assert.ok(err.message.includes(file));
      return true;
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('FeatureCollection vazia é rejeitada', () => {
  rejects(collection(), /nenhuma área/);
});
