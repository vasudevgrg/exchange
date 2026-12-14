import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import { Market } from '../../domain/market.entity';
import { Order } from '../../domain/order.entity';
import { User } from '../../domain/user.entity';
import { CreateOrderDto } from './dto/create-order.dto';

@Injectable()
export class CreateOrderHandler {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Market)
    private readonly marketRepository: Repository<Market>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async handle(payload: CreateOrderDto): Promise<Order> {
    const uuid = payload.uuid ?? randomUUID();
    const market = payload.market_id
      ? await this.marketRepository.findOneBy({ id: payload.market_id })
      : await this.marketRepository.findOneBy({ name: payload.market });

    if (!market) {
      throw new NotFoundException('Market not found');
    }

    const existingOrder = await this.orderRepository.findOneBy({ uuid });
    if (existingOrder) {
      return existingOrder;
    }

    const resolvedUserId = await this.resolveUserId(payload.user_id);

    return this.orderRepository.save(
      this.orderRepository.create({
        uuid,
        user_id: resolvedUserId,
        market_id: market.id,
        quantity: payload.quantity,
        fulfilled_quantity: payload.fulfilled_quantity ?? 0,
      }),
    );
  }

  private async resolveUserId(userId: number | string): Promise<number> {
    if (typeof userId === 'number' && Number.isSafeInteger(userId)) {
      return userId;
    }

    const trimmed = String(userId).trim();
    if (/^\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed, 10);
    }

    const user = await this.userRepository.findOneBy({ uuid: trimmed });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user.id;
  }
}
