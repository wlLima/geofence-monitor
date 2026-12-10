import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import {
  CSV_HEADER,
  CsvReportWriter,
  toCsvRow,
  type MovementRecord,
} from '../../src/report/csv-report-writer.ts';

const HEADER_LINE = CSV_HEADER.join(',');

function makeRecord(overrides: Partial<MovementRecord['telemetry']> = {}): MovementRecord {
  return {
    transition: {
      identifier: 'SHP-002',
      from: 'INSIDE',
      to: 'OUTSIDE',
      startedAt: new Date('2026-01-01T10:00:00Z'),
      endedAt: new Date('2026-01-01T10:05:00Z'),
      durationMs: 300_000,
    },
    telemetry: {
      identifier: 'SHP-002',
      latitude: -12.99,
      longitude: -38.455,
      deviceId: 102,
      plate: 'SHP-0002',
      ...overrides,
    },
    areaName: 'Salvador Shopping',
  };
}

let dir: string;
let counter = 0;
before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csv-writer-'));
});
after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
const newPath = (): string => path.join(dir, `out-${String(counter++)}.csv`);

test('CSV_HEADER na ordem definida', () => {
  assert.equal(
    HEADER_LINE,
    'data_hora_evento,identifier,area_name,device_id,plate,movimento,estado_anterior,estado_atual,' +
      'inicio_estado_anterior,duracao_segundos,duracao_formatada,latitude,longitude',
  );
});

test('toCsvRow de uma saída', () => {
  assert.equal(
    toCsvRow(makeRecord()),
    '2026-01-01T10:05:00.000Z,SHP-002,Salvador Shopping,102,SHP-0002,SAIDA,DENTRO,FORA,' +
      '2026-01-01T10:00:00.000Z,300,5m 00s,-12.99,-38.455',
  );
});

test('toCsvRow de uma entrada', () => {
  const rec = makeRecord();
  rec.transition.from = 'OUTSIDE';
  rec.transition.to = 'INSIDE';
  const cols = toCsvRow(rec).split(',');
  assert.deepEqual(cols.slice(5, 8), ['ENTRADA', 'FORA', 'DENTRO']);
});

test('escapa vírgula e aspas (RFC 4180)', () => {
  const row = toCsvRow(makeRecord({ plate: 'A,"B"' }));
  assert.ok(row.includes(',"A,""B""",'));
});

test('escapa quebras de linha', () => {
  const row = toCsvRow(makeRecord({ plate: 'A\nB' }));
  assert.ok(row.includes(',"A\nB",'));
});

test('campos null viram vazio', () => {
  const cols = toCsvRow(makeRecord({ deviceId: null })).split(',');
  assert.equal(cols[3], '');
  assert.equal(cols[4], 'SHP-0002');
});

test('cabeçalho uma única vez em várias escritas', async () => {
  const file = newPath();
  const w = new CsvReportWriter(file);
  await w.write(makeRecord());
  await w.write(makeRecord());
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  assert.equal(lines[0], HEADER_LINE);
  assert.equal(lines.filter((l) => l === HEADER_LINE).length, 1);
  assert.equal(lines.length, 4);
  assert.equal(lines[3], '');
});

test('não escreve cabeçalho em arquivo existente não vazio', async () => {
  const file = newPath();
  fs.writeFileSync(file, 'existente\n');
  await new CsvReportWriter(file).write(makeRecord());
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  assert.equal(lines[0], 'existente');
  assert.ok(!lines.includes(HEADER_LINE));
  assert.equal(lines.length, 3);
});

test('escreve cabeçalho em arquivo existente vazio', async () => {
  const file = newPath();
  fs.writeFileSync(file, '');
  await new CsvReportWriter(file).write(makeRecord());
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  assert.equal(lines[0], HEADER_LINE);
  assert.equal(lines.length, 3);
});

test('write rejeita quando o arquivo não pode ser escrito, e escritas seguintes funcionam', async () => {
  const bad = new CsvReportWriter(path.join(dir, 'inexistente', 'x.csv'));
  await assert.rejects(bad.write(makeRecord()));
  const file = newPath();
  const good = new CsvReportWriter(file);
  await good.write(makeRecord());
  assert.equal(fs.readFileSync(file, 'utf8').split('\n')[0], HEADER_LINE);
});
