export interface CreateTradePayload {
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
