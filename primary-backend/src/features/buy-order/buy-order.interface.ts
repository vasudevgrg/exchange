import {
  CancelOrderPayload,
  CancelOrderResponse,
  OpenOrdersQuery,
  OrderCreatedEvent,
  PlaceOrderPayload,
  PlaceOrderResponse,
} from '../shared/order-execution.helper';

export type BuyOrderPayload = PlaceOrderPayload;
export type BuyOrderCreatedEvent = OrderCreatedEvent;
export type BuyOrderResponse = PlaceOrderResponse;
export type CancelBuyOrderPayload = CancelOrderPayload;
export type CancelBuyOrderResponse = CancelOrderResponse;
export type OpenBuyOrdersQuery = OpenOrdersQuery;
