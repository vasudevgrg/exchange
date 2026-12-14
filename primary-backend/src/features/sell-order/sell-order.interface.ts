import {
  CancelOrderPayload,
  CancelOrderResponse,
  OpenOrdersQuery,
  OrderCreatedEvent,
  PlaceOrderPayload,
  PlaceOrderResponse,
} from '../shared/order-execution.helper';

export type SellOrderPayload = PlaceOrderPayload;
export type SellOrderCreatedEvent = OrderCreatedEvent;
export type SellOrderResponse = PlaceOrderResponse;
export type CancelSellOrderPayload = CancelOrderPayload;
export type CancelSellOrderResponse = CancelOrderResponse;
export type OpenSellOrdersQuery = OpenOrdersQuery;
