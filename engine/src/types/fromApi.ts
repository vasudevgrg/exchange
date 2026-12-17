import { Side } from '../infrastructure/in-memory-storage/storage.interface';

export const ENGINE_MESSAGES_QUEUE = 'messages';

export const CREATE_ORDER = 'CREATE_ORDER';
export const CANCEL_ORDER = 'CANCEL_ORDER';
export const ON_RAMP = 'ON_RAMP';
export const GET_DEPTH = 'GET_DEPTH';
export const GET_OPEN_ORDERS = 'GET_OPEN_ORDERS';
export const ADD_USER = 'ADD_USER';

export type MessageFromApi =
  | {
      type: typeof CREATE_ORDER;
      data: {
        market: string;
        price: number | string;
        quantity: number | string;
        side: Side;
        userId: number | string;
      };
    }
  | {
      type: typeof CANCEL_ORDER;
      data: {
        orderId: string;
        market: string;
        side?: Side;
      };
    }
  | {
      type: typeof ON_RAMP;
      data: {
        amount: number | string;
        userId: number | string;
        txnId?: string;
      };
    }
  | {
      type: typeof GET_DEPTH;
      data: {
        market: string;
      };
    }
  | {
      type: typeof GET_OPEN_ORDERS;
      data: {
        userId: number | string;
        market: string;
        side?: Side;
      };
    }
  | {
      type: typeof ADD_USER;
      data: {
        uuid: string;
        balance?: number;
      };
    };

export interface EngineRequestEnvelope {
  clientId: string;
  message: MessageFromApi;
}
