import { Injectable, Logger } from '@nestjs/common';
import { RedisManager } from '../infrastructure/redis/redis-manager';
import { ENGINE_MESSAGES_QUEUE } from '../types/fromApi';
import { EngineService } from './engine.service';

@Injectable()
export class EngineWorker {
  private readonly logger = new Logger(EngineWorker.name);
  private running = false;

  constructor(
    private readonly redisManager: RedisManager,
    private readonly engineService: EngineService,
  ) {}

  async start(): Promise<void> {
    this.running = true;
    this.logger.log(
      `Engine listening on Redis queue "${ENGINE_MESSAGES_QUEUE}"`,
    );

    while (this.running) {
      try {
        const envelope = await this.redisManager.popApiMessage(
          ENGINE_MESSAGES_QUEUE,
          5,
        );
        if (!envelope) {
          continue;
        }
        await this.engineService.process(envelope);
      } catch (error) {
        if (!this.running) {
          break;
        }
        this.logger.error(
          `Error reading from "${ENGINE_MESSAGES_QUEUE}": ${(error as Error).message}`,
          (error as Error).stack,
        );
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  stop(): void {
    this.running = false;
  }
}
