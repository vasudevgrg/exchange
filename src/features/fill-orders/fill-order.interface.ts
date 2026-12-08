export interface FillOrderPayload {
  id: string;
  price: number;
  quantity: number;
  fulfilled_quantity: number;
  user_id?: number | string;
  timestamp: number;
}
