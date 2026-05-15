import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WinstonModule } from 'nest-winston';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AiModule } from './modules/ai/ai.module';
import { AuthModule } from './modules/auth/auth.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { SanitizationPipe } from './common/pipes/sanitization.pipe';
import { createWinstonLoggerOptions } from './config/logger.config';
import { MockEngineModule } from './modules/mock-engine/mock-engine.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { SpecsModule } from './modules/specs/specs.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { envValidationSchema } from './config/env.validation';
import { createTypeOrmOptions } from './config/typeorm.config';
import { JobsModule } from './jobs/jobs.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  
  imports: [
    
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      validationSchema: envValidationSchema,
    }),
    WinstonModule.forRoot(createWinstonLoggerOptions()),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('RATE_LIMIT_GLOBAL_TTL_MS', 60000),
          limit: config.get<number>('RATE_LIMIT_GLOBAL_LIMIT', 100),
        },
      ],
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
    HealthModule,
    JobsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_PIPE,
      useClass: SanitizationPipe,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
