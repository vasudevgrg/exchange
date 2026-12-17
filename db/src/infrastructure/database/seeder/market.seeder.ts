import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Seeder } from 'nestjs-seeder';
import { Repository } from 'typeorm';
import { Market } from '../../../domain/market.entity';

const markets = [{ name: 'BTC-USD' }, { name: 'ETH-USD' }, { name: 'TATA_INR' }];

@Injectable()
export class MarketSeeder implements Seeder {
  constructor(
    @InjectRepository(Market)
    private readonly marketRepository: Repository<Market>,
  ) {}

  async seed(): Promise<any> {
    await this.marketRepository.save(markets);
  }

  async drop(): Promise<any> {
    return Promise.resolve();
  }
}
