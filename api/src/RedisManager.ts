import { randomUUID } from 'node:crypto';
import { createClient } from 'redis';
import { ENGINE_MESSAGES_QUEUE, MessageFromOrderbook } from './types';
import { MessageToEngine } from './types/to';

export interface EngineClient {
  sendAndAwait(message: MessageToEngine): Promise<MessageFromOrderbook>;
}

export class EngineTimeoutError extends Error {
  public readonly statusCode = 504;

  constructor(message: string) {
    super(message);
    this.name = 'EngineTimeoutError';
  }
}

export class RedisManager implements EngineClient {
  private readonly subscriber: ReturnType<typeof createClient>;
  private readonly publisher: ReturnType<typeof createClient>;
  private connection: Promise<void> | undefined;
  private static instance: RedisManager | undefined;

  private constructor() {
    const clientConfig = {
      socket: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number.parseInt(process.env.REDIS_PORT ?? '6379', 10),
      },
      password: process.env.REDIS_PASSWORD || undefined,
    };

    this.subscriber = createClient(clientConfig);
    this.publisher = createClient(clientConfig);

    this.subscriber.on('error', (error) => {
      console.error('Redis subscriber error:', error);
    });
    this.publisher.on('error', (error) => {
      console.error('Redis publisher error:', error);
    });
  }

  public static getInstance(): RedisManager {
    if (!RedisManager.instance) {
      RedisManager.instance = new RedisManager();
    }
    return RedisManager.instance;
  }

  private async connect(): Promise<void> {
    if (!this.connection) {
      this.connection = Promise.all([
        this.subscriber.connect(),
        this.publisher.connect(),
      ])
        .then(() => undefined)
        .catch((error: unknown) => {
          this.connection = undefined;
          throw error;
        });
    }
    await this.connection;
  }

  public async sendAndAwait(
    message: MessageToEngine,
  ): Promise<MessageFromOrderbook> {
    await this.connect();

    const clientId = this.getRandomClientId();
    const timeoutMs = Number.parseInt(
      process.env.ENGINE_TIMEOUT_MS ?? '10000',
      10,
    );

    return new Promise<MessageFromOrderbook>((resolve, reject) => {
      let settled = false;

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        void this.subscriber.unsubscribe(clientId).catch(() => undefined);
        fn();
      };

      const timer = setTimeout(() => {
        finish(() =>
          reject(
            new EngineTimeoutError(
              `Engine did not respond within ${timeoutMs}ms`,
            ),
          ),
        );
      }, timeoutMs);

      this.subscriber
        .subscribe(clientId, (rawMessage) => {
          finish(() => {
            try {
              resolve(JSON.parse(rawMessage) as MessageFromOrderbook);
            } catch (parseError) {
              reject(parseError);
            }
          });
        })
        .then(() =>
          this.publisher.lPush(
            ENGINE_MESSAGES_QUEUE,
            JSON.stringify({ clientId, message }),
          ),
        )
        .catch((error: unknown) => {
          finish(() => reject(error));
        });
    });
  }

  public getRandomClientId(): string {
    return randomUUID();
  }

  public async close(): Promise<void> {
    await Promise.all([
      this.subscriber.isOpen ? this.subscriber.quit() : Promise.resolve(),
      this.publisher.isOpen ? this.publisher.quit() : Promise.resolve(),
    ]);
  }
}
