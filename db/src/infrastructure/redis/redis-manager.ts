import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createClient } from 'redis';
import {
  DB_PROCESSOR_QUEUE,
  DbQueueMessage,
  RedisMessage,
} from './redis.interface';

@Injectable()
export class RedisManager implements OnModuleDestroy {
  private readonly logger = new Logger(RedisManager.name);
  private readonly client: ReturnType<typeof createClient>;
  private readonly subscriber: ReturnType<typeof createClient>;
  private readonly queueConsumer: ReturnType<typeof createClient>;
  private clientConnection: Promise<void> | undefined;
  private subscriberConnection: Promise<void> | undefined;
  private queueConsumerConnection: Promise<void> | undefined;

  constructor() {
    const clientConfig = {
      socket: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number.parseInt(process.env.REDIS_PORT ?? '6379', 10),
      },
      password: process.env.REDIS_PASSWORD,
    };

    this.client = createClient(clientConfig);
    this.subscriber = createClient(clientConfig);
    this.queueConsumer = createClient(clientConfig);

    this.client.on('error', (error) => {
      this.logger.error('Redis client error', error);
    });
    this.subscriber.on('error', (error) => {
      this.logger.error('Redis subscriber error', error);
    });
    this.queueConsumer.on('error', (error) => {
      this.logger.error('Redis queue consumer error', error);
    });
  }

  async publishMessage(channel: string, message: unknown): Promise<void> {
    await this.connectClient();
    await this.client.publish(channel, JSON.stringify(message));
  }

  async pushMessage<T = unknown>(
    type: string,
    data: T,
    queue: string = DB_PROCESSOR_QUEUE,
  ): Promise<void> {
    await this.connectClient();
    const payload: DbQueueMessage<T> = { type, data };
    await this.client.lPush(queue, JSON.stringify(payload));
  }

  async popMessage<T = any>(
    queue: string = DB_PROCESSOR_QUEUE,
    timeoutSeconds: number = 0,
  ): Promise<DbQueueMessage<T> | null> {
    await this.connectQueueConsumer();
    const result = await this.queueConsumer.brPop(queue, timeoutSeconds);
    if (!result) {
      return null;
    }
    return JSON.parse(result.element.toString()) as DbQueueMessage<T>;
  }

  async consumeMessages(pattern: string = '*'): Promise<RedisMessage> {
    await this.connectSubscriber();

    return new Promise((resolve, reject) => {
      this.subscriber
        .pSubscribe(pattern, (message, channel) => {
          resolve({ message, channel });
        })
        .catch(reject);
    });
  }

  private async connectClient(): Promise<void> {
    if (!this.clientConnection) {
      this.clientConnection = this.client
        .connect()
        .then(() => undefined)
        .catch((error: unknown) => {
          this.clientConnection = undefined;
          throw error;
        });
    }
    await this.clientConnection;
  }

  private async connectSubscriber(): Promise<void> {
    if (!this.subscriberConnection) {
      this.subscriberConnection = this.subscriber
        .connect()
        .then(() => undefined)
        .catch((error: unknown) => {
          this.subscriberConnection = undefined;
          throw error;
        });
    }
    await this.subscriberConnection;
  }

  private async connectQueueConsumer(): Promise<void> {
    if (!this.queueConsumerConnection) {
      this.queueConsumerConnection = this.queueConsumer
        .connect()
        .then(() => undefined)
        .catch((error: unknown) => {
          this.queueConsumerConnection = undefined;
          throw error;
        });
    }
    await this.queueConsumerConnection;
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.client.isOpen ? this.client.quit() : Promise.resolve(),
      this.subscriber.isOpen ? this.subscriber.quit() : Promise.resolve(),
      this.queueConsumer.isOpen
        ? this.queueConsumer.disconnect()
        : Promise.resolve(),
    ]);
  }
}
