import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ConfigError, loadConfig } from '../../src/config/env.ts';

const fakeRead = (p: string): string => `conteudo:${p}`;
const base = { KAFKA_BROKER: 'h:443', KAFKA_GROUP_ID: 'g' };

function problemsOf(env: Record<string, string | undefined>, read = fakeRead): string[] {
  try {
    loadConfig(env, read, '/proj');
  } catch (e) {
    if (e instanceof ConfigError) return e.problems;
    throw e;
  }
  assert.fail('esperava ConfigError');
}

test('aplica padrões quando só as obrigatórias existem', () => {
  const c = loadConfig(base, fakeRead, '/proj');
  assert.deepEqual(c.kafka.brokers, ['h:443']);
  assert.equal(c.kafka.topic, 'new-location-received');
  assert.equal(c.kafka.groupId, 'g');
  assert.equal(c.kafka.clientId, 'geofence-monitor');
  assert.equal(c.kafka.fromBeginning, false);
  assert.equal('tls' in c.kafka, false);
  assert.equal(c.areasPath, path.resolve('/proj', 'config_areas.geojson'));
  assert.equal(c.outputCsvPath, path.resolve('/proj', 'movimentacoes.csv'));
});

test('lista todas as obrigatórias ausentes de uma vez', () => {
  assert.throws(
    () => loadConfig({}, fakeRead, '/proj'),
    (e: unknown) =>
      e instanceof ConfigError &&
      e.problems.length === 2 &&
      e.problems.some((p) => p.includes('KAFKA_BROKER')) &&
      e.problems.some((p) => p.includes('KAFKA_GROUP_ID')),
  );
});

test('separa vários brokers e remove espaços', () => {
  const c = loadConfig({ ...base, KAFKA_BROKER: ' a:1 , b:2 ' }, fakeRead, '/proj');
  assert.deepEqual(c.kafka.brokers, ['a:1', 'b:2']);
});

test('lê os três certificados quando preenchidos', () => {
  const c = loadConfig(
    {
      ...base,
      CERT_CA_PATH: 'certs/ca.crt',
      CERT_CLIENT_PATH: 'certs/user.crt',
      CERT_KEY_PATH: 'certs/user.key',
    },
    fakeRead,
    '/proj',
  );
  assert.ok(c.kafka.tls);
  assert.equal(c.kafka.tls.ca, 'conteudo:' + path.resolve('/proj', 'certs/ca.crt'));
  assert.equal(c.kafka.tls.cert, 'conteudo:' + path.resolve('/proj', 'certs/user.crt'));
  assert.equal(c.kafka.tls.key, 'conteudo:' + path.resolve('/proj', 'certs/user.key'));
});

test('erro quando só parte dos certificados está preenchida', () => {
  const problems = problemsOf({ ...base, CERT_CA_PATH: 'certs/ca.crt' });
  assert.ok(problems.some((p) => p.includes('CERT_')));
});

test('erro quando KAFKA_FROM_BEGINNING não é true/false', () => {
  const problems = problemsOf({ ...base, KAFKA_FROM_BEGINNING: 'yes' });
  assert.ok(problems.some((p) => p.includes('KAFKA_FROM_BEGINNING')));
});

test('aceita KAFKA_FROM_BEGINNING true sem diferenciar maiúsculas', () => {
  const c = loadConfig({ ...base, KAFKA_FROM_BEGINNING: 'TRUE' }, fakeRead, '/proj');
  assert.equal(c.kafka.fromBeginning, true);
});

test('erro legível quando o arquivo de certificado não existe', () => {
  const failing = (p: string): string => {
    throw new Error(`ENOENT: ${p}`);
  };
  const problems = problemsOf(
    {
      ...base,
      CERT_CA_PATH: 'certs/ca.crt',
      CERT_CLIENT_PATH: 'certs/user.crt',
      CERT_KEY_PATH: 'certs/user.key',
    },
    failing,
  );
  assert.ok(problems.some((p) => p.includes(path.resolve('/proj', 'certs/ca.crt'))));
});

test('trata string vazia como ausente', () => {
  const problems = problemsOf({ KAFKA_BROKER: 'h:443', KAFKA_GROUP_ID: '' });
  assert.equal(problems.length, 1);
  assert.ok(problems[0]?.includes('KAFKA_GROUP_ID'));
});

test('lê o grupo de KAFKA_GROUP_ID_FILE com espaços removidos', () => {
  const read = (p: string): string => (p.endsWith('g.txt') ? '  grupo-x\n' : '');
  const c = loadConfig(
    { KAFKA_BROKER: 'h:443', KAFKA_GROUP_ID_FILE: 'certs/g.txt' },
    read,
    '/proj',
  );
  assert.equal(c.kafka.groupId, 'grupo-x');
});

test('KAFKA_GROUP_ID direto vence o arquivo e não o lê', () => {
  const read = (): string => {
    throw new Error('não deveria ler');
  };
  const c = loadConfig({ ...base, KAFKA_GROUP_ID_FILE: 'certs/g.txt' }, read, '/proj');
  assert.equal(c.kafka.groupId, 'g');
});

test('erro citando o caminho quando o arquivo do grupo não pode ser lido', () => {
  const failing = (p: string): string => {
    throw new Error(`ENOENT: ${p}`);
  };
  const problems = problemsOf(
    { KAFKA_BROKER: 'h:443', KAFKA_GROUP_ID_FILE: 'certs/g.txt' },
    failing,
  );
  assert.equal(problems.length, 1);
  assert.ok(problems[0]?.includes(path.resolve('/proj', 'certs/g.txt')));
});

test('erro citando o caminho quando o arquivo do grupo está vazio', () => {
  const problems = problemsOf(
    { KAFKA_BROKER: 'h:443', KAFKA_GROUP_ID_FILE: 'certs/g.txt' },
    () => ' \n',
  );
  assert.equal(problems.length, 1);
  assert.ok(problems[0]?.includes(path.resolve('/proj', 'certs/g.txt')));
});

test('erro menciona KAFKA_GROUP_ID e KAFKA_GROUP_ID_FILE quando nenhum está definido', () => {
  const problems = problemsOf({ KAFKA_BROKER: 'h:443' });
  assert.equal(problems.length, 1);
  assert.ok(problems[0]?.includes('KAFKA_GROUP_ID '));
  assert.ok(problems[0]?.includes('KAFKA_GROUP_ID_FILE'));
});
