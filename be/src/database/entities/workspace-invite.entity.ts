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
import { User } from './user.entity';
import { WorkspaceRole } from './workspace-member.entity';
import { Workspace } from './workspace.entity';

export enum WorkspaceInviteStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

@Entity('workspace_invites')
// One open invite per address. Accepted and revoked ones stay as history, as many as there are.
@Index('UQ_workspace_invites_pending', ['workspaceId', 'email'], {
  unique: true,
  where: `"status" = 'pending'`,
})
export class WorkspaceInvite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  workspaceId: string;

  @ManyToOne(() => Workspace, (workspace) => workspace.invites, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace: Workspace;

  @Index()
  @Column({ type: 'varchar', length: 320 })
  email: string;

  @Column({ type: 'enum', enum: WorkspaceRole, default: WorkspaceRole.MEMBER })
  role: WorkspaceRole;

  @Index('IDX_workspace_invites_token')
  @Column({ type: 'varchar', length: 255 })
  tokenHash: string;

  @Column({ type: 'enum', enum: WorkspaceInviteStatus, default: WorkspaceInviteStatus.PENDING })
  status: WorkspaceInviteStatus;

  @Column({ type: 'uuid' })
  invitedById: string;

  @ManyToOne(() => User, (user) => user.sentInvites, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'invitedById' })
  invitedBy: User;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
