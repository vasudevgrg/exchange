import { Command, CommandRunner } from 'nest-commander';
import { Logger } from '@nestjs/common';
import { DB_PROCESSOR_QUEUE } from '../redis/redis.interface';
import { RedisManager } from '../redis/redis-manager';
import { SignatureTypes } from '../processor/signatures-types.handler';

@Command({ name: 'handle-messages' })
export class HandleMessagesCommand extends CommandRunner {
  private readonly logger = new Logger(HandleMessagesCommand.name);
  private running = true;

  constructor(
    private readonly redisManager: RedisManager,
    private readonly signatureTypes: SignatureTypes,
  ) {
    super();
  }

  async run(): Promise<void> {
    const stop = () => {
      this.running = false;
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);

    this.logger.log(
      `Listening for messages on Redis queue "${DB_PROCESSOR_QUEUE}"`,
    );

    while (this.running) {
      const item = await this.redisManager.popMessage(DB_PROCESSOR_QUEUE, 5);
      if (!item) {
        continue;
      }

      const { type, data } = item;
      this.logger.log(`Received message of type "${type}"`);
      const processor = this.signatureTypes.signatureTypes[type];

      if (!processor) {
        this.logger.warn(`No message processor registered for type "${type}"`);
        continue;
      }

      try {
        await processor.handleEvent(data);
      } catch (error) {
        this.logger.error(
          `Failed processing message "${type}": ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    }
  }
}
