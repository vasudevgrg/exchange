import { DepthLevel } from '../../infrastructure/in-memory-storage/storage.interface';

export interface GetDepthQuery {
  market?: string;
  symbol?: string;
}

export interface GetDepthResponse {
  market: string;
  bids: DepthLevel[];
  asks: DepthLevel[];
}
