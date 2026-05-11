import { Request } from 'express';
import { WorkspaceRole } from '../../database/entities/workspace-member.entity';

export interface AuthenticatedUser {
  sub: string;
  email: string;
  name: string;
  workspaceRole?: WorkspaceRole;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
