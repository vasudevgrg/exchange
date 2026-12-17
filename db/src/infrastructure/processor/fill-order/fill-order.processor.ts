import { Injectable } from '@nestjs/common';
import { FillOrderHandler } from '../../../features/fill-orders/fill-order.handler';
import { FillOrderPayload } from '../../../features/fill-orders/fill-order.interface';

@Injectable()
export class FillOrderProcessor {
  constructor(private readonly handler: FillOrderHandler) {}

  async handleEvent(payload: FillOrderPayload): Promise<void> {
    await this.handler.handle(payload);
  }
}
