import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { StorageHandler } from '../../infrastructure/in-memory-storage/storage.handler';
import { RedisManager } from '../../infrastructure/redis/redis-manager';
import { BuyOrderModule } from './buy-order.module';

describe('BuyOrder API', () => {
  let app: INestApplication;
  let storageHandler: StorageHandler;
  let redisMock: {
    pushMessage: jest.Mock;
    publishMessage: jest.Mock;
  };

  beforeEach(async () => {
    redisMock = {
      pushMessage: jest.fn().mockResolvedValue(undefined),
      publishMessage: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [BuyOrderModule],
    })
      .overrideProvider(RedisManager)
      .useValue(redisMock)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    storageHandler = moduleRef.get(StorageHandler);
    storageHandler.uploadScreeenshot(
      {
        'BTC-USD': {
          buy: [],
          sell: [
            {
              id: 'ask-1',
              price: 500,
              quantity: 2,
              fulfilled_quantity: 0,
              side: 'sell',
              user_id: 'seller-1',
              timestamp: 1000,
            },
          ],
          lastTradeId: 0,
          currentPrice: 0,
        },
      },
      {
        'buyer-1': {
          stocks: {},
          balance: { available: 5000, locked: 0 },
        },
        'seller-1': {
          stocks: { 'BTC-USD': { available: 0, locked: 2 } },
          balance: { available: 0, locked: 0 },
        },
      },
    );
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /buy-order matches resting asks, queues DB events, publishes WS updates, and returns order result', async () => {
    const res = await request(app.getHttpServer())
      .post('/buy-order')
      .send({
        market: 'BTC-USD',
        price: 500,
        quantity: 3,
        user_id: 'buyer-1',
      })
      .expect(200);

    expect(res.body.orderId).toBeDefined();
    expect(res.body.executedQty).toBe(2);
    expect(res.body.remainingQuantity).toBe(1);
    expect(res.body.fills).toEqual([
      {
        price: '500',
        qty: 2,
        tradeId: 1,
        otherUserId: 'seller-1',
        markerOrderId: 'ask-1',
      },
    ]);

    // DB queue messages: create_order, fill_order, create_trade
    expect(redisMock.pushMessage).toHaveBeenCalledTimes(3);
    expect(redisMock.pushMessage).toHaveBeenNthCalledWith(
      1,
      'create_order',
      expect.objectContaining({
        uuid: res.body.orderId,
        user_id: 'buyer-1',
        market: 'BTC-USD',
        side: 'buy',
        price: 500,
        quantity: 3,
        fulfilled_quantity: 2,
      }),
    );
    expect(redisMock.pushMessage).toHaveBeenNthCalledWith(
      2,
      'fill_order',
      expect.objectContaining({
        id: 'ask-1',
        fulfilled_quantity: 2,
        price: 500,
      }),
    );
    expect(redisMock.pushMessage).toHaveBeenNthCalledWith(
      3,
      'create_trade',
      expect.objectContaining({
        market: 'BTC-USD',
        price: 500,
        quantity: 2,
        quote_quantity: 1000,
        is_buyer_maker: false,
        buy_order_uuid: res.body.orderId,
        sell_order_uuid: 'ask-1',
      }),
    );

    // WS Pub/Sub: depth@BTC-USD and trade@BTC-USD
    expect(redisMock.publishMessage).toHaveBeenCalledWith('depth@BTC-USD', {
      stream: 'depth@BTC-USD',
      data: {
        e: 'depth',
        a: [['500', '0']],
        b: [['500', '1']],
      },
    });
    expect(redisMock.publishMessage).toHaveBeenCalledWith('trade@BTC-USD', {
      stream: 'trade@BTC-USD',
      data: {
        e: 'trade',
        t: 1,
        m: false,
        p: '500',
        q: '2',
        s: 'BTC-USD',
      },
    });
  });

  it('GET /buy-order/open lists open buy orders and DELETE /buy-order cancels and publishes depth update', async () => {
    const placeRes = await request(app.getHttpServer())
      .post('/buy-order')
      .send({
        market: 'BTC-USD',
        price: 400,
        quantity: 2,
        user_id: 'buyer-1',
      })
      .expect(200);

    const openRes = await request(app.getHttpServer())
      .get('/buy-order/open?market=BTC-USD&user_id=buyer-1')
      .expect(200);

    expect(openRes.body).toHaveLength(1);
    expect(openRes.body[0].id).toBe(placeRes.body.orderId);

    redisMock.publishMessage.mockClear();

    const cancelRes = await request(app.getHttpServer())
      .delete('/buy-order')
      .send({
        market: 'BTC-USD',
        orderId: placeRes.body.orderId,
      })
      .expect(200);

    expect(cancelRes.body).toEqual({
      orderId: placeRes.body.orderId,
      executedQty: 0,
      remainingQty: 2,
    });
    expect(storageHandler.getUserBalance('buyer-1')?.balance).toEqual({
      available: 5000,
      locked: 0,
    });
    expect(redisMock.publishMessage).toHaveBeenCalledWith('depth@BTC-USD', {
      stream: 'depth@BTC-USD',
      data: {
        e: 'depth',
        a: [],
        b: [['400', '0']],
      },
    });
  });

  it('returns 400 for invalid payloads and 404 for unknown user or order', async () => {
    await request(app.getHttpServer())
      .post('/buy-order')
      .send({ market: 'BTC-USD', price: -10, quantity: 1, user_id: 'buyer-1' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/buy-order')
      .send({ market: 'BTC-USD', price: 100, quantity: 1, user_id: 'unknown' })
      .expect(404);

    await request(app.getHttpServer())
      .delete('/buy-order')
      .send({ market: 'BTC-USD', orderId: 'non-existent' })
      .expect(404);
  });
});
