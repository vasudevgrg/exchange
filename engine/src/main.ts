import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { EngineWorker } from './engine/engine.worker';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();

  const worker = app.get(EngineWorker);
  const stop = () => worker.stop();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  await worker.start();
  await app.close();
}

void bootstrap();
