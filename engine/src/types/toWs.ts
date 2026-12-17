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
