import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ApiSpec, MockRoute])],
})
export class SpecsModule {}
