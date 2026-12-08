import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { StorageHandler } from "src/infrastructure/in-memory-storage/storage.handler";
import { RedisManager } from "src/infrastructure/redis/redis-manager";
import { SellOrderCreatedEvent, SellOrderPayload } from "./sell-order.interface";

@Injectable()
export class SellOrderHandler {
    constructor(
        private storageHandler: StorageHandler,
        private redisHandler: RedisManager
    ) {}

    async handle(payload: SellOrderPayload) {
        const { quantity, price, market, user_id } = payload;
        const orderId = randomUUID();

        const {
            fills,
            quantity: orderQuantity,
            fulfilled_quantity,
        } = this.storageHandler.placeOrder({
            id: orderId,
            market,
            side: 'sell',
            price,
            quantity,
            user_id,
        });

        const createOrderEvent: SellOrderCreatedEvent = {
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
