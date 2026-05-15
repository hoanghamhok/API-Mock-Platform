import type { WorkspaceRole } from '@/types';

const roleRank: Record<WorkspaceRole, number> = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export function hasWorkspaceRole(role: WorkspaceRole | undefined, minimumRole: WorkspaceRole) {
  return role ? roleRank[role] >= roleRank[minimumRole] : false;
}

export function canCreateProject(role: WorkspaceRole | undefined) {
  return hasWorkspaceRole(role, 'member');
}

export function canEditSpec(role: WorkspaceRole | undefined) {
  return hasWorkspaceRole(role, 'member');
}

export function canUseAiTools(role: WorkspaceRole | undefined) {
  return hasWorkspaceRole(role, 'member');
}

export function canInviteMembers(role: WorkspaceRole | undefined) {
  return hasWorkspaceRole(role, 'admin');
}
