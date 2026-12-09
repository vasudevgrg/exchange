import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../../domain/order.entity';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { FillOrderHandler } from './fill-order.handler';

@Module({
  imports: [TypeOrmModule.forFeature([Order]), RedisModule],
  providers: [FillOrderHandler],
  exports: [FillOrderHandler],
})
export class FillOrdersModule {}
