import request from 'supertest';
import { createApp } from './app';
import { EngineClient, EngineTimeoutError } from './RedisManager';
import {
  CANCEL_ORDER,
  CREATE_ORDER,
  GET_DEPTH,
  GET_OPEN_ORDERS,
  ON_RAMP,
} from './types';

describe('API Gateway Routes', () => {
  let engineClient: jest.Mocked<EngineClient>;

  beforeEach(() => {
    engineClient = {
      sendAndAwait: jest.fn(),
    };
  });

  it('POST /buy-order forwards CREATE_ORDER (side=buy) to engine and returns payload', async () => {
    engineClient.sendAndAwait.mockResolvedValue({
      type: 'ORDER_PLACED',
      payload: {
        orderId: 'order-1',
        executedQty: 2,
        remainingQuantity: 1,
        fills: [
          {
            price: '500',
            qty: 2,
            tradeId: 1,
            otherUserId: 'seller-1',
            markerOrderId: 'ask-1',
          },
        ],
      },
    });

    const app = createApp(engineClient);
    const res = await request(app)
      .post('/buy-order')
      .send({
        market: 'BTC-USD',
        price: 500,
        quantity: 3,
        user_id: 'buyer-1',
      })
      .expect(200);

    expect(engineClient.sendAndAwait).toHaveBeenCalledWith({
      type: CREATE_ORDER,
      data: {
        market: 'BTC-USD',
        price: 500,
        quantity: 3,
        side: 'buy',
        userId: 'buyer-1',
      },
    });
    expect(res.body).toEqual({
      orderId: 'order-1',
      executedQty: 2,
      remainingQuantity: 1,
      fills: [
        {
          price: '500',
          qty: 2,
          tradeId: 1,
          otherUserId: 'seller-1',
          markerOrderId: 'ask-1',
        },
      ],
    });
  });

  it('POST /sell-order forwards CREATE_ORDER (side=sell) and supports userId alias', async () => {
    engineClient.sendAndAwait.mockResolvedValue({
      type: 'ORDER_PLACED',
      payload: {
        orderId: 'order-2',
        executedQty: 0,
        remainingQuantity: 2,
        fills: [],
      },
    });

    const app = createApp(engineClient);
    await request(app)
      .post('/sell-order')
      .send({
        market: 'TATA_INR',
        price: '1000',
        quantity: '2',
        userId: 'seller-1',
      })
      .expect(200);

    expect(engineClient.sendAndAwait).toHaveBeenCalledWith({
      type: CREATE_ORDER,
      data: {
        market: 'TATA_INR',
        price: 1000,
        quantity: 2,
        side: 'sell',
        userId: 'seller-1',
      },
    });
  });

  it('DELETE /buy-order and GET /sell-order/open forward CANCEL_ORDER and GET_OPEN_ORDERS', async () => {
    engineClient.sendAndAwait
      .mockResolvedValueOnce({
        type: 'ORDER_CANCELLED',
        payload: { orderId: 'order-1', executedQty: 0, remainingQty: 1 },
      })
      .mockResolvedValueOnce({
        type: 'OPEN_ORDERS',
        payload: [
          {
            id: 'order-2',
            price: 1000,
            quantity: 2,
            fulfilled_quantity: 0,
            side: 'sell',
            user_id: 'seller-1',
            timestamp: 123,
          },
        ],
      });

    const app = createApp(engineClient);

    const cancelRes = await request(app)
      .delete('/buy-order')
      .send({ market: 'BTC-USD', orderId: 'order-1' })
      .expect(200);
    expect(cancelRes.body).toEqual({
      orderId: 'order-1',
      executedQty: 0,
      remainingQty: 1,
    });
    expect(engineClient.sendAndAwait).toHaveBeenNthCalledWith(1, {
      type: CANCEL_ORDER,
      data: { orderId: 'order-1', market: 'BTC-USD', side: 'buy' },
    });

    const openRes = await request(app)
      .get('/sell-order/open?market=TATA_INR&user_id=seller-1')
      .expect(200);
    expect(openRes.body).toHaveLength(1);
    expect(engineClient.sendAndAwait).toHaveBeenNthCalledWith(2, {
      type: GET_OPEN_ORDERS,
      data: { market: 'TATA_INR', userId: 'seller-1', side: 'sell' },
    });
  });

  it('supports /api/v1/order, /depth, /api/v1/depth, and /on-ramp routes', async () => {
    engineClient.sendAndAwait
      .mockResolvedValueOnce({
        type: 'DEPTH',
        payload: {
          market: 'BTC-USD',
          bids: [{ price: 67250, quantity: 0.4 }],
          asks: [{ price: 67400, quantity: 0.3 }],
        },
      })
      .mockResolvedValueOnce({
        type: 'ON_RAMPED',
        payload: { userId: 'u1', balance: { available: 500, locked: 0 } },
      });

    const app = createApp(engineClient);

    const depthRes = await request(app)
      .get('/api/v1/depth?symbol=BTC-USD')
      .expect(200);
    expect(depthRes.body.market).toBe('BTC-USD');
    expect(engineClient.sendAndAwait).toHaveBeenNthCalledWith(1, {
      type: GET_DEPTH,
      data: { market: 'BTC-USD' },
    });

    const onRampRes = await request(app)
      .post('/on-ramp')
      .send({ user_id: 'u1', amount: 500 })
      .expect(200);
    expect(onRampRes.body).toEqual({
      userId: 'u1',
      balance: { available: 500, locked: 0 },
    });
    expect(engineClient.sendAndAwait).toHaveBeenNthCalledWith(2, {
      type: ON_RAMP,
      data: { userId: 'u1', amount: 500, txnId: undefined },
    });
  });

  it('validates invalid payloads and propagates engine ERROR status codes & timeouts', async () => {
    const app = createApp(engineClient);

    await request(app)
      .post('/buy-order')
      .send({ market: 'BTC-USD', price: -5, quantity: 1, user_id: 'u1' })
      .expect(400);
    expect(engineClient.sendAndAwait).not.toHaveBeenCalled();

    engineClient.sendAndAwait.mockResolvedValueOnce({
      type: 'ERROR',
      payload: { statusCode: 404, message: 'User missing not found.' },
    });
    const notFoundRes = await request(app)
      .post('/buy-order')
      .send({ market: 'BTC-USD', price: 100, quantity: 1, user_id: 'missing' })
      .expect(404);
    expect(notFoundRes.body.message).toBe('User missing not found.');

    engineClient.sendAndAwait.mockRejectedValueOnce(
      new EngineTimeoutError('Engine timed out'),
    );
    await request(app).get('/depth/BTC-USD').expect(504);
  });
});
