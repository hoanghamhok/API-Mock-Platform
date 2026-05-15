import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { createTypeOrmOptions } from '../config/typeorm.config';

config({ path: '.env.local' });
config();

const configService = new ConfigService(process.env);

export default new DataSource({
  ...createTypeOrmOptions(configService),
  migrations: ['src/database/migrations/*.ts'],
} as never);
