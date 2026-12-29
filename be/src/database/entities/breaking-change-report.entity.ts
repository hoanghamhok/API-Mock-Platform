import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiSpec } from './api-spec.entity';
import { User } from './user.entity';

export enum BreakingChangeSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('breaking_change_reports')
@Index('IDX_breaking_reports_pair', ['baseSpecId', 'candidateSpecId'])
export class BreakingChangeReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  baseSpecId: string;

  @ManyToOne(() => ApiSpec, (spec) => spec.baseBreakingReports, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'baseSpecId' })
  baseSpec: ApiSpec;

  @Column({ type: 'uuid' })
  candidateSpecId: string;

  @ManyToOne(() => ApiSpec, (spec) => spec.candidateBreakingReports, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'candidateSpecId' })
  candidateSpec: ApiSpec;

  @Column({ type: 'enum', enum: BreakingChangeSeverity, default: BreakingChangeSeverity.LOW })
  severity: BreakingChangeSeverity;

  @Column({ type: 'jsonb', default: [] })
  changes: Array<Record<string, unknown>>;

  @Column({ type: 'jsonb', default: {} })
  summary: Record<string, unknown>;

  @Column({ type: 'varchar', length: 80, default: 'gpt-4o-mini' })
  model: string;

  @Column({ type: 'uuid', nullable: true })
  requestedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'requestedById' })
  requestedBy: User | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
