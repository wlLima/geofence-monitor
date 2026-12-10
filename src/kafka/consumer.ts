import { Kafka, logLevel } from 'kafkajs';
import type { LogEntry } from 'kafkajs';
import type { KafkaConfig } from '../config/env.ts';
import type { RawMessage } from '../domain/types.ts';
import { safeStringify } from '../shared/logger.ts';
import type { Logger } from '../shared/logger.ts';

export type MessageHandler = (message: RawMessage) => Promise<void>;

export interface TelemetryConsumer {
  start(handler: MessageHandler): Promise<void>;
  stop(): Promise<void>;
}

/** Extras do log do kafkajs sem campos já tratados e sem identificadores do grupo (sigilosos). */
const OMITTED_LOG_FIELDS = new Set([
  'message',
  'timestamp',
  'logger',
  'stack',
  'groupId',
  'memberId',
]);

export function formatKafkaExtras(log: Record<string, unknown>): string {
  const extra = Object.fromEntries(
    Object.entries(log).filter(([key]) => !OMITTED_LOG_FIELDS.has(key)),
  );
  return Object.keys(extra).length > 0 ? safeStringify(extra) : '';
}

function logKafkaEvent(logger: Logger, { level, namespace, log }: LogEntry): void {
  const extra = formatKafkaExtras(log);
  let text = `[kafka] ${namespace}: ${log.message}`;
  if (extra !== '') text += ` ${extra}`;
  if (level === logLevel.WARN) logger.warn(text);
  else if (level === logLevel.ERROR || level === logLevel.NOTHING) logger.error(text);
}

export function createKafkaConsumer(
  config: KafkaConfig,
  logger: Logger,
  onCrash?: (error: unknown) => void,
): TelemetryConsumer {
  const kafka = new Kafka({
    clientId: config.clientId,
    brokers: config.brokers,
    ...(config.tls !== undefined
      ? { ssl: { ca: [config.tls.ca], cert: config.tls.cert, key: config.tls.key } }
      : {}),
    logLevel: logLevel.WARN,
    logCreator: () => (entry) => {
      logKafkaEvent(logger, entry);
    },
  });
  const consumer = kafka.consumer({ groupId: config.groupId });
  let stopped = false;
  consumer.on(consumer.events.CRASH, (event) => {
    logger.error('[kafka] consumidor encerrado por erro', event.payload.error);
    onCrash?.(event.payload.error);
  });

  return {
    async start(handler) {
      await consumer.connect();
      await consumer.subscribe({ topics: [config.topic], fromBeginning: config.fromBeginning });
      await consumer.run({
        eachMessage: async ({ partition, message }) => {
          if (message.value === null) {
            logger.warn(
              `[kafka] mensagem sem conteúdo ignorada (partição ${String(partition)}, offset ${message.offset})`,
            );
            return;
          }
          try {
            await handler({
              value: message.value.toString('utf8'),
              timestamp: new Date(Number(message.timestamp)),
            });
          } catch (error) {
            logger.error(
              `[kafka] falha ao processar mensagem (partição ${String(partition)}, offset ${message.offset})`,
              error,
            );
          }
        },
      });
    },
    async stop() {
      if (stopped) return;
      stopped = true;
      await consumer.disconnect();
    },
  };
}
