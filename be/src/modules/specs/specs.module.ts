import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { MockEngineModule } from '../mock-engine/mock-engine.module';
import { SpecsController } from './specs.controller';
import { SpecsService } from './specs.service';

@Module({
  imports: [AccessModule, MockEngineModule],
  controllers: [SpecsController],
  providers: [SpecsService],
  exports: [SpecsService],
})
export class SpecsModule {}
