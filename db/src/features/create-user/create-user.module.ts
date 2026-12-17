import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../domain/user.entity';
import { CreateUserHandler } from './create-user.handler';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [CreateUserHandler],
  exports: [CreateUserHandler],
})
export class CreateUserModule {}
