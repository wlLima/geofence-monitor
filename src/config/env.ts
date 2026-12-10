import { readFileSync } from 'node:fs';
import path from 'node:path';

export interface KafkaTlsConfig {
  ca: string;
  cert: string;
  key: string;
}

export interface KafkaConfig {
  brokers: string[];
  topic: string;
  groupId: string;
  clientId: string;
  fromBeginning: boolean;
  tls?: KafkaTlsConfig;
}

export interface AppConfig {
  kafka: KafkaConfig;
  areasPath: string;
  outputCsvPath: string;
}

export class ConfigError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(problems.join('\n'));
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

type Env = Record<string, string | undefined>;

function readEnv(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

type FileReader = (filePath: string, description: string) => string | undefined;

function readGroupId(
  env: Env,
  readFileOrReport: FileReader,
  cwd: string,
  problems: string[],
): string {
  const groupId = readEnv(env, 'KAFKA_GROUP_ID');
  if (groupId !== undefined) return groupId;

  const groupFile = readEnv(env, 'KAFKA_GROUP_ID_FILE');
  if (groupFile === undefined) {
    problems.push('variável obrigatória ausente: defina KAFKA_GROUP_ID ou KAFKA_GROUP_ID_FILE');
    return '';
  }

  const content = readFileOrReport(groupFile, 'o arquivo do grupo')?.trim();
  if (content === '') {
    problems.push(
      `o arquivo do grupo está vazio: ${path.resolve(cwd, groupFile)} (KAFKA_GROUP_ID_FILE)`,
    );
  }
  return content ?? '';
}

function parseBoolean(env: Env, name: string, defaultValue: boolean, problems: string[]): boolean {
  const raw = readEnv(env, name)?.toLowerCase();
  if (raw === undefined) return defaultValue;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  problems.push(`${name} deve ser "true" ou "false"`);
  return defaultValue;
}

const CERT_VARS = ['CERT_CA_PATH', 'CERT_CLIENT_PATH', 'CERT_KEY_PATH'] as const;

function readTlsConfig(
  env: Env,
  readFileOrReport: FileReader,
  problems: string[],
): KafkaTlsConfig | undefined {
  const [caPath, certPath, keyPath] = CERT_VARS.map((name) => readEnv(env, name));
  if (caPath === undefined && certPath === undefined && keyPath === undefined) return undefined;

  if (caPath === undefined || certPath === undefined || keyPath === undefined) {
    problems.push(
      `preencha os três caminhos de certificado juntos (${CERT_VARS.join(', ')}) ou nenhum`,
    );
    return undefined;
  }

  const readCertificate = (filePath: string): string =>
    readFileOrReport(filePath, 'o certificado') ?? '';
  return {
    ca: readCertificate(caPath),
    cert: readCertificate(certPath),
    key: readCertificate(keyPath),
  };
}

export function loadConfig(
  env: Env,
  readTextFile: (absolutePath: string) => string = (filePath) => readFileSync(filePath, 'utf8'),
  cwd: string = process.cwd(),
): AppConfig {
  const problems: string[] = [];

  const readFileOrReport: FileReader = (filePath, description) => {
    const absolute = path.resolve(cwd, filePath);
    try {
      return readTextFile(absolute);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      problems.push(`não foi possível ler ${description} ${absolute}: ${reason}`);
      return undefined;
    }
  };

  const broker = readEnv(env, 'KAFKA_BROKER');
  if (broker === undefined) problems.push('variável obrigatória ausente: KAFKA_BROKER');
  const brokers = (broker ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');

  const groupId = readGroupId(env, readFileOrReport, cwd, problems);
  const topic = readEnv(env, 'KAFKA_TOPIC') ?? 'new-location-received';
  const clientId = readEnv(env, 'KAFKA_CLIENT_ID') ?? 'geofence-monitor';
  const fromBeginning = parseBoolean(env, 'KAFKA_FROM_BEGINNING', false, problems);
  const tls = readTlsConfig(env, readFileOrReport, problems);

  const areasPath = path.resolve(cwd, readEnv(env, 'AREAS_PATH') ?? 'config_areas.geojson');
  const outputCsvPath = path.resolve(cwd, readEnv(env, 'OUTPUT_CSV_PATH') ?? 'movimentacoes.csv');

  if (problems.length > 0) throw new ConfigError(problems);

  const kafka: KafkaConfig = { brokers, topic, groupId, clientId, fromBeginning };
  if (tls !== undefined) kafka.tls = tls;
  return { kafka, areasPath, outputCsvPath };
}
