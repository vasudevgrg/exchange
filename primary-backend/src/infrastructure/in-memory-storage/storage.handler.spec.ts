import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StorageHandler } from './storage.handler';

describe('StorageHandler', () => {
  let storage: StorageHandler;

  beforeEach(() => {
    storage = new StorageHandler();
    storage.uploadScreeenshot(
      {},
      {
        buyer: {
          stocks: {},
          balance: { available: 10000, locked: 0 },
        },
        seller: {
          stocks: {
            'TATA_INR': { available: 10, locked: 0 },
          },
          balance: { available: 1000, locked: 0 },
        },
      },
    );
  });

  it('places resting buy order and locks quote funds', () => {
    const result = storage.placeOrder({
      id: 'buy-1',
      market: 'TATA_INR',
      side: 'buy',
      price: 100,
      quantity: 5,
      user_id: 'buyer',
    });

    expect(result.executedQty).toBe(0);
    expect(result.remainingQuantity).toBe(5);
    expect(result.fills).toEqual([]);
    expect(storage.getUserBalance('buyer')?.balance).toEqual({
      available: 9500,
      locked: 500,
    });
    expect(storage.getDepth('TATA_INR')).toEqual({
      bids: [{ price: 100, quantity: 5 }],
      asks: [],
    });
  });

  it('matches buy order against resting sell orders with price improvement refund and sequential tradeIds', () => {
    storage.placeOrder({
      id: 'sell-1',
      market: 'TATA_INR',
      side: 'sell',
      price: 100,
      quantity: 2,
      user_id: 'seller',
    });
    storage.placeOrder({
      id: 'sell-2',
      market: 'TATA_INR',
      side: 'sell',
      price: 105,
      quantity: 3,
      user_id: 'seller',
    });

    const result = storage.placeOrder({
      id: 'buy-1',
      market: 'TATA_INR',
      side: 'buy',
      price: 110,
      quantity: 4,
      user_id: 'buyer',
    });

    expect(result.executedQty).toBe(4);
    expect(result.remainingQuantity).toBe(0);
    expect(result.fills).toHaveLength(2);
    expect(result.fills[0]).toMatchObject({
      id: 'sell-1',
      markerOrderId: 'sell-1',
      price: 100,
      fulfilled_quantity: 2,
      qty: 2,
      tradeId: 1,
      user_id: 'seller',
      otherUserId: 'seller',
    });
    expect(result.fills[1]).toMatchObject({
      id: 'sell-2',
      markerOrderId: 'sell-2',
      price: 105,
      fulfilled_quantity: 2,
      qty: 2,
      tradeId: 2,
      user_id: 'seller',
      otherUserId: 'seller',
    });

    // Buyer locked 4 * 110 = 440, spent 2*100 + 2*105 = 410, refunded 30
    expect(storage.getUserBalance('buyer')?.balance).toEqual({
      available: 9590,
      locked: 0,
    });
    expect(storage.getUserBalance('buyer')?.stocks['TATA_INR']).toEqual({
      available: 4,
      locked: 0,
    });

    // Seller earned 410, still has 1 TATA locked on sell-2
    expect(storage.getUserBalance('seller')?.balance).toEqual({
      available: 1410,
      locked: 0,
    });
    expect(storage.getUserBalance('seller')?.stocks['TATA_INR']).toEqual({
      available: 5,
      locked: 1,
    });

    // Depth updates emit "0" for fully depleted ask 100 and "1" for partially filled ask 105
    expect(
      storage.getDepthUpdates('TATA_INR', 'buy', 110, result.fills),
    ).toEqual({
      asks: [
        ['100', '0'],
        ['105', '1'],
      ],
      bids: [],
    });
  });

  it('handles floating point decimal quantities without precision drift', () => {
    storage.uploadScreeenshot(
      {},
      {
        buyer: {
          stocks: {},
          balance: { available: 1000, locked: 0 },
        },
        seller: {
          stocks: {
            'BTC-USD': { available: 0.3, locked: 0 },
          },
          balance: { available: 0, locked: 0 },
        },
      },
    );

    storage.placeOrder({
      id: 'sell-1',
      market: 'BTC-USD',
      side: 'sell',
      price: 100,
      quantity: 0.1,
      user_id: 'seller',
    });
    storage.placeOrder({
      id: 'sell-2',
      market: 'BTC-USD',
      side: 'sell',
      price: 100,
      quantity: 0.2,
      user_id: 'seller',
    });

    expect(storage.getUserBalance('seller')?.stocks['BTC-USD']).toEqual({
      available: 0,
      locked: 0.3,
    });

    const buyResult = storage.placeOrder({
      id: 'buy-1',
      market: 'BTC-USD',
      side: 'buy',
      price: 100,
      quantity: 0.3,
      user_id: 'buyer',
    });

    expect(buyResult.executedQty).toBe(0.3);
    expect(buyResult.remainingQuantity).toBe(0);
    expect(storage.getDepth('BTC-USD')).toEqual({ bids: [], asks: [] });
  });

  it('cancels open orders and releases remaining locked funds/stock', () => {
    storage.placeOrder({
      id: 'buy-1',
      market: 'TATA_INR',
      side: 'buy',
      price: 100,
      quantity: 5,
      user_id: 'buyer',
    });
    storage.placeOrder({
      id: 'sell-1',
      market: 'TATA_INR',
      side: 'sell',
      price: 100,
      quantity: 2,
      user_id: 'seller',
    });

    // 2 filled, 3 remaining locked (300)
    const cancelled = storage.cancelOrder('TATA_INR', 'buy-1', 'buy');
    expect(cancelled).not.toBeNull();
    expect(cancelled?.fulfilled_quantity).toBe(2);
    expect(storage.getUserBalance('buyer')?.balance).toEqual({
      available: 9800,
      locked: 0,
    });
    expect(storage.getOpenOrders('buyer', 'TATA_INR', 'buy')).toEqual([]);
  });

  it('throws NotFoundException for unknown user and BadRequestException for insufficient balance/stock', () => {
    expect(() =>
      storage.placeOrder({
        id: 'x',
        market: 'TATA_INR',
        side: 'buy',
        price: 100,
        quantity: 1,
        user_id: 'missing',
      }),
    ).toThrow(NotFoundException);

    expect(() =>
      storage.placeOrder({
        id: 'x',
        market: 'TATA_INR',
        side: 'buy',
        price: 100000,
        quantity: 1,
        user_id: 'buyer',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      storage.placeOrder({
        id: 'x',
        market: 'TATA_INR',
        side: 'sell',
        price: 100,
        quantity: 100,
        user_id: 'seller',
      }),
    ).toThrow(BadRequestException);
  });

  it('supports onRamp for existing and new users', () => {
    storage.onRamp('buyer', 500);
    expect(storage.getUserBalance('buyer')?.balance.available).toBe(10500);

    storage.onRamp('new-user', 2500);
    expect(storage.getUserBalance('new-user')?.balance).toEqual({
      available: 2500,
      locked: 0,
    });
  });
});
