import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { ApiSpec } from './api-spec.entity';
import { MockRequestLog } from './mock-request-log.entity';
import { MockScenario } from './mock-scenario.entity';
import { Project } from './project.entity';

export enum HttpMethod {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  PATCH = 'PATCH',
  DELETE = 'DELETE',
  HEAD = 'HEAD',
  OPTIONS = 'OPTIONS',
}

@Entity('mock_routes')
@Unique(['projectId', 'method', 'path'])
export class MockRoute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (project) => project.mockRoutes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Index()
  @Column({ type: 'uuid' })
  specId: string;

  @ManyToOne(() => ApiSpec, (spec) => spec.routes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'specId' })
  spec: ApiSpec;

  @Column({ type: 'enum', enum: HttpMethod })
  method: HttpMethod;

  @Column({ type: 'varchar', length: 600 })
  path: string;

  @Column({ type: 'jsonb', nullable: true })
  requestSchema: Record<string, unknown> | null;

  @Column({ type: 'integer', default: 200 })
  statusCode: number;

  @Column({ type: 'jsonb', default: {} })
  responseHeaders: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  responseBody: unknown;

  @Column({ type: 'integer', default: 0 })
  latencyMs: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @OneToMany(() => MockRequestLog, (log) => log.route)
  requestLogs: MockRequestLog[];

  @OneToMany(() => MockScenario, (scenario) => scenario.route)
  scenarios: MockScenario[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
