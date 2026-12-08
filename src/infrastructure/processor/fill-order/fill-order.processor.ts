import { Injectable } from '@nestjs/common';
import { FillOrderHandler } from "src/features/fill-orders/fill-order.handler";
import { FillOrderPayload } from "src/features/fill-orders/fill-order.interface";

@Injectable()
export class FillOrderProcessor {
    constructor(
        private readonly handler: FillOrderHandler
    ) {}

    async handleEvent (payload: FillOrderPayload) {
        await this.handler.handle(payload);
    }
}