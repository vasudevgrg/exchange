import { Module } from "@nestjs/common";
import { StorageModule } from "src/infrastructure/in-memory-storage/storage.module";
import { SellOrderHandler } from "./sell-order.handler";
import { SellOrderController } from "./sell-order.controller";
import { RedisModule } from "src/infrastructure/redis/redis.module";

@Module({
  imports: [StorageModule, RedisModule],
  controllers: [SellOrderController],
  providers: [SellOrderHandler],
})
export class SellOrderModule {}
