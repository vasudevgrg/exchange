export interface BuyOrderPayload {
  quantity: number;
  price: number;
  market: string;
  user_id: number | string;
}

export interface BuyOrderCreatedEvent {
  uuid: string;
  user_id: number | string;
  market: string;
  quantity: number;
  fulfilled_quantity: number;
}
