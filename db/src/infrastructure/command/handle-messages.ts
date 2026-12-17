import { Command, CommandRunner } from 'nest-commander';
import { DbWorker } from '../processor/db.worker';

@Command({ name: 'handle-messages' })
export class HandleMessagesCommand extends CommandRunner {
  constructor(private readonly dbWorker: DbWorker) {
    super();
  }

  async run(): Promise<void> {
    const stop = () => this.dbWorker.stop();
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);

    await this.dbWorker.start();
  }
}
