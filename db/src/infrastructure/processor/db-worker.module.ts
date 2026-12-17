import { Module } from '@nestjs/common';
import { CreateOrderModule } from '../../features/create-order/create-order.module';
import { CreateTradeModule } from '../../features/create-trade/create-trade.module';
import { FillOrdersModule } from '../../features/fill-orders/fill-orders.module';
import { RedisModule } from '../redis/redis.module';
import { CreateOrderProcessor } from './create-order/create-order.processor';
import { CreateTradeProcessor } from './create-trade/create-trade.processor';
import { DbWorker } from './db.worker';
import { FillOrderProcessor } from './fill-order/fill-order.processor';
import { SignatureTypes } from './signatures-types.handler';

@Module({
  imports: [CreateOrderModule, FillOrdersModule, CreateTradeModule, RedisModule],
  providers: [
    CreateOrderProcessor,
    FillOrderProcessor,
    CreateTradeProcessor,
    SignatureTypes,
    DbWorker,
  ],
  exports: [
    CreateOrderProcessor,
    FillOrderProcessor,
    CreateTradeProcessor,
    SignatureTypes,
    DbWorker,
  ],
})
export class DbWorkerModule {}
