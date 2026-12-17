import {
  DepthLevel,
  Order,
} from '../infrastructure/in-memory-storage/storage.interface';

export interface OrderFillResponse {
  price: string;
  qty: number;
  tradeId: number;
  otherUserId?: number | string;
  markerOrderId: string;
}

export type MessageToApi =
  | {
      type: 'DEPTH';
      payload: {
        market: string;
        bids: DepthLevel[];
        asks: DepthLevel[];
      };
    }
  | {
      type: 'ORDER_PLACED';
      payload: {
        orderId: string;
        executedQty: number;
        remainingQuantity: number;
        fills: OrderFillResponse[];
      };
    }
  | {
      type: 'ORDER_CANCELLED';
      payload: {
        orderId: string;
        executedQty: number;
        remainingQty: number;
      };
    }
  | {
      type: 'OPEN_ORDERS';
      payload: Order[];
    }
  | {
      type: 'ON_RAMPED';
      payload: {
        userId: number | string;
        balance: {
          available: number;
          locked: number;
        };
      };
    }
  | {
      type: 'USER_ADDED';
      payload: {
        uuid: string;
        balance: number;
      };
    }
  | {
      type: 'ERROR';
      payload: {
        statusCode: number;
        message: string;
      };
    };
