import { TypeOrmModule } from '@nestjs/typeorm';
import { seeder } from 'nestjs-seeder';
import { Market } from '../../../domain/market.entity';
import { MarketSeeder } from './market.seeder';

seeder({
  imports: [TypeOrmModule.forFeature([Market])],
}).run([MarketSeeder]);
