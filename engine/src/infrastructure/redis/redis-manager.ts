import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createClient } from 'redis';
import {
  DB_PROCESSOR_QUEUE,
  DbQueueMessage,
  ENGINE_MESSAGES_QUEUE,
  EngineRequestEnvelope,
  MessageToApi,
  WsMessage,
} from './redis.interface';

@Injectable()
export class RedisManager implements OnModuleDestroy {
  private readonly logger = new Logger(RedisManager.name);
  private readonly client: ReturnType<typeof createClient>;
  private readonly queueConsumer: ReturnType<typeof createClient>;
  private clientConnection: Promise<void> | undefined;
  private queueConsumerConnection: Promise<void> | undefined;

  constructor() {
    const clientConfig = {
      socket: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number.parseInt(process.env.REDIS_PORT ?? '6379', 10),
      },
      password: process.env.REDIS_PASSWORD || undefined,
    };

    this.client = createClient(clientConfig);
    this.queueConsumer = createClient(clientConfig);

    this.client.on('error', (error) => {
      this.logger.error('Redis client error', error);
    });
    this.queueConsumer.on('error', (error) => {
      this.logger.error('Redis queue consumer error', error);
    });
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

  async publishMessage(channel: string, message: WsMessage): Promise<void> {
    await this.connectClient();
    await this.client.publish(channel, JSON.stringify(message));
  }

  async sendToApi(clientId: string, message: MessageToApi): Promise<void> {
    await this.connectClient();
    await this.client.publish(clientId, JSON.stringify(message));
  }

  async popApiMessage(
    queue: string = ENGINE_MESSAGES_QUEUE,
    timeoutSeconds: number = 5,
  ): Promise<EngineRequestEnvelope | null> {
    await this.connectQueueConsumer();
    const result = await this.queueConsumer.brPop(queue, timeoutSeconds);
    if (!result) {
      return null;
    }
    return JSON.parse(result.element.toString()) as EngineRequestEnvelope;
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
      this.queueConsumer.isOpen
        ? this.queueConsumer.disconnect()
        : Promise.resolve(),
    ]);
  }
}
