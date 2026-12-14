import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { StorageHandler } from '../../infrastructure/in-memory-storage/storage.handler';
import {
  Order,
  Side,
} from '../../infrastructure/in-memory-storage/storage.interface';
import { RedisManager } from '../../infrastructure/redis/redis-manager';
import {
  WsDepthUpdateMessage,
  WsTradeUpdateMessage,
} from '../../infrastructure/redis/redis.interface';
import { CreateTradePayload } from '../create-trade/create-trade.interface';

export interface PlaceOrderPayload {
  quantity: number | string;
  price: number | string;
  market: string;
  user_id?: number | string;
  userId?: number | string;
}

export interface OrderCreatedEvent {
  uuid: string;
  user_id: number | string;
  market: string;
  price: number;
  side: Side;
  quantity: number;
  fulfilled_quantity: number;
}

export interface OrderFillResponse {
  price: string;
  qty: number;
  tradeId: number;
  otherUserId?: number | string;
  markerOrderId: string;
}

export interface PlaceOrderResponse {
  orderId: string;
  executedQty: number;
  remainingQuantity: number;
  fills: OrderFillResponse[];
}

export interface CancelOrderPayload {
  orderId: string;
  market: string;
}

export interface CancelOrderResponse {
  orderId: string;
  executedQty: number;
  remainingQty: number;
}

export interface OpenOrdersQuery {
  market: string;
  user_id?: number | string;
  userId?: number | string;
}

export async function executeSideOrder(
  storageHandler: StorageHandler,
  redisHandler: RedisManager,
  side: Side,
  payload: PlaceOrderPayload,
): Promise<PlaceOrderResponse> {
  const market = payload?.market?.trim();
  const userId = payload?.user_id ?? payload?.userId;
  const price = Number(payload?.price);
  const quantity = Number(payload?.quantity);

  if (!market) {
    throw new BadRequestException('market is required');
  }
  if (userId === undefined || userId === null || String(userId).trim() === '') {
    throw new BadRequestException('user_id is required');
  }
  if (!Number.isFinite(price) || price <= 0) {
    throw new BadRequestException('price must be a positive number');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new BadRequestException('quantity must be a positive number');
  }

  const orderId = randomUUID();
  const {
    fills,
    quantity: orderQuantity,
    fulfilled_quantity,
    executedQty,
    remainingQuantity,
  } = storageHandler.placeOrder({
    id: orderId,
    market,
    side,
    price,
    quantity,
    user_id: userId,
  });

  const createOrderEvent: OrderCreatedEvent = {
    uuid: orderId,
    user_id: userId,
    market,
    price,
    side,
    quantity: orderQuantity,
    fulfilled_quantity,
  };

  await redisHandler.pushMessage('create_order', createOrderEvent);

  const isBuyerMaker = side === 'sell';
  for (const fill of fills) {
    await redisHandler.pushMessage('fill_order', fill);

    const tradeEvent: CreateTradePayload = {
      trade_id: fill.tradeId,
      market,
      price: fill.price,
      quantity: fill.fulfilled_quantity,
      quote_quantity: Number((fill.fulfilled_quantity * fill.price).toFixed(8)),
      is_buyer_maker: isBuyerMaker,
      buy_order_uuid: side === 'buy' ? orderId : fill.id,
      sell_order_uuid: side === 'sell' ? orderId : fill.id,
      timestamp: fill.timestamp,
    };
    await redisHandler.pushMessage('create_trade', tradeEvent);
  }

  const { bids, asks } = storageHandler.getDepthUpdates(
    market,
    side,
    price,
    fills,
  );
  if (bids.length > 0 || asks.length > 0) {
    const depthUpdate: WsDepthUpdateMessage = {
      stream: `depth@${market}`,
      data: {
        a: asks,
        b: bids,
        e: 'depth',
      },
    };
    await redisHandler.publishMessage(`depth@${market}`, depthUpdate);
  }

  for (const fill of fills) {
    const tradeUpdate: WsTradeUpdateMessage = {
      stream: `trade@${market}`,
      data: {
        e: 'trade',
        t: fill.tradeId,
        m: isBuyerMaker,
        p: fill.price.toString(),
        q: fill.fulfilled_quantity.toString(),
        s: market,
      },
    };
    await redisHandler.publishMessage(`trade@${market}`, tradeUpdate);
  }

  return {
    orderId,
    executedQty,
    remainingQuantity,
    fills: fills.map((fill) => ({
      price: fill.price.toString(),
      qty: fill.fulfilled_quantity,
      tradeId: fill.tradeId,
      otherUserId: fill.otherUserId,
      markerOrderId: fill.markerOrderId,
    })),
  };
}

export async function cancelSideOrder(
  storageHandler: StorageHandler,
  redisHandler: RedisManager,
  side: Side,
  payload: CancelOrderPayload,
): Promise<CancelOrderResponse> {
  const orderId = payload?.orderId?.trim();
  const market = payload?.market?.trim();

  if (!orderId) {
    throw new BadRequestException('orderId is required');
  }
  if (!market) {
    throw new BadRequestException('market is required');
  }

  const cancelled = storageHandler.cancelOrder(market, orderId, side);
  if (!cancelled) {
    throw new NotFoundException(`Order ${orderId} not found in ${market}`);
  }

  const remainingQty = Number(
    (cancelled.quantity - cancelled.fulfilled_quantity).toFixed(8),
  );
  const { bids, asks } = storageHandler.getDepthUpdateAtPrice(
    market,
    cancelled.price,
    side,
  );

  const depthUpdate: WsDepthUpdateMessage = {
    stream: `depth@${market}`,
    data: {
      a: asks,
      b: bids,
      e: 'depth',
    },
  };
  await redisHandler.publishMessage(`depth@${market}`, depthUpdate);

  return {
    orderId: cancelled.id,
    executedQty: cancelled.fulfilled_quantity,
    remainingQty,
  };
}

export function getOpenSideOrders(
  storageHandler: StorageHandler,
  side: Side,
  query: OpenOrdersQuery,
): Order[] {
  const market = query?.market?.trim();
  const userId = query?.user_id ?? query?.userId;

  if (!market) {
    throw new BadRequestException('market is required');
  }
  if (userId === undefined || userId === null || String(userId).trim() === '') {
    throw new BadRequestException('user_id is required');
  }

  return storageHandler.getOpenOrders(userId, market, side);
}
