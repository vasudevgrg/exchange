import { Module } from '@nestjs/common';
import { StorageModule } from '../../infrastructure/in-memory-storage/storage.module';
import { GetDepthController } from './get-depth.controller';
import { GetDepthHandler } from './get-depth.handler';

@Module({
  imports: [StorageModule],
  controllers: [GetDepthController],
  providers: [GetDepthHandler],
})
export class GetDepthModule {}
