import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Market } from './domain/market.entity';
import { Order } from './domain/order.entity';
import { OutboxMessage } from './domain/outbox-message.entity';
import { Trade } from './domain/trade.entity';
import { User } from './domain/user.entity';
import { ConsumeMessagesModule } from './features/consume-messages/consume-messages.module';
import { CreateOrderModule } from './features/create-order/create-order.module';
import { CreateTradeModule } from './features/create-trade/create-trade.module';
import { CreateUserModule } from './features/create-user/create-user.module';
import { FillOrdersModule } from './features/fill-orders/fill-orders.module';
import configuration from './infrastructure/database/typeorm.config';
import { DbWorkerModule } from './infrastructure/processor/db-worker.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      envFilePath: [`.env.${process.env.NODE_ENV}`, '.env'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow<string>('database.host'),
        port: config.getOrThrow<number>('database.port'),
        username: config.getOrThrow<string>('database.user'),
        password: config.getOrThrow<string>('database.password'),
        database: config.getOrThrow<string>('database.name'),
        entities: [User, Market, Order, Trade, OutboxMessage],
        synchronize: false,
      }),
    }),
    CreateOrderModule,
    CreateTradeModule,
    CreateUserModule,
    FillOrdersModule,
    ConsumeMessagesModule,
    DbWorkerModule,
  ],
})
export class AppModule {}
