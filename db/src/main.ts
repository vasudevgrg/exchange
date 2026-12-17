import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DbWorker } from './infrastructure/processor/db.worker';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();

  const worker = app.get(DbWorker);
  const stop = () => worker.stop();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  await worker.start();
  await app.close();
}

void bootstrap();
