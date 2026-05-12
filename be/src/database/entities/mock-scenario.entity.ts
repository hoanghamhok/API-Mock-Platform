import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { MockRoute } from './mock-route.entity';
import { Project } from './project.entity';

@Entity('mock_scenarios')
@Unique(['routeId', 'name'])
export class MockScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Index()
  @Column({ type: 'uuid' })
  routeId: string;

  @ManyToOne(() => MockRoute, (route) => route.scenarios, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'routeId' })
  route: MockRoute;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'integer', default: 200 })
  statusCode: number;

  @Column({ type: 'jsonb', default: {} })
  responseHeaders: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  responseBody: unknown;

  @Column({ type: 'jsonb', nullable: true })
  responseSchema: Record<string, unknown> | null;

  @Column({ type: 'integer', default: 0 })
  latencyMs: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
