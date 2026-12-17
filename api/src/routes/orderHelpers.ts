import { Request, Response } from 'express';
import { EngineClient, EngineTimeoutError } from '../RedisManager';
import {
  CANCEL_ORDER,
  CREATE_ORDER,
  GET_OPEN_ORDERS,
  MessageFromOrderbook,
  Side,
} from '../types';

export function sendEngineResponse(
  res: Response,
  response: MessageFromOrderbook,
): Response {
  if (response.type === 'ERROR') {
    return res.status(response.payload.statusCode).json({
      statusCode: response.payload.statusCode,
      message: response.payload.message,
    });
  }
  return res.status(200).json(response.payload);
}

export function handleRouteError(res: Response, error: unknown): Response {
  if (error instanceof EngineTimeoutError) {
    return res.status(error.statusCode).json({
      statusCode: error.statusCode,
      message: error.message,
    });
  }
  const message =
    error instanceof Error ? error.message : 'Internal server error';
  return res.status(500).json({ statusCode: 500, message });
}

export async function handlePlaceOrder(
  req: Request,
  res: Response,
  engineClient: EngineClient,
  forcedSide?: Side,
): Promise<Response> {
  try {
    const body = req.body ?? {};
    const market =
      typeof body.market === 'string' ? body.market.trim() : '';
    const userId = body.user_id ?? body.userId;
    const side: Side | undefined = forcedSide ?? body.side;
    const price = Number(body.price);
    const quantity = Number(body.quantity);

    if (!market) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'market is required' });
    }
    if (
      userId === undefined ||
      userId === null ||
      String(userId).trim() === ''
    ) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'user_id is required' });
    }
    if (side !== 'buy' && side !== 'sell') {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'side must be "buy" or "sell"' });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'price must be a positive number' });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({
        statusCode: 400,
        message: 'quantity must be a positive number',
      });
    }

    const response = await engineClient.sendAndAwait({
      type: CREATE_ORDER,
      data: {
        market,
        price,
        quantity,
        side,
        userId,
      },
    });

    return sendEngineResponse(res, response);
  } catch (error) {
    return handleRouteError(res, error);
  }
}

export async function handleCancelOrder(
  req: Request,
  res: Response,
  engineClient: EngineClient,
  forcedSide?: Side,
): Promise<Response> {
  try {
    const body = req.body ?? {};
    const orderId =
      typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const market =
      typeof body.market === 'string' ? body.market.trim() : '';
    const side: Side | undefined = forcedSide ?? body.side;

    if (!orderId) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'orderId is required' });
    }
    if (!market) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'market is required' });
    }

    const response = await engineClient.sendAndAwait({
      type: CANCEL_ORDER,
      data: {
        orderId,
        market,
        side,
      },
    });

    return sendEngineResponse(res, response);
  } catch (error) {
    return handleRouteError(res, error);
  }
}

export async function handleGetOpenOrders(
  req: Request,
  res: Response,
  engineClient: EngineClient,
  forcedSide?: Side,
): Promise<Response> {
  try {
    const market =
      typeof req.query.market === 'string' ? req.query.market.trim() : '';
    const rawUserId = req.query.user_id ?? req.query.userId;
    const userId =
      typeof rawUserId === 'string' ? rawUserId.trim() : '';
    const side =
      forcedSide ??
      (req.query.side === 'buy' || req.query.side === 'sell'
        ? req.query.side
        : undefined);

    if (!market) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'market is required' });
    }
    if (!userId) {
      return res
        .status(400)
        .json({ statusCode: 400, message: 'user_id is required' });
    }

    const response = await engineClient.sendAndAwait({
      type: GET_OPEN_ORDERS,
      data: {
        market,
        userId,
        side,
      },
    });

    return sendEngineResponse(res, response);
  } catch (error) {
    return handleRouteError(res, error);
  }
}
