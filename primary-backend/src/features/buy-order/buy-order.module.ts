import { Module } from '@nestjs/common';
import { StorageModule } from '../../infrastructure/in-memory-storage/storage.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { BuyOrderController } from './buy-order.controller';
import { BuyOrderHandler } from './buy-order.handler';

@Module({
  imports: [StorageModule, RedisModule],
  controllers: [BuyOrderController],
  providers: [BuyOrderHandler],
})
export class BuyOrderModule {}
