import { Module } from '@nestjs/common';
import { AppModule } from '../../app.module';
import { CreateOrderModule } from '../../features/create-order/create-order.module';
import { CreateTradeModule } from '../../features/create-trade/create-trade.module';
import { FillOrdersModule } from '../../features/fill-orders/fill-orders.module';
import { CreateOrderProcessor } from '../processor/create-order/create-order.processor';
import { CreateTradeProcessor } from '../processor/create-trade/create-trade.processor';
import { FillOrderProcessor } from '../processor/fill-order/fill-order.processor';
import { SignatureTypes } from '../processor/signatures-types.handler';
import { RedisModule } from '../redis/redis.module';
import { HandleMessagesCommand } from './handle-messages';
import { StorageModule } from '../in-memory-storage/storage.module';

@Module({
  imports: [
    AppModule,
    CreateOrderModule,
    FillOrdersModule,
    CreateTradeModule,
    RedisModule,
    StorageModule,
  ],
  providers: [
    HandleMessagesCommand,
    CreateOrderProcessor,
    FillOrderProcessor,
    CreateTradeProcessor,
    SignatureTypes,
  ],
})
export class HandleMessagesModule {}
