import { appendFile, stat } from 'node:fs/promises';
import { movementLabel, statusLabel } from '../domain/labels.ts';
import type { Telemetry, Transition } from '../domain/types.ts';
import { formatDuration } from '../shared/format-duration.ts';

export interface MovementRecord {
  transition: Transition;
  telemetry: Telemetry;
  areaName: string;
}

export interface ReportWriter {
  write(record: MovementRecord): Promise<void>;
}

export const CSV_HEADER: readonly string[] = [
  'data_hora_evento',
  'identifier',
  'area_name',
  'device_id',
  'plate',
  'movimento',
  'estado_anterior',
  'estado_atual',
  'inicio_estado_anterior',
  'duracao_segundos',
  'duracao_formatada',
  'latitude',
  'longitude',
];

function escapeField(value: string | number | null): string {
  if (value === null) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Uma linha CSV (RFC 4180) sem quebra de linha final. */
export function toCsvRow(record: MovementRecord): string {
  const { transition, telemetry } = record;
  return [
    transition.endedAt.toISOString(),
    transition.identifier,
    record.areaName,
    telemetry.deviceId,
    telemetry.plate,
    movementLabel(transition.to),
    statusLabel(transition.from),
    statusLabel(transition.to),
    transition.startedAt.toISOString(),
    Math.floor(transition.durationMs / 1000),
    formatDuration(transition.durationMs),
    telemetry.latitude,
    telemetry.longitude,
  ]
    .map(escapeField)
    .join(',');
}

/** Grava uma linha por vez: o consumidor aguarda cada gravação antes da próxima mensagem. */
export class CsvReportWriter implements ReportWriter {
  private readonly filePath: string;
  private headerChecked = false;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  async write(record: MovementRecord): Promise<void> {
    const line = `${toCsvRow(record)}\n`;
    const prefix = (await this.shouldWriteHeader()) ? `${CSV_HEADER.join(',')}\n` : '';
    await appendFile(this.filePath, prefix + line, 'utf8');
    this.headerChecked = true;
  }

  private async shouldWriteHeader(): Promise<boolean> {
    if (this.headerChecked) return false;
    try {
      return (await stat(this.filePath)).size === 0;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true;
      throw error;
    }
  }
}
