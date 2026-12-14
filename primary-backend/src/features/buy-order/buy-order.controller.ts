import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { BuyOrderHandler } from './buy-order.handler';
import {
  BuyOrderPayload,
  CancelBuyOrderPayload,
  OpenBuyOrdersQuery,
} from './buy-order.interface';

@Controller('/buy-order')
export class BuyOrderController {
  constructor(private readonly handler: BuyOrderHandler) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  handle(@Body() payload: BuyOrderPayload) {
    return this.handler.handle(payload);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  cancel(@Body() payload: CancelBuyOrderPayload) {
    return this.handler.cancel(payload);
  }

  @Get('open')
  getOpenOrders(@Query() query: OpenBuyOrdersQuery) {
    return this.handler.getOpenOrders(query);
  }
}
