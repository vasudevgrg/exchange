import { BadRequestException, Injectable } from '@nestjs/common';
import { StorageHandler } from 'src/infrastructure/in-memory-storage/storage.handler';
import { GetDepthResponse } from './get-depth.interface';

@Injectable()
export class GetDepthHandler {
  constructor(private readonly storageHandler: StorageHandler) {}

  handle(market: string): GetDepthResponse {
    if (!market?.trim()) {
      throw new BadRequestException('market is required');
    }

    const { bids, asks } = this.storageHandler.getDepth(market);

    return {
      market,
      bids,
      asks,
    };
  }
}
