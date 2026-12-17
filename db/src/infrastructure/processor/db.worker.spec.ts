jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { DbWorker } from './db.worker';

describe('DbWorker', () => {
  it('dispatches create_order, fill_order, and create_trade messages to their processors', async () => {
    const createOrderProcessor = { handleEvent: jest.fn().mockResolvedValue(undefined) };
    const fillOrderProcessor = { handleEvent: jest.fn().mockResolvedValue(undefined) };
    const createTradeProcessor = { handleEvent: jest.fn().mockResolvedValue(undefined) };

    const worker = new DbWorker(
      {} as any,
      {
        signatureTypes: {
          create_order: createOrderProcessor,
          fill_order: fillOrderProcessor,
          create_trade: createTradeProcessor,
        },
      } as any,
    );

    await worker.processMessage({
      type: 'create_order',
      data: { uuid: 'o1', user_id: 1, market: 'BTC-USD', quantity: 1 },
    });
    await worker.processMessage({
      type: 'fill_order',
      data: { id: 'o1', price: 100, quantity: 1, fulfilled_quantity: 1, timestamp: 1 },
    });
    await worker.processMessage({
      type: 'create_trade',
      data: {
        market: 'BTC-USD',
        price: 100,
        quantity: 1,
        quote_quantity: 100,
        is_buyer_maker: false,
        buy_order_uuid: 'o1',
        sell_order_uuid: 'o2',
        timestamp: 1,
      },
    });
    await worker.processMessage({
      type: 'unknown_event',
      data: {},
    });

    expect(createOrderProcessor.handleEvent).toHaveBeenCalledTimes(1);
    expect(fillOrderProcessor.handleEvent).toHaveBeenCalledTimes(1);
    expect(createTradeProcessor.handleEvent).toHaveBeenCalledTimes(1);
  });
});
