import { Module } from '@nestjs/common';
import { AppModule } from '../../app.module';
import { DbWorkerModule } from '../processor/db-worker.module';
import { HandleMessagesCommand } from './handle-messages';

@Module({
  imports: [AppModule, DbWorkerModule],
  providers: [HandleMessagesCommand],
})
export class HandleMessagesModule {}
