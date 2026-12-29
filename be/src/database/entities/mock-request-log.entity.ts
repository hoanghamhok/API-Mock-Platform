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
@Index('IDX_mock_logs_project_created', ['projectId', 'createdAt'])
@Index('IDX_mock_logs_project_status', ['projectId', 'responseStatusCode'])
@Index('IDX_mock_logs_project_method_path', ['projectId', 'method', 'path'])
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

  @ManyToOne(() => MockRoute, (route) => route.requestLogs, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'routeId' })
  route: MockRoute | null;

  @Column({ type: 'enum', enum: HttpMethod })
  method: HttpMethod;

  @Column({ type: 'varchar', length: 900 })
  path: string;

  // Clients send anything here, and jsonb would refuse a string that contains \u0000.
  @Column({ type: 'json', default: {} })
  query: Record<string, unknown>;

  @Column({ type: 'json', default: {} })
  requestHeaders: Record<string, unknown>;

  @Column({ type: 'json', nullable: true })
  requestBody: unknown;

  @Column({ type: 'integer' })
  responseStatusCode: number;

  @Column({ type: 'json', nullable: true })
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
