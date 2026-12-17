import { Injectable, Logger } from '@nestjs/common';
import { DB_PROCESSOR_QUEUE, DbQueueMessage } from '../redis/redis.interface';
import { RedisManager } from '../redis/redis-manager';
import { SignatureTypes } from './signatures-types.handler';

@Injectable()
export class DbWorker {
  private readonly logger = new Logger(DbWorker.name);
  private running = false;

  constructor(
    private readonly redisManager: RedisManager,
    private readonly signatureTypes: SignatureTypes,
  ) {}

  async processMessage(item: DbQueueMessage): Promise<void> {
    const { type, data } = item;
    this.logger.log(`Received message of type "${type}"`);
    const processor = this.signatureTypes.signatureTypes[type];

    if (!processor) {
      this.logger.warn(`No message processor registered for type "${type}"`);
      return;
    }

    await processor.handleEvent(data);
  }

  async start(): Promise<void> {
    this.running = true;
    this.logger.log(
      `DB worker listening on Redis queue "${DB_PROCESSOR_QUEUE}"`,
    );

    while (this.running) {
      try {
        const item = await this.redisManager.popMessage(DB_PROCESSOR_QUEUE, 5);
        if (!item) {
          continue;
        }
        await this.processMessage(item);
      } catch (error) {
        if (!this.running) {
          break;
        }
        this.logger.error(
          `Failed processing message: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    }
  }

  stop(): void {
    this.running = false;
  }
}
