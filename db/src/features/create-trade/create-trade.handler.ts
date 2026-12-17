import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Market } from '../../domain/market.entity';
import { Order } from '../../domain/order.entity';
import { Trade } from '../../domain/trade.entity';
import { CreateTradePayload } from './create-trade.interface';

@Injectable()
export class CreateTradeHandler {
  constructor(
    @InjectRepository(Trade)
    private readonly tradeRepository: Repository<Trade>,
    @InjectRepository(Market)
    private readonly marketRepository: Repository<Market>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
  ) {}

  async handle(payload: CreateTradePayload): Promise<Trade> {
    const market = payload.market_id
      ? await this.marketRepository.findOneBy({ id: payload.market_id })
      : await this.marketRepository.findOneBy({ name: payload.market });

    if (!market) {
      throw new NotFoundException('Market not found');
    }

    const buyOrder = payload.buy_order_uuid
      ? await this.orderRepository.findOneBy({ uuid: payload.buy_order_uuid })
      : null;
    const sellOrder = payload.sell_order_uuid
      ? await this.orderRepository.findOneBy({ uuid: payload.sell_order_uuid })
      : null;

    return this.tradeRepository.save(
      this.tradeRepository.create({
        market_id: market.id,
        price: payload.price,
        quantity: payload.quantity,
        buy_order_ids: buyOrder ? [buyOrder.id] : [],
        sell_order_ids: sellOrder ? [sellOrder.id] : [],
        buyOrders: buyOrder ? [buyOrder] : [],
        sellOrders: sellOrder ? [sellOrder] : [],
      }),
    );
  }
}
