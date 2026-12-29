import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AiTestCase } from './ai-test-case.entity';
import { BreakingChangeReport } from './breaking-change-report.entity';
import { MockRoute } from './mock-route.entity';
import { Project } from './project.entity';
import { User } from './user.entity';

export enum ApiSpecFormat {
  JSON = 'json',
  YAML = 'yaml',
}

@Entity('api_specs')
@Index('IDX_api_specs_project_active', ['projectId', 'isActive'])
@Index('IDX_api_specs_project_created', ['projectId', 'createdAt'])
export class ApiSpec {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (project) => project.specs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 80 })
  version: string;

  @Column({ type: 'enum', enum: ApiSpecFormat })
  format: ApiSpecFormat;

  /** `json` and not `jsonb`: jsonb sorts the keys, and people want their spec back as they wrote it. */
  @Column({ type: 'json' })
  document: Record<string, unknown>;

  @Column({ type: 'varchar', length: 64 })
  contentHash: string;

  @Column({ type: 'boolean', default: false })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  uploadedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'uploadedById' })
  uploadedBy: User | null;

  @OneToMany(() => MockRoute, (route) => route.spec)
  routes: MockRoute[];

  @OneToMany(() => AiTestCase, (testCase) => testCase.spec)
  testCases: AiTestCase[];

  @OneToMany(() => BreakingChangeReport, (report) => report.baseSpec)
  baseBreakingReports: BreakingChangeReport[];

  @OneToMany(() => BreakingChangeReport, (report) => report.candidateSpec)
  candidateBreakingReports: BreakingChangeReport[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
