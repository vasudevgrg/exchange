jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CreateOrderHandler } from '../create-order/create-order.handler';
import { FillOrderHandler } from '../fill-orders/fill-order.handler';
import { CreateTradeHandler } from './create-trade.handler';

describe('DB Order / Fill / Trade Handlers', () => {
  describe('CreateOrderHandler', () => {
    it('resolves UUID user_id to numeric user.id before saving', async () => {
      const orderRepo = {
        findOneBy: jest.fn().mockResolvedValue(null),
        create: jest.fn((v) => v),
        save: jest.fn(async (v) => ({ id: 99, ...v })),
      };
      const marketRepo = {
        findOneBy: jest.fn().mockResolvedValue({ id: 7, name: 'BTC-USD' }),
      };
      const userRepo = {
        findOneBy: jest.fn().mockResolvedValue({ id: 42, uuid: 'user-uuid-1' }),
      };

      const handler = new CreateOrderHandler(
        orderRepo as any,
        marketRepo as any,
        userRepo as any,
      );

      const saved = await handler.handle({
        uuid: 'order-uuid-1',
        user_id: 'user-uuid-1',
        market: 'BTC-USD',
        quantity: 1.5,
        fulfilled_quantity: 0.5,
      });

      expect(userRepo.findOneBy).toHaveBeenCalledWith({ uuid: 'user-uuid-1' });
      expect(saved).toMatchObject({
        uuid: 'order-uuid-1',
        user_id: 42,
        market_id: 7,
        quantity: 1.5,
        fulfilled_quantity: 0.5,
      });
    });

    it('accepts numeric string user_id without querying by uuid', async () => {
      const orderRepo = {
        findOneBy: jest.fn().mockResolvedValue(null),
        create: jest.fn((v) => v),
        save: jest.fn(async (v) => v),
      };
      const marketRepo = {
        findOneBy: jest.fn().mockResolvedValue({ id: 3, name: 'TATA_INR' }),
      };
      const userRepo = { findOneBy: jest.fn() };

      const handler = new CreateOrderHandler(
        orderRepo as any,
        marketRepo as any,
        userRepo as any,
      );

      const saved = await handler.handle({
        uuid: 'order-uuid-2',
        user_id: '5',
        market: 'TATA_INR',
        quantity: 2,
      });

      expect(userRepo.findOneBy).not.toHaveBeenCalled();
      expect(saved.user_id).toBe(5);
    });
  });

  describe('FillOrderHandler', () => {
    it('accumulates decimal fills accurately without float overflow errors', async () => {
      const order = {
        id: 1,
        uuid: 'order-1',
        quantity: 0.3,
        fulfilled_quantity: 0.1,
      };
      const manager = {
        findOne: jest.fn().mockResolvedValue(order),
        save: jest.fn(async (_entity, o) => o),
      };
      const orderRepo = {
        manager: {
          transaction: jest.fn((fn) => fn(manager)),
        },
      };

      const handler = new FillOrderHandler(orderRepo as any);
      const updated = await handler.handle({
        id: 'order-1',
        price: 100,
        quantity: 0.3,
        fulfilled_quantity: 0.2,
        timestamp: Date.now(),
      });

      expect(updated.fulfilled_quantity).toBe(0.3);
    });

    it('rejects fills exceeding order quantity', async () => {
      const order = {
        id: 1,
        uuid: 'order-1',
        quantity: 1,
        fulfilled_quantity: 0.8,
      };
      const manager = {
        findOne: jest.fn().mockResolvedValue(order),
        save: jest.fn(),
      };
      const orderRepo = {
        manager: {
          transaction: jest.fn((fn) => fn(manager)),
        },
      };

      const handler = new FillOrderHandler(orderRepo as any);
      await expect(
        handler.handle({
          id: 'order-1',
          price: 100,
          quantity: 1,
          fulfilled_quantity: 0.5,
          timestamp: Date.now(),
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('CreateTradeHandler', () => {
    it('saves trade linked to buy and sell orders', async () => {
      const buyOrder = { id: 10, uuid: 'buy-uuid' };
      const sellOrder = { id: 20, uuid: 'sell-uuid' };
      const tradeRepo = {
        create: jest.fn((v) => v),
        save: jest.fn(async (v) => ({ id: 1, ...v })),
      };
      const marketRepo = {
        findOneBy: jest.fn().mockResolvedValue({ id: 5, name: 'BTC-USD' }),
      };
      const orderRepo = {
        findOneBy: jest.fn(async ({ uuid }) =>
          uuid === 'buy-uuid' ? buyOrder : sellOrder,
        ),
      };

      const handler = new CreateTradeHandler(
        tradeRepo as any,
        marketRepo as any,
        orderRepo as any,
      );

      const saved = await handler.handle({
        trade_id: 1,
        market: 'BTC-USD',
        price: 67400,
        quantity: 0.3,
        quote_quantity: 20220,
        is_buyer_maker: false,
        buy_order_uuid: 'buy-uuid',
        sell_order_uuid: 'sell-uuid',
        timestamp: Date.now(),
      });

      expect(saved).toMatchObject({
        market_id: 5,
        price: 67400,
        quantity: 0.3,
        buy_order_ids: [10],
        sell_order_ids: [20],
        buyOrders: [buyOrder],
        sellOrders: [sellOrder],
      });
    });

    it('throws NotFoundException when market does not exist', async () => {
      const handler = new CreateTradeHandler(
        {} as any,
        { findOneBy: jest.fn().mockResolvedValue(null) } as any,
        {} as any,
      );

      await expect(
        handler.handle({
          market: 'UNKNOWN',
          price: 10,
          quantity: 1,
          quote_quantity: 10,
          is_buyer_maker: false,
          buy_order_uuid: 'b',
          sell_order_uuid: 's',
          timestamp: Date.now(),
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
