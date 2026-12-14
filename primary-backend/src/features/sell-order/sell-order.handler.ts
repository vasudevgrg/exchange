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
  CancelSellOrderPayload,
  CancelSellOrderResponse,
  OpenSellOrdersQuery,
  SellOrderPayload,
  SellOrderResponse,
} from './sell-order.interface';

@Injectable()
export class SellOrderHandler {
  constructor(
    private readonly storageHandler: StorageHandler,
    private readonly redisHandler: RedisManager,
  ) {}

  handle(payload: SellOrderPayload): Promise<SellOrderResponse> {
    return executeSideOrder(
      this.storageHandler,
      this.redisHandler,
      'sell',
      payload,
    );
  }

  cancel(payload: CancelSellOrderPayload): Promise<CancelSellOrderResponse> {
    return cancelSideOrder(
      this.storageHandler,
      this.redisHandler,
      'sell',
      payload,
    );
  }

  getOpenOrders(query: OpenSellOrdersQuery): Order[] {
    return getOpenSideOrders(this.storageHandler, 'sell', query);
  }
}
