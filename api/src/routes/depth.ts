import { Request, Response, Router } from 'express';
import { EngineClient } from '../RedisManager';
import { GET_DEPTH } from '../types';
import { handleRouteError, sendEngineResponse } from './orderHelpers';

export function createDepthRouter(engineClient: EngineClient): Router {
  const router = Router();

  const handleDepth = async (req: Request, res: Response, market: string) => {
    try {
      const normalized = market.trim();
      if (!normalized) {
        return res
          .status(400)
          .json({ statusCode: 400, message: 'market is required' });
      }

      const response = await engineClient.sendAndAwait({
        type: GET_DEPTH,
        data: { market: normalized },
      });

      return sendEngineResponse(res, response);
    } catch (error) {
      return handleRouteError(res, error);
    }
  };

  router.get('/', (req, res) => {
    const raw = req.query.market ?? req.query.symbol ?? '';
    const market = typeof raw === 'string' ? raw : '';
    void handleDepth(req, res, market);
  });

  router.get('/:market', (req, res) => {
    const market = typeof req.params.market === 'string' ? req.params.market : '';
    void handleDepth(req, res, market);
  });

  return router;
}
