import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { StorageHandler } from "src/infrastructure/in-memory-storage/storage.handler";
import { RedisManager } from "src/infrastructure/redis/redis-manager";
import { BuyOrderCreatedEvent, BuyOrderPayload } from "./buy-order.interface";

@Injectable()
export class BuyOrderHandler {
    constructor(
        private storageHandler: StorageHandler,
        private redisHandler: RedisManager
    ) {}

    async handle(payload: BuyOrderPayload) {
        const { quantity, price, market, user_id } = payload;
        const orderId = randomUUID();

        const {
            fills,
            quantity: orderQuantity,
            fulfilled_quantity,
        } = this.storageHandler.placeOrder({
            id: orderId,
            market,
            side: 'buy',
            price,
            quantity,
            user_id,
        });

        const createOrderEvent: BuyOrderCreatedEvent = {
            uuid: orderId,
            user_id,
            market,
            quantity: orderQuantity,
            fulfilled_quantity,
        };

        await this.redisHandler.publishMessage("create_order", createOrderEvent);

        for (const fill of fills) {
            await this.redisHandler.publishMessage("fill_order", fill);
        }
    }
}