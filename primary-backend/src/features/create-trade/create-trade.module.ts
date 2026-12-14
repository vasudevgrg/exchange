import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Market } from '../../domain/market.entity';
import { Order } from '../../domain/order.entity';
import { Trade } from '../../domain/trade.entity';
import { CreateTradeHandler } from './create-trade.handler';

@Module({
  imports: [TypeOrmModule.forFeature([Trade, Market, Order])],
  providers: [CreateTradeHandler],
  exports: [CreateTradeHandler],
})
export class CreateTradeModule {}
