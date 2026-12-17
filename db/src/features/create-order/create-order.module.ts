import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Market } from '../../domain/market.entity';
import { Order } from '../../domain/order.entity';
import { User } from '../../domain/user.entity';
import { CreateOrderHandler } from './create-order.handler';

@Module({
  imports: [TypeOrmModule.forFeature([Order, Market, User])],
  providers: [CreateOrderHandler],
  exports: [CreateOrderHandler],
})
export class CreateOrderModule {}
