import { Injectable } from '@nestjs/common';
import { FillOrderHandler } from "src/features/fill-orders/fill-order.handler";
import { Order } from "src/infrastructure/in-memory-storage/storage.handler";

@Injectable()
export class FillOrderProcessor {
    constructor(
        private readonly handler: FillOrderHandler
    ) {}

    async handleEvent (payload: Order) {
        await this.handler.handle(payload);
    }
}