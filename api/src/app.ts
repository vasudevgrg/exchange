import cors from 'cors';
import express, { Express } from 'express';
import { EngineClient, RedisManager } from './RedisManager';
import { createBuyOrderRouter } from './routes/buyOrder';
import { createDepthRouter } from './routes/depth';
import { createOnRampRouter } from './routes/onRamp';
import { createOrderRouter } from './routes/order';
import { createSellOrderRouter } from './routes/sellOrder';

export function createApp(
  engineClient: EngineClient = RedisManager.getInstance(),
): Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/buy-order', createBuyOrderRouter(engineClient));
  app.use('/sell-order', createSellOrderRouter(engineClient));
  app.use('/depth', createDepthRouter(engineClient));
  app.use('/on-ramp', createOnRampRouter(engineClient));

  app.use('/api/v1/order', createOrderRouter(engineClient));
  app.use('/api/v1/depth', createDepthRouter(engineClient));
  app.use('/api/v1/on-ramp', createOnRampRouter(engineClient));

  return app;
}
