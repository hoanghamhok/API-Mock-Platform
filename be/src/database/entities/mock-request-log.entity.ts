import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { HttpMethod } from './http-method.enum';
import { MockRoute } from './mock-route.entity';
import { Project } from './project.entity';

@Entity('mock_request_logs')
@Index(['projectId', 'createdAt'])
@Index(['projectId', 'responseStatusCode'])
@Index(['projectId', 'method', 'path'])
export class MockRequestLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (project) => project.requestLogs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  routeId: string | null;

  @ManyToOne(() => MockRoute, (route) => route.requestLogs, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'routeId' })
  route: MockRoute | null;

  @Column({ type: 'enum', enum: HttpMethod })
  method: HttpMethod;

  @Column({ type: 'varchar', length: 900 })
  path: string;

  @Column({ type: 'jsonb', default: {} })
  query: Record<string, unknown>;

  @Column({ type: 'jsonb', default: {} })
  requestHeaders: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  requestBody: unknown;

  @Column({ type: 'integer' })
  responseStatusCode: number;

  @Column({ type: 'jsonb', nullable: true })
  responseBody: unknown;

  @Column({ type: 'integer' })
  durationMs: number;

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
