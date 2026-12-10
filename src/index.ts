import { ConfigError, loadConfig } from './config/env.ts';
import type { AppConfig } from './config/env.ts';
import { AreaConfigError, AreaRegistry } from './geo/area-registry.ts';
import { createKafkaConsumer } from './kafka/consumer.ts';
import { TelemetryProcessor } from './processing/telemetry-processor.ts';
import { CsvReportWriter } from './report/csv-report-writer.ts';
import { createConsoleLogger } from './shared/logger.ts';
import { DeviceStateStore } from './tracking/device-state-store.ts';

async function main(): Promise<void> {
  const logger = createConsoleLogger();

  let config: AppConfig;
  let areas: AreaRegistry;
  try {
    config = loadConfig(process.env);
    areas = await AreaRegistry.load(config.areasPath);
  } catch (error) {
    if (error instanceof ConfigError) {
      logger.error('configuração inválida:');
      for (const problem of error.problems) logger.error(`  - ${problem}`);
      process.exitCode = 1;
      return;
    }
    if (error instanceof AreaConfigError) {
      logger.error(`áreas inválidas: ${error.message}`, error.cause);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  logger.info(`${String(areas.size)} áreas carregadas`);

  const { kafka } = config;
  logger.info(`conectando a ${kafka.brokers.join(',')} | tópico ${kafka.topic}`);

  const report = new CsvReportWriter(config.outputCsvPath);
  const processor = new TelemetryProcessor({
    areas,
    states: new DeviceStateStore(),
    report,
    logger,
  });
  const consumer = createKafkaConsumer(kafka, logger, () => {
    process.exitCode = 1;
  });

  const closeResources = async (): Promise<void> => {
    try {
      await consumer.stop();
    } catch (error) {
      logger.error('falha ao desconectar', error);
    }
  };

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      logger.warn('encerramento forçado');
      process.exit(1);
    }
    shuttingDown = true;
    logger.info(`encerrando (${signal})`);
    await closeResources();
    logger.info('encerrado');
    process.exit();
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await consumer.start((message) => processor.handle(message));
  } catch (error) {
    await closeResources();
    throw error;
  }
}

main().catch((error: unknown) => {
  createConsoleLogger().error('erro fatal', error);
  process.exitCode = 1;
});
