import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { StorageHandler } from '../../infrastructure/in-memory-storage/storage.handler';
import { RedisManager } from '../../infrastructure/redis/redis-manager';
import { BuyOrderModule } from '../buy-order/buy-order.module';
import { GetDepthModule } from '../get-depth/get-depth.module';
import { SellOrderModule } from './sell-order.module';

describe('SellOrder API & Cross-Side Integration', () => {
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
      imports: [BuyOrderModule, SellOrderModule, GetDepthModule],
    })
      .overrideProvider(RedisManager)
      .useValue(redisMock)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    storageHandler = moduleRef.get(StorageHandler);
    storageHandler.uploadScreeenshot(
      {},
      {
        'buyer-1': {
          stocks: {},
          balance: { available: 10000, locked: 0 },
        },
        'seller-1': {
          stocks: { 'TATA_INR': { available: 10, locked: 0 } },
          balance: { available: 0, locked: 0 },
        },
      },
    );
  });

  afterEach(async () => {
    await app.close();
  });

  it('matches POST /sell-order against resting POST /buy-order, updates depth, and emits isBuyerMaker=true', async () => {
    const buyRes = await request(app.getHttpServer())
      .post('/buy-order')
      .send({
        market: 'TATA_INR',
        price: '1000',
        quantity: '3',
        userId: 'buyer-1',
      })
      .expect(200);

    const depthBefore = await request(app.getHttpServer())
      .get('/depth?symbol=TATA_INR')
      .expect(200);
    expect(depthBefore.body).toEqual({
      market: 'TATA_INR',
      bids: [{ price: 1000, quantity: 3 }],
      asks: [],
    });

    redisMock.pushMessage.mockClear();
    redisMock.publishMessage.mockClear();

    const sellRes = await request(app.getHttpServer())
      .post('/sell-order')
      .send({
        market: 'TATA_INR',
        price: 1000,
        quantity: 5,
        user_id: 'seller-1',
      })
      .expect(200);

    expect(sellRes.body.executedQty).toBe(3);
    expect(sellRes.body.remainingQuantity).toBe(2);
    expect(sellRes.body.fills).toEqual([
      {
        price: '1000',
        qty: 3,
        tradeId: 1,
        otherUserId: 'buyer-1',
        markerOrderId: buyRes.body.orderId,
      },
    ]);

    expect(redisMock.pushMessage).toHaveBeenCalledWith(
      'create_trade',
      expect.objectContaining({
        market: 'TATA_INR',
        price: 1000,
        quantity: 3,
        quote_quantity: 3000,
        is_buyer_maker: true,
        buy_order_uuid: buyRes.body.orderId,
        sell_order_uuid: sellRes.body.orderId,
      }),
    );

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

    const depthAfter = await request(app.getHttpServer())
      .get('/depth/TATA_INR')
      .expect(200);
    expect(depthAfter.body).toEqual({
      market: 'TATA_INR',
      bids: [],
      asks: [{ price: 1000, quantity: 2 }],
    });

    // Open sell orders and cancel
    const openSell = await request(app.getHttpServer())
      .get('/sell-order/open?market=TATA_INR&user_id=seller-1')
      .expect(200);
    expect(openSell.body).toHaveLength(1);
    expect(openSell.body[0].id).toBe(sellRes.body.orderId);

    const cancelSell = await request(app.getHttpServer())
      .delete('/sell-order')
      .send({ market: 'TATA_INR', orderId: sellRes.body.orderId })
      .expect(200);

    expect(cancelSell.body).toEqual({
      orderId: sellRes.body.orderId,
      executedQty: 3,
      remainingQty: 2,
    });
    expect(storageHandler.getUserBalance('seller-1')?.stocks['TATA_INR']).toEqual({
      available: 7,
      locked: 0,
    });
    expect(storageHandler.getUserBalance('seller-1')?.balance.available).toBe(
      3000,
    );
  });

  it('returns 400 when seller has insufficient stock', async () => {
    await request(app.getHttpServer())
      .post('/sell-order')
      .send({
        market: 'TATA_INR',
        price: 1000,
        quantity: 20,
        user_id: 'seller-1',
      })
      .expect(400);
  });
});
