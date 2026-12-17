import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { StorageHandler } from '../infrastructure/in-memory-storage/storage.handler';
import { Side } from '../infrastructure/in-memory-storage/storage.interface';
import { RedisManager } from '../infrastructure/redis/redis-manager';
import {
  ADD_USER,
  CANCEL_ORDER,
  CREATE_ORDER,
  EngineRequestEnvelope,
  GET_DEPTH,
  GET_OPEN_ORDERS,
  ON_RAMP,
} from '../types/fromApi';
import { CreateTradeDbEvent, OrderCreatedDbEvent } from '../types/toDb';
import { WsDepthUpdateMessage, WsTradeUpdateMessage } from '../types/toWs';

@Injectable()
export class EngineService {
  private readonly logger = new Logger(EngineService.name);

  constructor(
    private readonly storageHandler: StorageHandler,
    private readonly redisManager: RedisManager,
  ) {}

  async process({ clientId, message }: EngineRequestEnvelope): Promise<void> {
    try {
      switch (message.type) {
        case CREATE_ORDER: {
          const result = await this.createOrder(
            message.data.market,
            message.data.price,
            message.data.quantity,
            message.data.side,
            message.data.userId,
          );
          await this.redisManager.sendToApi(clientId, {
            type: 'ORDER_PLACED',
            payload: result,
          });
          break;
        }

        case CANCEL_ORDER: {
          const result = await this.cancelOrder(
            message.data.market,
            message.data.orderId,
            message.data.side,
          );
          await this.redisManager.sendToApi(clientId, {
            type: 'ORDER_CANCELLED',
            payload: result,
          });
          break;
        }

        case GET_OPEN_ORDERS: {
          const market = message.data.market?.trim();
          const userId = message.data.userId;
          if (!market) {
            throw new BadRequestException('market is required');
          }
          if (
            userId === undefined ||
            userId === null ||
            String(userId).trim() === ''
          ) {
            throw new BadRequestException('user_id is required');
          }
          const openOrders = this.storageHandler.getOpenOrders(
            userId,
            market,
            message.data.side,
          );
          await this.redisManager.sendToApi(clientId, {
            type: 'OPEN_ORDERS',
            payload: openOrders,
          });
          break;
        }

        case GET_DEPTH: {
          const market = message.data.market?.trim();
          if (!market) {
            throw new BadRequestException('market is required');
          }
          const { bids, asks } = this.storageHandler.getDepth(market);
          await this.redisManager.sendToApi(clientId, {
            type: 'DEPTH',
            payload: { market, bids, asks },
          });
          break;
        }

        case ON_RAMP: {
          const userId = message.data.userId;
          const amount = Number(message.data.amount);
          const account = this.storageHandler.onRamp(userId, amount);
          await this.redisManager.sendToApi(clientId, {
            type: 'ON_RAMPED',
            payload: {
              userId,
              balance: account.balance,
            },
          });
          break;
        }

        case ADD_USER: {
          const balance = Number(message.data.balance ?? 0);
          this.storageHandler.addUser({
            uuid: message.data.uuid,
            balance,
          });
          await this.redisManager.sendToApi(clientId, {
            type: 'USER_ADDED',
            payload: {
              uuid: message.data.uuid,
              balance,
            },
          });
          break;
        }

        default: {
          throw new BadRequestException('Unsupported engine message type');
        }
      }
    } catch (error) {
      const statusCode =
        error instanceof HttpException ? error.getStatus() : 500;
      const errorMessage =
        error instanceof Error ? error.message : 'Internal engine error';
      this.logger.warn(
        `Engine error (${statusCode}) for ${message?.type}: ${errorMessage}`,
      );
      await this.redisManager.sendToApi(clientId, {
        type: 'ERROR',
        payload: {
          statusCode,
          message: errorMessage,
        },
      });
    }
  }

  private async createOrder(
    rawMarket: string,
    rawPrice: number | string,
    rawQuantity: number | string,
    side: Side,
    userId: number | string,
  ) {
    const market = rawMarket?.trim();
    const price = Number(rawPrice);
    const quantity = Number(rawQuantity);

    if (!market) {
      throw new BadRequestException('market is required');
    }
    if (
      userId === undefined ||
      userId === null ||
      String(userId).trim() === ''
    ) {
      throw new BadRequestException('user_id is required');
    }
    if (side !== 'buy' && side !== 'sell') {
      throw new BadRequestException('side must be "buy" or "sell"');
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
    } = this.storageHandler.placeOrder({
      id: orderId,
      market,
      side,
      price,
      quantity,
      user_id: userId,
    });

    const createOrderEvent: OrderCreatedDbEvent = {
      uuid: orderId,
      user_id: userId,
      market,
      price,
      side,
      quantity: orderQuantity,
      fulfilled_quantity,
    };

    await this.redisManager.pushMessage('create_order', createOrderEvent);

    const isBuyerMaker = side === 'sell';
    for (const fill of fills) {
      await this.redisManager.pushMessage('fill_order', fill);

      const tradeEvent: CreateTradeDbEvent = {
        trade_id: fill.tradeId,
        market,
        price: fill.price,
        quantity: fill.fulfilled_quantity,
        quote_quantity: Number(
          (fill.fulfilled_quantity * fill.price).toFixed(8),
        ),
        is_buyer_maker: isBuyerMaker,
        buy_order_uuid: side === 'buy' ? orderId : fill.id,
        sell_order_uuid: side === 'sell' ? orderId : fill.id,
        timestamp: fill.timestamp,
      };
      await this.redisManager.pushMessage('create_trade', tradeEvent);
    }

    const { bids, asks } = this.storageHandler.getDepthUpdates(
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
      await this.redisManager.publishMessage(`depth@${market}`, depthUpdate);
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
      await this.redisManager.publishMessage(`trade@${market}`, tradeUpdate);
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

  private async cancelOrder(
    rawMarket: string,
    rawOrderId: string,
    side?: Side,
  ) {
    const market = rawMarket?.trim();
    const orderId = rawOrderId?.trim();

    if (!orderId) {
      throw new BadRequestException('orderId is required');
    }
    if (!market) {
      throw new BadRequestException('market is required');
    }

    const cancelled = this.storageHandler.cancelOrder(market, orderId, side);
    if (!cancelled) {
      throw new NotFoundException(`Order ${orderId} not found in ${market}`);
    }

    const remainingQty = Number(
      (cancelled.quantity - cancelled.fulfilled_quantity).toFixed(8),
    );
    const { bids, asks } = this.storageHandler.getDepthUpdateAtPrice(
      market,
      cancelled.price,
      cancelled.side,
    );

    const depthUpdate: WsDepthUpdateMessage = {
      stream: `depth@${market}`,
      data: {
        a: asks,
        b: bids,
        e: 'depth',
      },
    };
    await this.redisManager.publishMessage(`depth@${market}`, depthUpdate);

    return {
      orderId: cancelled.id,
      executedQty: cancelled.fulfilled_quantity,
      remainingQty,
    };
  }
}
