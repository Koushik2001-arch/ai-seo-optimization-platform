import type { WorkspaceRole } from '@/lib/db/schema'

export function canManageWorkspace(role: WorkspaceRole) {
  return role === 'owner' || role === 'admin'
}

export function canInviteWorkspaceRole(actorRole: WorkspaceRole, inviteRole: Exclude<WorkspaceRole, 'owner'>) {
  return canManageWorkspace(actorRole) && (inviteRole !== 'admin' || actorRole === 'owner')
}

export function canManageMember(actorRole: WorkspaceRole, targetRole: WorkspaceRole) {
  return canManageWorkspace(actorRole) && targetRole !== 'owner' && (targetRole !== 'admin' || actorRole === 'owner')
}

export function canAssignWorkspaceRole(actorRole: WorkspaceRole, nextRole: Exclude<WorkspaceRole, 'owner'>) {
  return canManageWorkspace(actorRole) && (nextRole !== 'admin' || actorRole === 'owner')
}
