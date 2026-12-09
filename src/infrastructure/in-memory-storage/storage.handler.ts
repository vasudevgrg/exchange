import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { promises as fs } from "fs";
import * as path from "path";
import {
  AddUserParams,
  AssetBalance,
  DepthLevel,
  MarketDepth,
  MarketOrders,
  Order,
  PlaceOrderParams,
  PlaceOrderResult,
  Side,
  StorageSnapshot,
  TakeOrdersResult,
  UserAccount,
} from "./storage.interface";

@Injectable()
export class StorageHandler implements OnModuleInit {
  private readonly logger = new Logger(StorageHandler.name);
  private storage: Record<string, MarketOrders> = {};
  private users: Record<string, UserAccount> = {};

  async onModuleInit(): Promise<void> {
    const filePath = path.resolve(__dirname, "../in-memory-storage/screenshot.json");

    try {
      const fileContent = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(fileContent);
      console.log(parsed)
      const rawStorage = parsed.storage ?? {};
      this.storage = Object.fromEntries(
        Object.entries(rawStorage).map(([market, book]: [string, any]) => [
          market,
          {
            buy: (book?.buy ?? []).map((o: any) => ({
              ...o,
              fulfilled_quantity: o.fulfilled_quantity ?? 0,
            })),
            sell: (book?.sell ?? []).map((o: any) => ({
              ...o,
              fulfilled_quantity: o.fulfilled_quantity ?? 0,
            })),
          },
        ]),
      );
      const rawUsers = parsed.users ?? {};
      this.users = Object.fromEntries(
        Object.entries(rawUsers).map(([userId, account]: [string, any]) => {
          const stocks: Record<string, AssetBalance> = Array.isArray(account?.stocks)
            ? Object.fromEntries(
                account.stocks.map((s: any) => [
                  s.market,
                  { available: s.available ?? s.quantity ?? 0, locked: s.locked ?? 0 },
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
      this.logger.warn(`No screenshot loaded (${error.message}); starting with empty book`);
    }
  }

  private compare(side: Side, a: Order, b: Order): number {
    const byPrice = side === 'buy' ? b.price - a.price : a.price - b.price;
    return byPrice || a.timestamp - b.timestamp;
  }

  private getBook(market: string): MarketOrders {
    return (this.storage[market] ??= { buy: [], sell: [] });
  }

  getScreenshot(): StorageSnapshot {
    return {
      storage: this.storage,
      users: this.users
    }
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

    let lo = 0;
    let hi = orders.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.compare(side, orders[mid], value) <= 0) lo = mid + 1;
      else hi = mid;
    }
    orders.splice(lo, 0, value);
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
        const remaining = order.quantity - order.fulfilled_quantity;
        if (remaining <= 0) continue;
        levels.set(order.price, (levels.get(order.price) ?? 0) + remaining);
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

  private take(
    market: string,
    side: Side,
    quantity: number,
    price: number,
  ): TakeOrdersResult {
    const orders = this.getBook(market)[side];
    const fills: Order[] = [];
    let removeCount = 0;
    let remaining = quantity;

    for (const order of orders) {
      if (remaining <= 0) break;

      const crosses =
        side === 'buy' ? order.price >= price : order.price <= price;
      if (!crosses) break;

      const availableQuantity = order.quantity - order.fulfilled_quantity;
      const qty = Math.min(remaining, availableQuantity);

      remaining -= qty;
      order.fulfilled_quantity += qty;

      fills.push({ ...order, fulfilled_quantity: qty });

      if (order.fulfilled_quantity >= order.quantity) removeCount++;
      else break;
    }

    if (removeCount > 0) orders.splice(0, removeCount);
    return { fills, remaining };
  }

  placeOrder(params: PlaceOrderParams): PlaceOrderResult {
    const oppositeSide: Side = params.side === 'buy' ? 'sell' : 'buy';

    console.log(this.users[params.user_id]);
    this.checkAndLockFunds(params.user_id, params.market, params.side, params.price, params.quantity);

    console.log(this.users[params.user_id])

    const { fills, remaining } = this.take(
      params.market,
      oppositeSide,
      params.quantity,
      params.price,
    );

    if (fills.length > 0) {
      this.updateBalance(
        fills,
        params.user_id,
        params.market,
        params.side,
        params.price,
      );
    }

    const fulfilled_quantity = params.quantity - remaining;

    if (remaining > 0) {
      this.set(
        {
          id: params.id,
          price: params.price,
          quantity: params.quantity,
          fulfilled_quantity,
          user_id: params.user_id,
          timestamp: Date.now(),
        },
        params.side,
        params.market,
      );
    }

    return {
      fills,
      quantity: params.quantity,
      fulfilled_quantity,
      remainingQuantity: remaining,
    };
  }

  getBuyOrders(market: string, quantity: number, price: number): Order[] {
    return this.take(market, 'buy', quantity, price).fills;
  }

  getSellOrders(market: string, quantity: number, price: number): Order[] {
    return this.take(market, 'sell', quantity, price).fills;
  }

  updateOrder(market: string, id: string, quantity: number, side: Side): boolean {
    if (quantity <= 0) throw new Error('Quantity must be positive (use cancelOrder to remove)');

    const orders = this.getBook(market)[side];
    const index = orders.findIndex(o => o.id === id);
    if (index === -1) return false;

    const order = orders[index];
    if (quantity <= order.fulfilled_quantity) {
      throw new Error('Quantity must be greater than fulfilled_quantity (use cancelOrder to remove)');
    }

    const delta = quantity - order.quantity;
    if (order.user_id != null && this.users[order.user_id]) {
      if (delta > 0) {
        this.checkAndLockFunds(order.user_id, market, side, order.price, delta);
      } else if (delta < 0) {
        this.releaseFunds(order.user_id, market, side, order.price, Math.abs(delta));
      }
    }

    if (quantity <= order.quantity) {
      order.quantity = quantity;
    } else {
      orders.splice(index, 1);
      this.set({ ...order, quantity, timestamp: Date.now() }, side, market);
    }
    return true;
  }

  cancelOrder(market: string, id: string, side: Side): Order | null {
    const orders = this.getBook(market)[side];
    const index = orders.findIndex(o => o.id === id);
    if (index === -1) return null;

    const [order] = orders.splice(index, 1);
    const remainingQty = order.quantity - order.fulfilled_quantity;
    if (remainingQty > 0 && order.user_id != null && this.users[order.user_id]) {
      this.releaseFunds(order.user_id, market, side, order.price, remainingQty);
    }

    return order;
  }

  addUser(data: AddUserParams): void {
    this.users[data.uuid] = {
      stocks: {},
      balance: {
        available: data.available ?? data.balance ?? 0,
        locked: 0,
      },
    };
  }

  private getOrCreateStock(user_id: number | string, market: string): AssetBalance {
    const user = this.users[user_id];
    if (!user) {
      throw new Error(`User ${user_id} not found.`);
    }
    return (user.stocks[market] ??= { available: 0, locked: 0 });
  }

  checkAndLockFunds(
    user_id: number | string,
    market: string,
    side: Side,
    price: number,
    quantity: number,
  ) {
    const user = this.users[user_id];
    if (!user) {
      throw new Error(`User ${user_id} not found.`);
    }

    if (side === 'buy') {
      const required = price * quantity;
      if (user.balance.available < required) {
        throw new Error('user has insufficient funds.');
      }
      user.balance.available -= required;
      user.balance.locked += required;
    } else {
      const stock = user.stocks[market];
      if (!stock || stock.available < quantity) {
        throw new Error('user has insufficient stock balance.');
      }
      stock.available -= quantity;
      stock.locked += quantity;
    }
  }

  releaseFunds(
    user_id: number | string,
    market: string,
    side: Side,
    price: number,
    quantity: number,
  ) {
    const user = this.users[user_id];
    if (!user) return;

    if (side === 'buy') {
      const releaseAmount = price * quantity;
      user.balance.locked -= releaseAmount;
      user.balance.available += releaseAmount;
    } else {
      const stock = this.getOrCreateStock(user_id, market);
      stock.locked -= quantity;
      stock.available += quantity;
    }
  }

  updateBalance(
    fills: Order[],
    user_id: number | string,
    market: string,
    side: Side,
    orderPrice?: number,
  ) {
    const user = this.users[user_id];
    if (!user) return;

    if (side === 'buy') {
      fills.forEach(fill => {
        const qty = fill.fulfilled_quantity;
        const execAmount = qty * fill.price;
        const lockedPrice = orderPrice ?? fill.price;
        const lockedAmount = qty * lockedPrice;
        const otherUser = fill.user_id != null ? this.users[fill.user_id] : undefined;

        // Update quote asset balance (cash)
        if (otherUser) {
          otherUser.balance.available += execAmount;
        }
        user.balance.locked -= lockedAmount;
        if (lockedAmount > execAmount) {
          user.balance.available += lockedAmount - execAmount;
        }

        // Update base asset balance (stock)
        if (otherUser) {
          const otherStock = this.getOrCreateStock(fill.user_id!, market);
          otherStock.locked -= qty;
        }
        const userStock = this.getOrCreateStock(user_id, market);
        userStock.available += qty;
      });
    } else {
      fills.forEach(fill => {
        const qty = fill.fulfilled_quantity;
        const execAmount = qty * fill.price;
        const otherUser = fill.user_id != null ? this.users[fill.user_id] : undefined;

        // Update quote asset balance (cash)
        if (otherUser) {
          otherUser.balance.locked -= execAmount;
        }
        user.balance.available += execAmount;

        // Update base asset balance (stock)
        if (otherUser) {
          const otherStock = this.getOrCreateStock(fill.user_id!, market);
          otherStock.available += qty;
        }
        const userStock = this.getOrCreateStock(user_id, market);
        userStock.locked -= qty;
      });
    }
  }
}