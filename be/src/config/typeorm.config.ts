import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'path';
import { AnalyticsEvent } from '../database/entities/analytics-event.entity';
import { AiTestCase } from '../database/entities/ai-test-case.entity';
import { ApiSpec } from '../database/entities/api-spec.entity';
import { BreakingChangeReport } from '../database/entities/breaking-change-report.entity';
import { MockRequestLog } from '../database/entities/mock-request-log.entity';
import { MockRoute } from '../database/entities/mock-route.entity';
import { MockScenario } from '../database/entities/mock-scenario.entity';
import { Project } from '../database/entities/project.entity';
import { RefreshToken } from '../database/entities/refresh-token.entity';
import { User } from '../database/entities/user.entity';
import { WorkspaceInvite } from '../database/entities/workspace-invite.entity';
import { WorkspaceMember } from '../database/entities/workspace-member.entity';
import { Workspace } from '../database/entities/workspace.entity';
import { TypeOrmSlowQueryLogger } from './typeorm-slow-query.logger';

export const createTypeOrmOptions = (config: ConfigService): TypeOrmModuleOptions => {
  const databaseHost = config.get<string>('DATABASE_HOST', 'localhost');
  const databasePort = Number(config.get<string>('DATABASE_PORT', '5432'));
  const databaseUser = config.get<string>('DATABASE_USER', 'postgres');
  const databasePassword = config.get<string>('DATABASE_PASSWORD', 'postgres');
  const databaseName = config.get<string>('DATABASE_NAME', 'api_mock_platform');
  const databaseSync = String(config.get<string | boolean>('DATABASE_SYNC', false)) === 'true';
  const migrationsRun =
    String(config.get<string | boolean>('DATABASE_MIGRATIONS_RUN', false)) === 'true';
  const slowQueryThreshold = Number(config.get<string | number>('SLOW_QUERY_THRESHOLD_MS', 500));

  return {
    type: 'postgres',
    host: databaseHost,
    port: databasePort,
    username: databaseUser,
    password: databasePassword,
    database: databaseName,
    entities: [
      User,
      RefreshToken,
      Workspace,
      WorkspaceMember,
      WorkspaceInvite,
      Project,
      ApiSpec,
      MockRoute,
      MockScenario,
      MockRequestLog,
      AiTestCase,
      BreakingChangeReport,
      AnalyticsEvent,
    ],
    synchronize: databaseSync,
    // Relative to this file, so it finds .ts in development and .js after the build.
    migrations: [join(__dirname, '../database/migrations/*.{ts,js}')],
    migrationsRun,
    maxQueryExecutionTime: slowQueryThreshold,
    logger: new TypeOrmSlowQueryLogger(slowQueryThreshold),
  };
};
