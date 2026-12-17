import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order as OrderEntity } from '../../domain/order.entity';
import { FillOrderPayload } from './fill-order.interface';

const PRECISION = 8;

@Injectable()
export class FillOrderHandler {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
  ) {}

  async handle(fill: FillOrderPayload): Promise<OrderEntity> {
    const orderUuid = fill.id ?? fill.markerOrderId;
    const fillDelta = Number(fill.fulfilled_quantity ?? fill.qty ?? 0);

    return this.orderRepository.manager.transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, {
        where: { uuid: orderUuid },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw new NotFoundException(`Order ${orderUuid} was not found`);
      }

      const nextFulfilled = Number(
        (Number(order.fulfilled_quantity) + fillDelta).toFixed(PRECISION),
      );
      const maxQuantity = Number(Number(order.quantity).toFixed(PRECISION));
      if (nextFulfilled > maxQuantity) {
        throw new BadRequestException('Fill exceeds order quantity');
      }
      order.fulfilled_quantity = nextFulfilled;
      return manager.save(OrderEntity, order);
    });
  }
}
