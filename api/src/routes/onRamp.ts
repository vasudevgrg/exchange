import { Router } from 'express';
import { EngineClient } from '../RedisManager';
import { ON_RAMP } from '../types';
import { handleRouteError, sendEngineResponse } from './orderHelpers';

export function createOnRampRouter(engineClient: EngineClient): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    try {
      const body = req.body ?? {};
      const userId = body.user_id ?? body.userId;
      const amount = Number(body.amount);

      if (
        userId === undefined ||
        userId === null ||
        String(userId).trim() === ''
      ) {
        return res
          .status(400)
          .json({ statusCode: 400, message: 'user_id is required' });
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          statusCode: 400,
          message: 'amount must be a positive number',
        });
      }

      const response = await engineClient.sendAndAwait({
        type: ON_RAMP,
        data: {
          userId,
          amount,
          txnId: typeof body.txnId === 'string' ? body.txnId : undefined,
        },
      });

      return sendEngineResponse(res, response);
    } catch (error) {
      return handleRouteError(res, error);
    }
  });

  return router;
}
