import { Router } from 'express';
import { EngineClient } from '../RedisManager';
import {
  handleCancelOrder,
  handleGetOpenOrders,
  handlePlaceOrder,
} from './orderHelpers';

export function createSellOrderRouter(engineClient: EngineClient): Router {
  const router = Router();

  router.post('/', (req, res) => {
    void handlePlaceOrder(req, res, engineClient, 'sell');
  });

  router.delete('/', (req, res) => {
    void handleCancelOrder(req, res, engineClient, 'sell');
  });

  router.get('/open', (req, res) => {
    void handleGetOpenOrders(req, res, engineClient, 'sell');
  });

  return router;
}
