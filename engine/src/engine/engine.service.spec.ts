import { Test, TestingModule } from '@nestjs/testing';
import { StorageHandler } from '../infrastructure/in-memory-storage/storage.handler';
import { RedisManager } from '../infrastructure/redis/redis-manager';
import {
  CANCEL_ORDER,
  CREATE_ORDER,
  GET_DEPTH,
  GET_OPEN_ORDERS,
  ON_RAMP,
} from '../types/fromApi';
import { EngineModule } from './engine.module';
import { EngineService } from './engine.service';

describe('EngineService', () => {
  let engineService: EngineService;
  let storageHandler: StorageHandler;
  let redisMock: {
    pushMessage: jest.Mock;
    publishMessage: jest.Mock;
    sendToApi: jest.Mock;
  };

  beforeEach(async () => {
    redisMock = {
      pushMessage: jest.fn().mockResolvedValue(undefined),
      publishMessage: jest.fn().mockResolvedValue(undefined),
      sendToApi: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [EngineModule],
    })
      .overrideProvider(RedisManager)
      .useValue(redisMock)
      .compile();

    engineService = moduleRef.get(EngineService);
    storageHandler = moduleRef.get(StorageHandler);

    storageHandler.uploadScreeenshot(
      {},
      {
        'buyer-1': {
          stocks: {},
          balance: { available: 10000, locked: 0 },
        },
        'seller-1': {
          stocks: { TATA_INR: { available: 10, locked: 0 } },
          balance: { available: 0, locked: 0 },
        },
      },
    );
  });

  it('matches buy and sell orders, pushes DB messages, publishes WS updates, and replies to API', async () => {
    await engineService.process({
      clientId: 'client-buy',
      message: {
        type: CREATE_ORDER,
        data: {
          market: 'TATA_INR',
          price: '1000',
          quantity: '3',
          side: 'buy',
          userId: 'buyer-1',
        },
      },
    });

    const buyReply = redisMock.sendToApi.mock.calls[0][1];
    expect(buyReply.type).toBe('ORDER_PLACED');
    const buyOrderId = buyReply.payload.orderId;
    expect(buyReply.payload.executedQty).toBe(0);
    expect(buyReply.payload.remainingQuantity).toBe(3);

    redisMock.pushMessage.mockClear();
    redisMock.publishMessage.mockClear();
    redisMock.sendToApi.mockClear();

    await engineService.process({
      clientId: 'client-sell',
      message: {
        type: CREATE_ORDER,
        data: {
          market: 'TATA_INR',
          price: 1000,
          quantity: 5,
          side: 'sell',
          userId: 'seller-1',
        },
      },
    });

    const sellReply = redisMock.sendToApi.mock.calls[0][1];
    expect(redisMock.sendToApi.mock.calls[0][0]).toBe('client-sell');
    expect(sellReply.type).toBe('ORDER_PLACED');
    expect(sellReply.payload).toMatchObject({
      executedQty: 3,
      remainingQuantity: 2,
      fills: [
        {
          price: '1000',
          qty: 3,
          tradeId: 1,
          otherUserId: 'buyer-1',
          markerOrderId: buyOrderId,
        },
      ],
    });

    // DB processor queue messages: create_order, fill_order, create_trade
    expect(redisMock.pushMessage).toHaveBeenCalledTimes(3);
    expect(redisMock.pushMessage).toHaveBeenNthCalledWith(
      1,
      'create_order',
      expect.objectContaining({
        uuid: sellReply.payload.orderId,
        side: 'sell',
        quantity: 5,
        fulfilled_quantity: 3,
      }),
    );
    expect(redisMock.pushMessage).toHaveBeenNthCalledWith(
      2,
      'fill_order',
      expect.objectContaining({
        id: buyOrderId,
        fulfilled_quantity: 3,
      }),
    );
    expect(redisMock.pushMessage).toHaveBeenNthCalledWith(
      3,
      'create_trade',
      expect.objectContaining({
        market: 'TATA_INR',
        price: 1000,
        quantity: 3,
        quote_quantity: 3000,
        is_buyer_maker: true,
        buy_order_uuid: buyOrderId,
        sell_order_uuid: sellReply.payload.orderId,
      }),
    );

    // WS pub/sub updates
    expect(redisMock.publishMessage).toHaveBeenCalledWith('depth@TATA_INR', {
      stream: 'depth@TATA_INR',
      data: {
        e: 'depth',
        a: [['1000', '2']],
        b: [['1000', '0']],
      },
    });
    expect(redisMock.publishMessage).toHaveBeenCalledWith('trade@TATA_INR', {
      stream: 'trade@TATA_INR',
      data: {
        e: 'trade',
        t: 1,
        m: true,
        p: '1000',
        q: '3',
        s: 'TATA_INR',
      },
    });

    // Depth query
    redisMock.sendToApi.mockClear();
    await engineService.process({
      clientId: 'client-depth',
      message: { type: GET_DEPTH, data: { market: 'TATA_INR' } },
    });
    expect(redisMock.sendToApi).toHaveBeenCalledWith('client-depth', {
      type: 'DEPTH',
      payload: {
        market: 'TATA_INR',
        bids: [],
        asks: [{ price: 1000, quantity: 2 }],
      },
    });

    // Open orders query
    redisMock.sendToApi.mockClear();
    await engineService.process({
      clientId: 'client-open',
      message: {
        type: GET_OPEN_ORDERS,
        data: { market: 'TATA_INR', userId: 'seller-1', side: 'sell' },
      },
    });
    expect(redisMock.sendToApi.mock.calls[0][1].payload).toHaveLength(1);

    // Cancel without specifying side (as /api/v1/order does)
    redisMock.sendToApi.mockClear();
    redisMock.publishMessage.mockClear();
    await engineService.process({
      clientId: 'client-cancel',
      message: {
        type: CANCEL_ORDER,
        data: { market: 'TATA_INR', orderId: sellReply.payload.orderId },
      },
    });
    expect(redisMock.sendToApi).toHaveBeenCalledWith('client-cancel', {
      type: 'ORDER_CANCELLED',
      payload: {
        orderId: sellReply.payload.orderId,
        executedQty: 3,
        remainingQty: 2,
      },
    });
    expect(redisMock.publishMessage).toHaveBeenCalledWith('depth@TATA_INR', {
      stream: 'depth@TATA_INR',
      data: {
        e: 'depth',
        a: [['1000', '0']],
        b: [],
      },
    });
  });

  it('handles ON_RAMP and sends ERROR replies with proper status codes on failures', async () => {
    await engineService.process({
      clientId: 'client-ramp',
      message: {
        type: ON_RAMP,
        data: { userId: 'new-user', amount: 2500 },
      },
    });
    expect(redisMock.sendToApi).toHaveBeenCalledWith('client-ramp', {
      type: 'ON_RAMPED',
      payload: {
        userId: 'new-user',
        balance: { available: 2500, locked: 0 },
      },
    });

    redisMock.sendToApi.mockClear();
    await engineService.process({
      clientId: 'client-err',
      message: {
        type: CREATE_ORDER,
        data: {
          market: 'TATA_INR',
          price: 1000,
          quantity: 100,
          side: 'buy',
          userId: 'buyer-1',
        },
      },
    });
    expect(redisMock.sendToApi).toHaveBeenCalledWith('client-err', {
      type: 'ERROR',
      payload: {
        statusCode: 400,
        message: 'User has insufficient funds.',
      },
    });

    redisMock.sendToApi.mockClear();
    await engineService.process({
      clientId: 'client-missing',
      message: {
        type: CANCEL_ORDER,
        data: { market: 'TATA_INR', orderId: 'does-not-exist' },
      },
    });
    expect(redisMock.sendToApi).toHaveBeenCalledWith('client-missing', {
      type: 'ERROR',
      payload: {
        statusCode: 404,
        message: 'Order does-not-exist not found in TATA_INR',
      },
    });
  });
});
