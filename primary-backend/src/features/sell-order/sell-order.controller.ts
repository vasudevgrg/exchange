import { Body, Controller, HttpStatus, Post, Res } from "@nestjs/common";
import { SellOrderHandler } from "./sell-order.handler";
import { SellOrderPayload } from "./sell-order.interface";
import { Response } from "express";

@Controller('/sell-order')
export class SellOrderController {
    constructor(
        private readonly handler: SellOrderHandler
    ) {}

    @Post()
    async handle(
        @Body() payload: SellOrderPayload,
        @Res() res: Response
    ) {
        await this.handler.handle(payload);
        return res.status(HttpStatus.OK).json('order placed successfully');
    }
}
