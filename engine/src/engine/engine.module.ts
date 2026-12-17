import { Module } from '@nestjs/common';
import { StorageModule } from '../infrastructure/in-memory-storage/storage.module';
import { RedisModule } from '../infrastructure/redis/redis.module';
import { EngineService } from './engine.service';
import { EngineWorker } from './engine.worker';

@Module({
  imports: [StorageModule, RedisModule],
  providers: [EngineService, EngineWorker],
  exports: [EngineService, EngineWorker],
})
export class EngineModule {}
