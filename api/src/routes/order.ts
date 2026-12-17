import { Router } from 'express';
import { EngineClient } from '../RedisManager';
import {
  handleCancelOrder,
  handleGetOpenOrders,
  handlePlaceOrder,
} from './orderHelpers';

export function createOrderRouter(engineClient: EngineClient): Router {
  const router = Router();

  router.post('/', (req, res) => {
    void handlePlaceOrder(req, res, engineClient);
  });

  router.delete('/', (req, res) => {
    void handleCancelOrder(req, res, engineClient);
  });

  router.get('/open', (req, res) => {
    void handleGetOpenOrders(req, res, engineClient);
  });

  return router;
}
