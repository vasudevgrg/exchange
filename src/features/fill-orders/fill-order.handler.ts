import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Order as OrderEntity } from '../../domain/order.entity';
import { Order } from '../../infrastructure/in-memory-storage/storage.handler';
import { Repository } from 'typeorm';

@Injectable()
export class FillOrderHandler {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
  ) {}

  async handle(fill: Order): Promise<OrderEntity> {
    return this.orderRepository.manager.transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, {
        where: { uuid: fill.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw new NotFoundException(`Order ${fill.id} was not found`);
      }

      const nextFulfilled =
        Number(order.fulfilled_quantity) + Number(fill.fulfilled_quantity);
      if (nextFulfilled > Number(order.quantity)) {
        throw new BadRequestException('Fill exceeds order quantity');
      }
      order.fulfilled_quantity = nextFulfilled;
      return manager.save(OrderEntity, order);
    });
  }
}
