import { Module } from '@nestjs/common';
import { StorageModule } from '../../infrastructure/in-memory-storage/storage.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { SellOrderController } from './sell-order.controller';
import { SellOrderHandler } from './sell-order.handler';

@Module({
  imports: [StorageModule, RedisModule],
  controllers: [SellOrderController],
  providers: [SellOrderHandler],
})
export class SellOrderModule {}
