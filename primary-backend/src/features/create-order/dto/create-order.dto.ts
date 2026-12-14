export class CreateOrderDto {
  uuid?: string;
  user_id: number | string;
  market_id?: number;
  market?: string;
  price?: number;
  side?: 'buy' | 'sell';
  quantity: number;
  fulfilled_quantity?: number;
}
