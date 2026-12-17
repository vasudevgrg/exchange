import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../../domain/order.entity';
import { FillOrderHandler } from './fill-order.handler';

@Module({
  imports: [TypeOrmModule.forFeature([Order])],
  providers: [FillOrderHandler],
  exports: [FillOrderHandler],
})
export class FillOrdersModule {}
