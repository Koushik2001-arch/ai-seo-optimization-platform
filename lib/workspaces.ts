import 'server-only'

import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { auditLogs, workspaceMembers, workspaces } from '@/lib/db/schema'

export async function ensurePersonalWorkspace(userId: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`)
    const [membership] = await tx.select({ workspaceId: workspaceMembers.workspaceId })
      .from(workspaceMembers).where(eq(workspaceMembers.userId, userId)).limit(1)
    if (membership) return membership.workspaceId

    let [workspace] = await tx.select({ id: workspaces.id })
      .from(workspaces).where(eq(workspaces.createdBy, userId)).limit(1)
    if (!workspace) {
      const id = crypto.randomUUID()
      ;[workspace] = await tx.insert(workspaces).values({ id, name: 'My workspace', createdBy: userId }).returning({ id: workspaces.id })
    }
    await tx.insert(workspaceMembers).values({ id: crypto.randomUUID(), workspaceId: workspace.id, userId, role: 'owner' }).onConflictDoNothing()
    return workspace.id
  })
}

export async function recordWorkspaceAudit(input: {
  workspaceId?: string
  actorUserId: string
  action: string
  targetType: string
  targetId?: string | null
  metadata?: Record<string, unknown>
}) {
  const workspaceId = input.workspaceId ?? await ensurePersonalWorkspace(input.actorUserId)
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    workspaceId,
    actorUserId: input.actorUserId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    metadata: input.metadata ?? {},
  })
}
