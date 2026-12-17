import {
  ADD_USER,
  CANCEL_ORDER,
  CREATE_ORDER,
  GET_DEPTH,
  GET_OPEN_ORDERS,
  ON_RAMP,
  Side,
} from './index';

export type MessageToEngine =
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
