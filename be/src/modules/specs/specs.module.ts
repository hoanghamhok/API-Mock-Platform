import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { SpecsController } from './specs.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ApiSpec, MockRoute])],
  controllers: [SpecsController],
})
export class SpecsModule {}
