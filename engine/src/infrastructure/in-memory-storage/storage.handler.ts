import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';
import {
  AddUserParams,
  AssetBalance,
  DepthLevel,
  DepthUpdateLevels,
  MarketDepth,
  MarketOrders,
  Order,
  OrderFill,
  PlaceOrderParams,
  PlaceOrderResult,
  Side,
  StorageSnapshot,
  TakeOrdersResult,
  UserAccount,
} from './storage.interface';

const PRECISION = 8;
const DEFAULT_SNAPSHOT_INTERVAL_MS = 3000;

@Injectable()
export class StorageHandler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StorageHandler.name);
  private storage: Record<string, MarketOrders> = {};
  private users: Record<string, UserAccount> = {};
  private snapshotTimer?: NodeJS.Timeout;

  private get snapshotPath(): string {
    return (
      process.env.SNAPSHOT_PATH ??
      path.resolve(__dirname, '../in-memory-storage/screenshot.json')
    );
  }

  private round(value: number): number {
    return Number(value.toFixed(PRECISION));
  }

  async onModuleInit(): Promise<void> {
    const filePath = this.snapshotPath;

    try {
      const fileContent = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(fileContent);
      const rawStorage = parsed.storage ?? {};
      this.storage = Object.fromEntries(
        Object.entries(rawStorage).map(([market, book]: [string, any]) => {
          const buy: Order[] = (book?.buy ?? [])
            .map((o: any) => ({
              ...o,
              side: 'buy' as const,
              fulfilled_quantity: o.fulfilled_quantity ?? 0,
            }))
            .sort((a: Order, b: Order) => this.compare('buy', a, b));

          const sell: Order[] = (book?.sell ?? [])
            .map((o: any) => ({
              ...o,
              side: 'sell' as const,
              fulfilled_quantity: o.fulfilled_quantity ?? 0,
            }))
            .sort((a: Order, b: Order) => this.compare('sell', a, b));

          return [
            market,
            {
              buy,
              sell,
              lastTradeId: book?.lastTradeId ?? 0,
              currentPrice: book?.currentPrice ?? 0,
            },
          ];
        }),
      );
      const rawUsers = parsed.users ?? {};
      this.users = Object.fromEntries(
        Object.entries(rawUsers).map(([userId, account]: [string, any]) => {
          const stocks: Record<string, AssetBalance> = Array.isArray(
            account?.stocks,
          )
            ? Object.fromEntries(
                account.stocks.map((s: any) => [
                  s.market,
                  {
                    available: s.available ?? s.quantity ?? 0,
                    locked: s.locked ?? 0,
                  },
                ]),
              )
            : (account?.stocks ?? {});
          return [
            userId,
            {
              stocks,
              balance: {
                available: account?.balance?.available ?? 0,
                locked: account?.balance?.locked ?? 0,
              },
            },
          ];
        }),
      );
      this.logger.log(`Hydrated in-memory book from ${filePath}`);
    } catch (error) {
      this.logger.warn(
        `No screenshot loaded (${error.message}); starting with empty book`,
      );
    }

    if (process.env.WITH_SNAPSHOT === 'true') {
      const intervalMs = Number.parseInt(
        process.env.SNAPSHOT_INTERVAL_MS ?? String(DEFAULT_SNAPSHOT_INTERVAL_MS),
        10,
      );
      this.snapshotTimer = setInterval(() => {
        void this.saveScreenshot().catch((error: unknown) => {
          this.logger.error('Failed to persist snapshot', error as Error);
        });
      }, intervalMs);
      this.snapshotTimer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.snapshotTimer) {
      clearInterval(this.snapshotTimer);
      this.snapshotTimer = undefined;
    }
  }

  async saveScreenshot(customPath?: string): Promise<void> {
    const targetPath = customPath ?? this.snapshotPath;
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(
      targetPath,
      JSON.stringify(this.getScreenshot(), null, 2),
    );
  }

  private compare(side: Side, a: Order, b: Order): number {
    const byPrice = side === 'buy' ? b.price - a.price : a.price - b.price;
    return byPrice || a.timestamp - b.timestamp;
  }

  private getBook(market: string): MarketOrders {
    return (this.storage[market] ??= {
      buy: [],
      sell: [],
      lastTradeId: 0,
      currentPrice: 0,
    });
  }

  getScreenshot(): StorageSnapshot {
    return {
      storage: this.storage,
      users: this.users,
    };
  }

  uploadScreeenshot(
    storage: Record<string, MarketOrders>,
    users: Record<string, UserAccount>,
  ): void {
    this.storage = storage;
    this.users = users;
  }

  set(value: Order, side: Side, market: string): void {
    const orders = this.getBook(market)[side];
    const normalized: Order = { ...value, side };

    let lo = 0;
    let hi = orders.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.compare(side, orders[mid], normalized) <= 0) lo = mid + 1;
      else hi = mid;
    }
    orders.splice(lo, 0, normalized);
  }

  getBest(market: string, side: Side): Order | undefined {
    return this.storage[market]?.[side][0];
  }

  getDepth(market: string): MarketDepth {
    const book = this.storage[market];
    if (!book) {
      return { bids: [], asks: [] };
    }

    const aggregate = (orders: Order[], side: Side): DepthLevel[] => {
      const levels = new Map<number, number>();
      for (const order of orders) {
        const remaining = this.round(order.quantity - order.fulfilled_quantity);
        if (remaining <= 0) continue;
        levels.set(
          order.price,
          this.round((levels.get(order.price) ?? 0) + remaining),
        );
      }

      return Array.from(levels.entries())
        .map(([price, quantity]) => ({ price, quantity }))
        .sort((a, b) => (side === 'buy' ? b.price - a.price : a.price - b.price));
    };

    return {
      bids: aggregate(book.buy, 'buy'),
      asks: aggregate(book.sell, 'sell'),
    };
  }

  getDepthAtPrice(market: string, side: Side, price: number): number {
    const orders = this.storage[market]?.[side];
    if (!orders) {
      return 0;
    }

    let total = 0;
    for (const order of orders) {
      if (order.price === price) {
        const remaining = this.round(order.quantity - order.fulfilled_quantity);
        if (remaining > 0) {
          total = this.round(total + remaining);
        }
      }
    }
    return total;
  }

  getDepthUpdates(
    market: string,
    side: Side,
    orderPrice: number,
    fills: OrderFill[],
  ): DepthUpdateLevels {
    const uniqueFilledPrices = Array.from(new Set(fills.map((f) => f.price)));

    if (side === 'buy') {
      const asks: [string, string][] = uniqueFilledPrices.map((price) => [
        price.toString(),
        this.getDepthAtPrice(market, 'sell', price).toString(),
      ]);
      const bidQty = this.getDepthAtPrice(market, 'buy', orderPrice);
      const bids: [string, string][] =
        bidQty > 0 ? [[orderPrice.toString(), bidQty.toString()]] : [];
      return { bids, asks };
    }

    const bids: [string, string][] = uniqueFilledPrices.map((price) => [
      price.toString(),
      this.getDepthAtPrice(market, 'buy', price).toString(),
    ]);
    const askQty = this.getDepthAtPrice(market, 'sell', orderPrice);
    const asks: [string, string][] =
      askQty > 0 ? [[orderPrice.toString(), askQty.toString()]] : [];
    return { bids, asks };
  }

  getDepthUpdateAtPrice(
    market: string,
    price: number,
    side?: Side,
  ): DepthUpdateLevels {
    const bids: [string, string][] =
      !side || side === 'buy'
        ? [
            [
              price.toString(),
              this.getDepthAtPrice(market, 'buy', price).toString(),
            ],
          ]
        : [];
    const asks: [string, string][] =
      !side || side === 'sell'
        ? [
            [
              price.toString(),
              this.getDepthAtPrice(market, 'sell', price).toString(),
            ],
          ]
        : [];
    return { bids, asks };
  }

  getOpenOrders(
    userId: number | string,
    market: string,
    side?: Side,
  ): Order[] {
    const book = this.storage[market];
    if (!book) {
      return [];
    }

    const normalizedUserId = String(userId);
    const matchesUser = (order: Order) =>
      order.user_id != null && String(order.user_id) === normalizedUserId;

    if (side) {
      return book[side].filter(matchesUser);
    }

    return [...book.sell.filter(matchesUser), ...book.buy.filter(matchesUser)];
  }

  private take(
    market: string,
    side: Side,
    quantity: number,
    price: number,
  ): TakeOrdersResult {
    const book = this.getBook(market);
    const orders = book[side];
    const fills: OrderFill[] = [];
    let removeCount = 0;
    let remaining = this.round(quantity);

    for (const order of orders) {
      if (remaining <= 0) break;

      const crosses =
        side === 'buy' ? order.price >= price : order.price <= price;
      if (!crosses) break;

      const availableQuantity = this.round(
        order.quantity - order.fulfilled_quantity,
      );
      if (availableQuantity <= 0) {
        removeCount++;
        continue;
      }

      const qty = this.round(Math.min(remaining, availableQuantity));
      remaining = this.round(remaining - qty);
      order.fulfilled_quantity = this.round(order.fulfilled_quantity + qty);

      book.lastTradeId = (book.lastTradeId ?? 0) + 1;
      book.currentPrice = order.price;

      fills.push({
        id: order.id,
        markerOrderId: order.id,
        price: order.price,
        quantity: order.quantity,
        fulfilled_quantity: qty,
        qty,
        tradeId: book.lastTradeId,
        user_id: order.user_id,
        otherUserId: order.user_id,
        timestamp: Date.now(),
      });

      if (this.round(order.quantity - order.fulfilled_quantity) <= 0) {
        removeCount++;
      } else {
        break;
      }
    }

    if (removeCount > 0) orders.splice(0, removeCount);
    return { fills, remaining };
  }

  placeOrder(params: PlaceOrderParams): PlaceOrderResult {
    if (!params.market?.trim()) {
      throw new BadRequestException('market is required');
    }
    if (!Number.isFinite(params.price) || params.price <= 0) {
      throw new BadRequestException('price must be a positive number');
    }
    if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
      throw new BadRequestException('quantity must be a positive number');
    }

    const market = params.market.trim();
    const price = this.round(params.price);
    const quantity = this.round(params.quantity);
    const oppositeSide: Side = params.side === 'buy' ? 'sell' : 'buy';

    this.checkAndLockFunds(
      params.user_id,
      market,
      params.side,
      price,
      quantity,
    );

    const { fills, remaining } = this.take(
      market,
      oppositeSide,
      quantity,
      price,
    );

    if (fills.length > 0) {
      this.updateBalance(fills, params.user_id, market, params.side, price);
    }

    const fulfilled_quantity = this.round(quantity - remaining);

    if (remaining > 0) {
      this.set(
        {
          id: params.id,
          price,
          quantity,
          fulfilled_quantity,
          side: params.side,
          user_id: params.user_id,
          timestamp: Date.now(),
        },
        params.side,
        market,
      );
    }

    return {
      orderId: params.id,
      fills,
      quantity,
      fulfilled_quantity,
      executedQty: fulfilled_quantity,
      remainingQuantity: remaining,
    };
  }

  getBuyOrders(market: string, quantity: number, price: number): OrderFill[] {
    return this.take(market, 'buy', quantity, price).fills;
  }

  getSellOrders(market: string, quantity: number, price: number): OrderFill[] {
    return this.take(market, 'sell', quantity, price).fills;
  }

  updateOrder(
    market: string,
    id: string,
    quantity: number,
    side: Side,
  ): boolean {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException(
        'Quantity must be positive (use cancelOrder to remove)',
      );
    }

    const orders = this.getBook(market)[side];
    const index = orders.findIndex((o) => o.id === id);
    if (index === -1) return false;

    const order = orders[index];
    const nextQuantity = this.round(quantity);
    if (nextQuantity <= order.fulfilled_quantity) {
      throw new BadRequestException(
        'Quantity must be greater than fulfilled_quantity (use cancelOrder to remove)',
      );
    }

    const delta = this.round(nextQuantity - order.quantity);
    if (order.user_id != null && this.users[order.user_id]) {
      if (delta > 0) {
        this.checkAndLockFunds(order.user_id, market, side, order.price, delta);
      } else if (delta < 0) {
        this.releaseFunds(
          order.user_id,
          market,
          side,
          order.price,
          Math.abs(delta),
        );
      }
    }

    if (nextQuantity <= order.quantity) {
      order.quantity = nextQuantity;
    } else {
      orders.splice(index, 1);
      this.set(
        { ...order, quantity: nextQuantity, timestamp: Date.now() },
        side,
        market,
      );
    }
    return true;
  }

  cancelOrder(market: string, id: string, side?: Side): Order | null {
    const book = this.getBook(market);
    const sidesToSearch: Side[] = side ? [side] : ['sell', 'buy'];

    for (const candidateSide of sidesToSearch) {
      const orders = book[candidateSide];
      const index = orders.findIndex((o) => o.id === id);
      if (index === -1) continue;

      const [order] = orders.splice(index, 1);
      const remainingQty = this.round(
        order.quantity - order.fulfilled_quantity,
      );
      if (
        remainingQty > 0 &&
        order.user_id != null &&
        this.users[order.user_id]
      ) {
        this.releaseFunds(
          order.user_id,
          market,
          candidateSide,
          order.price,
          remainingQty,
        );
      }

      return { ...order, side: candidateSide };
    }

    return null;
  }

  addUser(data: AddUserParams): void {
    this.users[data.uuid] = {
      stocks: {},
      balance: {
        available: this.round(data.available ?? data.balance ?? 0),
        locked: 0,
      },
    };
  }

  getUserBalance(user_id: number | string): UserAccount | undefined {
    return this.users[user_id];
  }

  onRamp(user_id: number | string, amount: number): UserAccount {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amount must be a positive number');
    }

    const user = this.users[user_id];
    if (!user) {
      this.users[user_id] = {
        stocks: {},
        balance: {
          available: this.round(amount),
          locked: 0,
        },
      };
      return this.users[user_id];
    }

    user.balance.available = this.round(user.balance.available + amount);
    return user;
  }

  private getOrCreateStock(
    user_id: number | string,
    market: string,
  ): AssetBalance {
    const user = this.users[user_id];
    if (!user) {
      throw new NotFoundException(`User ${user_id} not found.`);
    }
    return (user.stocks[market] ??= { available: 0, locked: 0 });
  }

  checkAndLockFunds(
    user_id: number | string,
    market: string,
    side: Side,
    price: number,
    quantity: number,
  ): void {
    const user = this.users[user_id];
    if (!user) {
      throw new NotFoundException(`User ${user_id} not found.`);
    }

    if (side === 'buy') {
      const required = this.round(price * quantity);
      if (this.round(user.balance.available) < required) {
        throw new BadRequestException('User has insufficient funds.');
      }
      user.balance.available = this.round(user.balance.available - required);
      user.balance.locked = this.round(user.balance.locked + required);
    } else {
      const stock = user.stocks[market];
      const required = this.round(quantity);
      if (!stock || this.round(stock.available) < required) {
        throw new BadRequestException('User has insufficient stock balance.');
      }
      stock.available = this.round(stock.available - required);
      stock.locked = this.round(stock.locked + required);
    }
  }

  releaseFunds(
    user_id: number | string,
    market: string,
    side: Side,
    price: number,
    quantity: number,
  ): void {
    const user = this.users[user_id];
    if (!user) return;

    if (side === 'buy') {
      const releaseAmount = this.round(price * quantity);
      user.balance.locked = this.round(
        Math.max(0, user.balance.locked - releaseAmount),
      );
      user.balance.available = this.round(
        user.balance.available + releaseAmount,
      );
    } else {
      const stock = this.getOrCreateStock(user_id, market);
      const releaseQty = this.round(quantity);
      stock.locked = this.round(Math.max(0, stock.locked - releaseQty));
      stock.available = this.round(stock.available + releaseQty);
    }
  }

  updateBalance(
    fills: OrderFill[],
    user_id: number | string,
    market: string,
    side: Side,
    orderPrice?: number,
  ): void {
    const user = this.users[user_id];
    if (!user) return;

    if (side === 'buy') {
      fills.forEach((fill) => {
        const qty = this.round(fill.fulfilled_quantity);
        const execAmount = this.round(qty * fill.price);
        const lockedPrice = orderPrice ?? fill.price;
        const lockedAmount = this.round(qty * lockedPrice);
        const otherUser =
          fill.user_id != null ? this.users[fill.user_id] : undefined;

        if (otherUser) {
          otherUser.balance.available = this.round(
            otherUser.balance.available + execAmount,
          );
        }
        user.balance.locked = this.round(
          Math.max(0, user.balance.locked - lockedAmount),
        );
        if (lockedAmount > execAmount) {
          user.balance.available = this.round(
            user.balance.available + (lockedAmount - execAmount),
          );
        }

        if (otherUser) {
          const otherStock = this.getOrCreateStock(fill.user_id!, market);
          otherStock.locked = this.round(Math.max(0, otherStock.locked - qty));
        }
        const userStock = this.getOrCreateStock(user_id, market);
        userStock.available = this.round(userStock.available + qty);
      });
    } else {
      fills.forEach((fill) => {
        const qty = this.round(fill.fulfilled_quantity);
        const execAmount = this.round(qty * fill.price);
        const otherUser =
          fill.user_id != null ? this.users[fill.user_id] : undefined;

        if (otherUser) {
          otherUser.balance.locked = this.round(
            Math.max(0, otherUser.balance.locked - execAmount),
          );
        }
        user.balance.available = this.round(
          user.balance.available + execAmount,
        );

        if (otherUser) {
          const otherStock = this.getOrCreateStock(fill.user_id!, market);
          otherStock.available = this.round(otherStock.available + qty);
        }
        const userStock = this.getOrCreateStock(user_id, market);
        userStock.locked = this.round(Math.max(0, userStock.locked - qty));
      });
    }
  }
}
