export interface FillOrderPayload {
  id: string;
  markerOrderId?: string;
  price: number;
  quantity: number;
  fulfilled_quantity: number;
  qty?: number;
  tradeId?: number;
  user_id?: number | string;
  otherUserId?: number | string;
  timestamp: number;
}
