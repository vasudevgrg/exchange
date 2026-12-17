import { Injectable } from '@nestjs/common';
import { CreateOrderProcessor } from './create-order/create-order.processor';
import { CreateTradeProcessor } from './create-trade/create-trade.processor';
import { FillOrderProcessor } from './fill-order/fill-order.processor';

@Injectable()
export class SignatureTypes {
  constructor(
    private readonly createOrderProcessor: CreateOrderProcessor,
    private readonly fillOrderProcessor: FillOrderProcessor,
    private readonly createTradeProcessor: CreateTradeProcessor,
  ) {}

  public readonly signatureTypes: Record<
    string,
    { handleEvent: (payload: any) => Promise<void> }
  > = {
    create_order: this.createOrderProcessor,
    fill_order: this.fillOrderProcessor,
    create_trade: this.createTradeProcessor,
  };
}
