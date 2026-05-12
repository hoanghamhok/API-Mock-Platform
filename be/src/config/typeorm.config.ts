import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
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

export const createTypeOrmOptions = (config: ConfigService): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: config.get<string>('DATABASE_HOST', 'localhost'),
  port: config.get<number>('DATABASE_PORT', 5432),
  username: config.get<string>('DATABASE_USER', 'postgres'),
  password: config.get<string>('DATABASE_PASSWORD', 'postgres'),
  database: config.get<string>('DATABASE_NAME', 'api_mock_platform'),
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
  synchronize: config.get<string>('DATABASE_SYNC', 'false') === 'true',
});
