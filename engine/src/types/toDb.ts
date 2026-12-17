import { Side } from '../infrastructure/in-memory-storage/storage.interface';

export const DB_PROCESSOR_QUEUE = 'db_processor';

export interface DbQueueMessage<T = any> {
  type: string;
  data: T;
}

export interface OrderCreatedDbEvent {
  uuid: string;
  user_id: number | string;
  market: string;
  price: number;
  side: Side;
  quantity: number;
  fulfilled_quantity: number;
}

export interface CreateTradeDbEvent {
  trade_id?: number;
  market: string;
  market_id?: number;
  price: number;
  quantity: number;
  quote_quantity: number;
  is_buyer_maker: boolean;
  buy_order_uuid: string;
  sell_order_uuid: string;
  timestamp: number;
}
