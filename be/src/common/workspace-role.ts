import { WorkspaceRole } from '../database/entities/workspace-member.entity';

const rank: Record<WorkspaceRole, number> = {
  [WorkspaceRole.VIEWER]: 1,
  [WorkspaceRole.MEMBER]: 2,
  [WorkspaceRole.ADMIN]: 3,
  [WorkspaceRole.OWNER]: 4,
};

export function hasRole(role: WorkspaceRole, minimumRole: WorkspaceRole) {
  return rank[role] >= rank[minimumRole];
}
