import { DepthLevel } from 'src/infrastructure/in-memory-storage/storage.interface';

export interface GetDepthQuery {
  market: string;
}

export interface GetDepthResponse {
  market: string;
  bids: DepthLevel[];
  asks: DepthLevel[];
}
