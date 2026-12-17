import { Injectable } from '@nestjs/common';
import { CreateOrderHandler } from '../../../features/create-order/create-order.handler';
import { CreateOrderDto } from '../../../features/create-order/dto/create-order.dto';

@Injectable()
export class CreateOrderProcessor {
  constructor(private readonly handler: CreateOrderHandler) {}

  async handleEvent(payload: CreateOrderDto): Promise<void> {
    await this.handler.handle(payload);
  }
}
