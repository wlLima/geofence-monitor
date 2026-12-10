import { movementLabel, statusLabel } from '../domain/labels.ts';
import type { RawMessage, Transition } from '../domain/types.ts';
import type { AreaRegistry } from '../geo/area-registry.ts';
import { containsPoint } from '../geo/point-in-polygon.ts';
import type { ReportWriter } from '../report/csv-report-writer.ts';
import { formatDuration } from '../shared/format-duration.ts';
import type { Logger } from '../shared/logger.ts';
import { parseTelemetry } from '../telemetry/parse-telemetry.ts';
import { detectTransition } from '../tracking/detect-transition.ts';
import type { DeviceStateStore } from '../tracking/device-state-store.ts';

export interface ProcessorDeps {
  areas: Pick<AreaRegistry, 'find'>;
  states: DeviceStateStore;
  report: ReportWriter;
  logger: Logger;
}

function describeTransition(transition: Transition, areaName: string): string {
  const movement = movementLabel(transition.to);
  const previous = statusLabel(transition.from);
  return `${movement} | ${transition.identifier} | ${areaName} | permaneceu ${previous} por ${formatDuration(transition.durationMs)}`;
}

export class TelemetryProcessor {
  private readonly deps: ProcessorDeps;

  constructor(deps: ProcessorDeps) {
    this.deps = deps;
  }

  /** Nunca rejeita: qualquer falha é logada. */
  async handle(message: RawMessage): Promise<void> {
    try {
      await this.process(message);
    } catch (error) {
      this.deps.logger.error('falha ao processar mensagem', error);
    }
  }

  private async process(message: RawMessage): Promise<void> {
    const { areas, states, report, logger } = this.deps;

    const parsed = parseTelemetry(message.value);
    if (!parsed.ok) {
      logger.warn(`mensagem descartada: ${parsed.error}`);
      return;
    }
    const telemetry = parsed.value;
    const { identifier } = telemetry;

    const area = areas.find(identifier);
    if (area === undefined) {
      logger.warn(`identifier sem área configurada: ${identifier}`);
      return;
    }

    const status = containsPoint(area, [telemetry.longitude, telemetry.latitude])
      ? 'INSIDE'
      : 'OUTSIDE';
    logger.info(
      `${identifier} | placa ${telemetry.plate ?? '-'} | (${String(telemetry.latitude)}, ${String(telemetry.longitude)}) | ${statusLabel(status)} de ${area.name}`,
    );

    const result = detectTransition(identifier, states.get(identifier), status, message.timestamp);
    if (result.kind === 'OUT_OF_ORDER') {
      logger.warn(
        `${identifier}: mensagem fora de ordem (${message.timestamp.toISOString()}) ignorada`,
      );
      return;
    }

    // Estado salvo antes do CSV: uma falha de gravação não pode perder a transição.
    states.set(identifier, result.next);
    if (result.kind !== 'TRANSITION') return;

    const text = describeTransition(result.transition, area.name);
    logger.highlight(text);
    try {
      await report.write({ transition: result.transition, telemetry, areaName: area.name });
    } catch (error) {
      logger.error(`falha ao gravar CSV (${text})`, error);
    }
  }
}
