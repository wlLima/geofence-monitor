import assert from 'node:assert/strict';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';

import type { RawMessage } from '../../src/domain/types.ts';
import { AreaRegistry } from '../../src/geo/area-registry.ts';
import { TelemetryProcessor } from '../../src/processing/telemetry-processor.ts';
import type { MovementRecord, ReportWriter } from '../../src/report/csv-report-writer.ts';
import type { Logger } from '../../src/shared/logger.ts';
import { DeviceStateStore } from '../../src/tracking/device-state-store.ts';

type Level = 'info' | 'warn' | 'error' | 'highlight';
interface LogEntry {
  level: Level;
  message: string;
}

const IN: [number, number] = [-12.9783002, -38.454799];
const OUT: [number, number] = [-12.99, -38.455];
const t0 = Date.parse('2026-12-03T18:00:00Z');

const AREAS_FILE = join(import.meta.dirname, '..', '..', 'config_areas.geojson');
const registry = await AreaRegistry.load(AREAS_FILE);

function msg([lat, lon]: [number, number], time: number, identifier = 'SHP-002'): RawMessage {
  return {
    value: JSON.stringify({
      code: '1928372',
      identifier,
      device_id: 102,
      plate: 'SHP-0002',
      group_name: 'PARCEIROS_SHOPPINGS',
      device_type: 'car',
      group_id: 50,
      latitude: lat,
      longitude: lon,
      type: 'TRACKER',
      date: '2026-12-03T18:23:37.014Z',
    }),
    timestamp: new Date(time),
  };
}

let logs: LogEntry[];
let records: MovementRecord[];
let states: DeviceStateStore;
let logger: Logger;
let report: ReportWriter;
let p: TelemetryProcessor;

beforeEach(() => {
  logs = [];
  records = [];
  states = new DeviceStateStore();
  logger = {
    info: (message) => logs.push({ level: 'info', message }),
    warn: (message) => logs.push({ level: 'warn', message }),
    error: (message, cause) =>
      logs.push({
        level: 'error',
        message: cause instanceof Error ? `${message}: ${cause.message}` : message,
      }),
    highlight: (message) => logs.push({ level: 'highlight', message }),
  };
  report = {
    write: (record) => {
      records.push(record);
      return Promise.resolve();
    },
  };
  p = new TelemetryProcessor({ areas: registry, states, report, logger });
});

test('sequência dentro → dentro → fora → dentro', async () => {
  await p.handle(msg(IN, t0));
  await p.handle(msg(IN, t0 + 60_000));
  await p.handle(msg(OUT, t0 + 300_000));
  await p.handle(msg(IN, t0 + 360_000));
  assert.equal(records.length, 2);
  const [exit, entry] = records;
  assert.ok(exit && entry);
  assert.equal(exit.transition.to, 'OUTSIDE');
  assert.equal(exit.transition.durationMs, 300_000);
  assert.equal(exit.areaName, 'Salvador Shopping');
  assert.equal(entry.transition.to, 'INSIDE');
  assert.equal(entry.transition.durationMs, 60_000);
  assert.equal(logs.filter((l) => l.level === 'highlight').length, 2);
  assert.equal(logs.filter((l) => l.level === 'info').length, 4);
  assert.ok(
    logs.some(
      (l) => l.level === 'highlight' && l.message.includes('SAIDA') && l.message.includes('5m 00s'),
    ),
  );
});

test('formato das linhas de log', async () => {
  await p.handle(msg(IN, t0));
  await p.handle(msg(OUT, t0 + 300_000));
  assert.equal(
    logs[0]?.message,
    'SHP-002 | placa SHP-0002 | (-12.9783002, -38.454799) | DENTRO de Salvador Shopping',
  );
  assert.equal(
    logs.find((l) => l.level === 'highlight')?.message,
    'SAIDA | SHP-002 | Salvador Shopping | permaneceu DENTRO por 5m 00s',
  );
});

test('identifier sem área: warn, sem estado', async () => {
  await p.handle(msg(IN, t0, 'XXX-999'));
  assert.equal(states.size, 0);
  assert.equal(records.length, 0);
  assert.ok(logs.some((l) => l.level === 'warn' && l.message.includes('XXX-999')));
});

test('mensagem inválida: warn com o motivo', async () => {
  await p.handle({ value: '{', timestamp: new Date(t0) });
  assert.ok(logs.some((l) => l.level === 'warn' && l.message.includes('JSON inválido')));
  assert.equal(states.size, 0);
});

test('fora de ordem: warn, sem CSV', async () => {
  await p.handle(msg(IN, t0 + 60_000));
  await p.handle(msg(OUT, t0));
  assert.equal(records.length, 0);
  assert.ok(logs.some((l) => l.level === 'warn'));
  assert.equal(states.get('SHP-002')?.status, 'INSIDE');
});

test('falha no CSV: error com a transição, estado atualizado, handle resolve', async () => {
  report = { write: () => Promise.reject(new Error('disco cheio')) };
  p = new TelemetryProcessor({ areas: registry, states, report, logger });
  await p.handle(msg(IN, t0));
  await p.handle(msg(OUT, t0 + 300_000));
  const failure = logs.find((l) => l.level === 'error');
  assert.ok(failure);
  assert.ok(failure.message.includes('SAIDA') && failure.message.includes('SHP-002'));
  assert.ok(failure.message.includes('disco cheio'));
  assert.equal(states.get('SHP-002')?.status, 'OUTSIDE');
});

test('handle nunca rejeita, mesmo com erro inesperado', async () => {
  p = new TelemetryProcessor({
    areas: {
      find: () => {
        throw new Error('boom');
      },
    },
    states,
    report,
    logger,
  });
  await p.handle(msg(IN, t0));
  assert.ok(logs.some((l) => l.level === 'error' && l.message.includes('boom')));
});
