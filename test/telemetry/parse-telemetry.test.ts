import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Telemetry } from '../../src/domain/types.ts';
import { parseTelemetry } from '../../src/telemetry/parse-telemetry.ts';

const pdfExample = {
  code: '1928372',
  identifier: 'SHP-002',
  device_id: 102,
  plate: 'SHP-0002',
  group_name: 'PARCEIROS_SHOPPINGS',
  device_type: 'car',
  group_id: 50,
  latitude: -12.9783002,
  longitude: -38.454799,
  type: 'TRACKER',
  date: '2026-12-03T18:23:37.014Z',
};

const base = { identifier: 'SHP-002', latitude: -12.9783002, longitude: -38.454799 };

function failure(payload: unknown): string {
  const r = parseTelemetry(JSON.stringify(payload));
  if (r.ok) assert.fail('esperava falha');
  return r.error;
}

function success(raw: string): Telemetry {
  const r = parseTelemetry(raw);
  if (!r.ok) assert.fail(r.error);
  return r.value;
}

test('payload do PDF', () => {
  assert.deepEqual(success(JSON.stringify(pdfExample)), {
    identifier: 'SHP-002',
    latitude: -12.9783002,
    longitude: -38.454799,
    deviceId: 102,
    plate: 'SHP-0002',
  });
});

test('mensagem real observada no tópico', () => {
  const raw =
    '{"code":"1928372","identifier":"SHP-002","device_id":102,"plate":"SHP-0002","group_name":"PARCEIROS_SHOPPINGS","device_type":"car","group_id":50,"latitude":-12.978307767296323,"longitude":-38.45479941570469,"type":"TRACKER","date":"2026-12-03T18:23:37.014Z"}';
  assert.deepEqual(success(raw), {
    identifier: 'SHP-002',
    latitude: -12.978307767296323,
    longitude: -38.45479941570469,
    deviceId: 102,
    plate: 'SHP-0002',
  });
});

test('números em string e campos extras são aceitos', () => {
  const v = success(
    JSON.stringify({ ...base, latitude: '-12.9783002', longitude: '-38.454799', speed: 40 }),
  );
  assert.equal(v.latitude, -12.9783002);
  assert.equal(v.longitude, -38.454799);
});

test('opcionais ausentes viram null', () => {
  assert.deepEqual(success(JSON.stringify(base)), {
    ...base,
    deviceId: null,
    plate: null,
  });
});

test('JSON inválido', () => {
  assert.deepEqual(parseTelemetry('{'), { ok: false, error: 'JSON inválido' });
});

test('payload que não é objeto', () => {
  assert.equal(parseTelemetry('[]').ok, false);
  assert.equal(parseTelemetry('42').ok, false);
  assert.equal(parseTelemetry('null').ok, false);
});

test('identifier ausente ou vazio', () => {
  assert.match(failure({ latitude: 1, longitude: 1 }), /identifier/);
  assert.match(failure({ ...base, identifier: '' }), /identifier/);
  assert.match(failure({ ...base, identifier: 7 }), /identifier/);
});

test('latitude fora de [-90, 90]', () => {
  assert.match(failure({ ...base, latitude: 91 }), /latitude/);
});

test('longitude fora de [-180, 180]', () => {
  assert.match(failure({ ...base, longitude: -181 }), /longitude/);
});

test('coordenada não numérica', () => {
  for (const bad of ['abc', null, '']) {
    assert.match(failure({ ...base, latitude: bad }), /latitude/);
    assert.match(failure({ ...base, longitude: bad }), /longitude/);
  }
});
