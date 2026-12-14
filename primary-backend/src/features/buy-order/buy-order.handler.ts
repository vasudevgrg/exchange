import { Injectable } from '@nestjs/common';
import { StorageHandler } from '../../infrastructure/in-memory-storage/storage.handler';
import { Order } from '../../infrastructure/in-memory-storage/storage.interface';
import { RedisManager } from '../../infrastructure/redis/redis-manager';
import {
  cancelSideOrder,
  executeSideOrder,
  getOpenSideOrders,
} from '../shared/order-execution.helper';
import {
  BuyOrderPayload,
  BuyOrderResponse,
  CancelBuyOrderPayload,
  CancelBuyOrderResponse,
  OpenBuyOrdersQuery,
} from './buy-order.interface';

@Injectable()
export class BuyOrderHandler {
  constructor(
    private readonly storageHandler: StorageHandler,
    private readonly redisHandler: RedisManager,
  ) {}

  handle(payload: BuyOrderPayload): Promise<BuyOrderResponse> {
    return executeSideOrder(
      this.storageHandler,
      this.redisHandler,
      'buy',
      payload,
    );
  }

  cancel(payload: CancelBuyOrderPayload): Promise<CancelBuyOrderResponse> {
    return cancelSideOrder(
      this.storageHandler,
      this.redisHandler,
      'buy',
      payload,
    );
  }

  getOpenOrders(query: OpenBuyOrdersQuery): Order[] {
    return getOpenSideOrders(this.storageHandler, 'buy', query);
  }
}
