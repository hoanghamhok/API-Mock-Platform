import { SetMetadata } from '@nestjs/common';
import { WorkspaceRole } from '../../database/entities/workspace-member.entity';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: WorkspaceRole[]) => SetMetadata(ROLES_KEY, roles);
