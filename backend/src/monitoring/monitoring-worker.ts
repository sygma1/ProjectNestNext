import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { MonitoringModule } from './monitoring.module';

async function bootstrap(): Promise<void> {
  process.env.MONITORING_COLLECTOR_ENABLED = 'true';
  process.env.MONITORING_WORKER = 'true';
  const app = await NestFactory.createApplicationContext(MonitoringModule);
  app.enableShutdownHooks();
}

void bootstrap().catch((error: unknown) => {
  console.error('Failed to start EC2 monitoring worker:', error);
  process.exitCode = 1;
});
