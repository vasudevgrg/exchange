export const ENGINE_MESSAGES_QUEUE = 'messages';

export const CREATE_ORDER = 'CREATE_ORDER';
export const CANCEL_ORDER = 'CANCEL_ORDER';
export const ON_RAMP = 'ON_RAMP';
export const GET_OPEN_ORDERS = 'GET_OPEN_ORDERS';
export const GET_DEPTH = 'GET_DEPTH';
export const ADD_USER = 'ADD_USER';

export type Side = 'buy' | 'sell';

export interface OrderFillResponse {
  price: string;
  qty: number;
  tradeId: number;
  otherUserId?: number | string;
  markerOrderId: string;
}

export interface DepthLevel {
  price: number;
  quantity: number;
}

export interface OpenOrder {
  id: string;
  price: number;
  quantity: number;
  fulfilled_quantity: number;
  side?: Side;
  user_id?: number | string;
  timestamp: number;
}

export type MessageFromOrderbook =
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
      payload: OpenOrder[];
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
