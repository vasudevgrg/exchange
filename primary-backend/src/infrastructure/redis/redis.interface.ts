export const DB_PROCESSOR_QUEUE = 'db_processor';

export interface RedisMessage {
  message: string;
  channel: string;
}

export interface DbQueueMessage<T = any> {
  type: string;
  data: T;
}

export interface WsDepthUpdateMessage {
  stream: string;
  data: {
    a: [string, string][];
    b: [string, string][];
    e: 'depth';
  };
}

export interface WsTradeUpdateMessage {
  stream: string;
  data: {
    e: 'trade';
    t: number;
    m: boolean;
    p: string;
    q: string;
    s: string;
  };
}

export type WsMessage = WsDepthUpdateMessage | WsTradeUpdateMessage;
