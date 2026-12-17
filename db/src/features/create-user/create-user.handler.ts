import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import { User } from '../../domain/user.entity';
import { CreateUserPayload } from './create-user.interface';

@Injectable()
export class CreateUserHandler {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async handle(payload: CreateUserPayload): Promise<User> {
    const { name, email, balance, password, uuid = randomUUID() } = payload;
    return this.userRepository.save(
      this.userRepository.create({ uuid, name, email, balance, password }),
    );
  }
}
