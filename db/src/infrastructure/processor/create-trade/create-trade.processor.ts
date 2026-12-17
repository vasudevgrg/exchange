import { Injectable } from '@nestjs/common';
import { CreateTradeHandler } from '../../../features/create-trade/create-trade.handler';
import { CreateTradePayload } from '../../../features/create-trade/create-trade.interface';

@Injectable()
export class CreateTradeProcessor {
  constructor(private readonly handler: CreateTradeHandler) {}

  async handleEvent(payload: CreateTradePayload): Promise<void> {
    await this.handler.handle(payload);
  }
}
