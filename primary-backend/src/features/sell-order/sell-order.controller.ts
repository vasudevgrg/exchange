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
import { SellOrderHandler } from './sell-order.handler';
import {
  CancelSellOrderPayload,
  OpenSellOrdersQuery,
  SellOrderPayload,
} from './sell-order.interface';

@Controller('/sell-order')
export class SellOrderController {
  constructor(private readonly handler: SellOrderHandler) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  handle(@Body() payload: SellOrderPayload) {
    return this.handler.handle(payload);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  cancel(@Body() payload: CancelSellOrderPayload) {
    return this.handler.cancel(payload);
  }

  @Get('open')
  getOpenOrders(@Query() query: OpenSellOrdersQuery) {
    return this.handler.getOpenOrders(query);
  }
}
