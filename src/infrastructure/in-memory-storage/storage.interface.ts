export type Side = 'buy' | 'sell';

export interface Order {
  id: string;
  price: number;
  quantity: number;
  fulfilled_quantity: number;
  user_id?: number | string;
  timestamp: number;
}

export interface MarketOrders {
  buy: Order[];
  sell: Order[];
}

export interface AssetBalance {
  available: number;
  locked: number;
}

export interface UserAccount {
  stocks: Record<string, AssetBalance>;
  balance: AssetBalance;
}

export interface StorageSnapshot {
  storage: Record<string, MarketOrders>;
  users: Record<string, UserAccount>;
}

export interface PlaceOrderParams {
  id: string;
  market: string;
  side: Side;
  price: number;
  quantity: number;
  user_id: number | string;
}

export interface TakeOrdersResult {
  fills: Order[];
  remaining: number;
}

export interface PlaceOrderResult {
  fills: Order[];
  quantity: number;
  fulfilled_quantity: number;
  remainingQuantity: number;
}

export interface AddUserParams {
  uuid: string;
  available?: number;
  balance?: number;
}

export interface DepthLevel {
  price: number;
  quantity: number;
}

export interface MarketDepth {
  bids: DepthLevel[];
  asks: DepthLevel[];
}
