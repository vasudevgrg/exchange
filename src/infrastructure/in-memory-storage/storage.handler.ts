import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { promises as fs } from "fs";
import * as path from "path";

type Side = 'buy' | 'sell';

export class Order {
  id: string;
  price: number;
  quantity: number;
  fulfilled_quantity: number;
  user_id?: number | string;
  timestamp: number;
}

interface MarketOrders {
  buy: Order[];
  sell: Order[];
}

@Injectable()
export class StorageHandler implements OnModuleInit {
  private readonly logger = new Logger(StorageHandler.name);
  private storage: Record<string, MarketOrders> = {};
  private users: Record<string, {
    stocks: any[];
    balance: { available: number; locked: number };
  }> = {};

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
      this.users = parsed.users ?? {};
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

  getScreenshot() {
    return {
      storage: this.storage,
      users: this.users
    }
  }

  uploadScreeenshot(storage, users) {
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

  private take(
    market: string,
    side: Side,
    quantity: number,
    price: number,
  ): { fills: Order[]; remaining: number } {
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

  placeOrder(params: {
    id: string;
    market: string;
    side: Side;
    price: number;
    quantity: number;
    user_id: number | string;
  }) {
    const oppositeSide: Side = params.side === 'buy' ? 'sell' : 'buy';

    this.checkAndLockFunds(params.user_id, params.market, params.side, params.price, params.quantity);

    const { fills, remaining } = this.take(
      params.market,
      oppositeSide,
      params.quantity,
      params.price,
    );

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

    return orders.splice(index, 1)[0];
  }

  addUser(data) {
    this.users[data.uuid] = {
      stocks: [],
      balance: {
        available: data.available,
        locked: 0
      }
    }
  }

  checkAndLockFunds(user_id, market, side, price, quantity) {
    if(side =='buy' )  {
      if(this.users[user_id].balance.available< price*quantity) {
          throw new Error("user has insufficient funds.")
      }

      this.users[user_id].balance.available -= price*quantity;
      this.users[user_id].balance.locked += price*quantity;
    } else {
      if(this.users[user_id].stocks[market].available < quantity) {
        this.users[user_id].stocks[market].available -= quantity;
        this.users[user_id].stocks[market].locked += quantity;
      }
    }
  }

  updateBalance(fills: Order[],user_id, market, side) {
      if(side == 'buy') {
        fills.map(fill => {
          
        })
      }
  }
}