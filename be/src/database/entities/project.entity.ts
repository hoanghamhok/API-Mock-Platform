import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { AnalyticsEvent } from './analytics-event.entity';
import { ApiSpec } from './api-spec.entity';
import { MockRequestLog } from './mock-request-log.entity';
import { MockRoute } from './mock-route.entity';
import { MockScenario } from './mock-scenario.entity';
import { Workspace } from './workspace.entity';

@Entity('projects')
@Unique(['workspaceId', 'slug'])
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  workspaceId: string;

  @ManyToOne(() => Workspace, (workspace) => workspace.projects, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 180 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'jsonb', default: {} })
  settings: Record<string, unknown>;

  @OneToMany(() => ApiSpec, (spec) => spec.project)
  specs: ApiSpec[];

  @OneToMany(() => MockRoute, (route) => route.project)
  mockRoutes: MockRoute[];

  @OneToMany(() => MockScenario, (scenario) => scenario.project)
  mockScenarios: MockScenario[];

  @OneToMany(() => MockRequestLog, (log) => log.project)
  requestLogs: MockRequestLog[];

  @OneToMany(() => AnalyticsEvent, (event) => event.project)
  analyticsEvents: AnalyticsEvent[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
