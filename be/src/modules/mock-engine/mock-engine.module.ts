import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { MockRoute } from '../../database/entities/mock-route.entity';

@Module({
  imports: [TypeOrmModule.forFeature([MockRoute, MockRequestLog])],
})
export class MockEngineModule {}
