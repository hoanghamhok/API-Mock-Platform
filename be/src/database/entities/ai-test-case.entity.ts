import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiSpec } from './api-spec.entity';
import { User } from './user.entity';

export enum TestCaseStatus {
  DRAFT = 'draft',
  APPROVED = 'approved',
  ARCHIVED = 'archived',
}

@Entity('ai_test_cases')
@Index('IDX_ai_test_cases_spec_created', ['specId', 'createdAt'])
export class AiTestCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  specId: string;

  @ManyToOne(() => ApiSpec, (spec) => spec.testCases, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'specId' })
  spec: ApiSpec;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 16 })
  method: string;

  @Column({ type: 'varchar', length: 600 })
  path: string;

  @Column({ type: 'jsonb', default: {} })
  request: Record<string, unknown>;

  @Column({ type: 'jsonb', default: {} })
  expectedResponse: Record<string, unknown>;

  @Column({ type: 'enum', enum: TestCaseStatus, default: TestCaseStatus.DRAFT })
  status: TestCaseStatus;

  @Column({ type: 'varchar', length: 80, default: 'gpt-4o-mini' })
  model: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: User | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
