import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AiModule } from './modules/ai/ai.module';
import { AuthModule } from './modules/auth/auth.module';
import { MockEngineModule } from './modules/mock-engine/mock-engine.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { SpecsModule } from './modules/specs/specs.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { createTypeOrmOptions } from './config/typeorm.config';
import { JobsModule } from './jobs/jobs.module';
import { RealtimeModule } from './websocket/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createTypeOrmOptions,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        redis: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: config.get<number>('REDIS_PORT', 6379),
        },
      }),
    }),
    AuthModule,
    WorkspacesModule,
    ProjectsModule,
    SpecsModule,
    MockEngineModule,
    AiModule,
    AnalyticsModule,
    RealtimeModule,
    JobsModule,
  ],
})
export class AppModule {}
