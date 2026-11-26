import { createHash, randomBytes } from 'node:crypto'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ensurePersonalWorkspace } from '@/lib/workspaces'
import { canAssignWorkspaceRole, canInviteWorkspaceRole, canManageMember, canManageWorkspace } from '@/lib/workspace-access'
import { auditLogs, user, workspaceInvitations, workspaceMembers, workspaces, type WorkspaceRole } from '@/lib/db/schema'

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }
const INVITABLE_ROLES = ['admin', 'editor', 'viewer'] as const

type JsonRecord = Record<string, unknown>

type InvitableWorkspaceRole = Exclude<WorkspaceRole, 'owner'>

function isInvitableWorkspaceRole(value: unknown): value is InvitableWorkspaceRole {
  return INVITABLE_ROLES.includes(value as InvitableWorkspaceRole)
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function response(payload: JsonRecord, status = 200) {
  return NextResponse.json(payload, { status, headers: PRIVATE_HEADERS })
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

function hashInviteToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

async function getSession() {
  return auth.api.getSession({ headers: await headers() })
}

async function getWorkspaceId(userId: string, requestedId?: string | null) {
  let memberships = await db.select({
    id: workspaces.id,
    name: workspaces.name,
    role: workspaceMembers.role,
    createdBy: workspaces.createdBy,
  }).from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId))
    .orderBy(desc(workspaces.updatedAt))

  if (!memberships.length) {
    await ensurePersonalWorkspace(userId)
    memberships = await db.select({
      id: workspaces.id,
      name: workspaces.name,
      role: workspaceMembers.role,
      createdBy: workspaces.createdBy,
    }).from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, userId))
      .orderBy(desc(workspaces.updatedAt))
  }

  const selected = requestedId ? memberships.find((entry) => entry.id === requestedId) : memberships[0]
  return { memberships, selected }
}

function auditValues(input: {
  workspaceId: string
  actorUserId: string
  action: string
  targetType: string
  targetId?: string | null
  metadata?: Record<string, unknown>
}) {
  return {
    id: crypto.randomUUID(),
    workspaceId: input.workspaceId,
    actorUserId: input.actorUserId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    metadata: input.metadata ?? {},
  }
}

export async function GET(request: Request) {
  const session = await getSession()
  if (!session?.user) return response({ error: 'Sign in to view workspace settings.' }, 401)

  const requestedId = new URL(request.url).searchParams.get('workspaceId')
  const { memberships, selected } = await getWorkspaceId(session.user.id, requestedId)
  if (!selected) return response({ error: 'No workspace is available for this account.' }, 404)

  const [memberRows, logRows] = await Promise.all([
    db.select({ id: workspaceMembers.id, userId: workspaceMembers.userId, role: workspaceMembers.role, createdAt: workspaceMembers.createdAt, name: user.name, email: user.email })
      .from(workspaceMembers).innerJoin(user, eq(user.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.workspaceId, selected.id)).orderBy(workspaceMembers.createdAt),
    db.select({ id: auditLogs.id, actorUserId: auditLogs.actorUserId, actorName: user.name, action: auditLogs.action, targetType: auditLogs.targetType, targetId: auditLogs.targetId, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt })
      .from(auditLogs).leftJoin(user, eq(user.id, auditLogs.actorUserId))
      .where(eq(auditLogs.workspaceId, selected.id)).orderBy(desc(auditLogs.createdAt)).limit(40),
  ])

  const workspace = memberships.find((entry) => entry.id === selected.id)!
  return response({
    workspaces: memberships.map(({ id, name, role }) => ({ id, name, role })),
    workspace: { id: workspace.id, name: workspace.name, role: workspace.role },
    members: memberRows.map(({ userId: memberUserId, ...member }) => ({ ...member, isSelf: memberUserId === session.user.id, createdAt: member.createdAt.toISOString() })),
    auditLogs: logRows.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
    canManage: canManageWorkspace(workspace.role),
  })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session?.user) return response({ error: 'Sign in to manage workspace access.' }, 401)

  let body: unknown
  try { body = await request.json() } catch { return response({ error: 'Enter a valid workspace action.' }, 400) }
  if (!isRecord(body) || typeof body.action !== 'string') return response({ error: 'Choose a valid workspace action.' }, 400)

  if (body.action === 'accept-invitation') {
    const token = typeof body.token === 'string' ? body.token : ''
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return response({ error: 'This invitation link is invalid or expired.' }, 400)
    const tokenHash = hashInviteToken(token)
    const now = new Date()
    const result = await db.transaction(async (tx) => {
      const [invitation] = await tx.update(workspaceInvitations).set({ acceptedAt: now })
        .where(and(eq(workspaceInvitations.tokenHash, tokenHash), isNull(workspaceInvitations.acceptedAt), gt(workspaceInvitations.expiresAt, now), eq(workspaceInvitations.email, normalizeEmail(session.user.email))))
        .returning({ id: workspaceInvitations.id, workspaceId: workspaceInvitations.workspaceId, role: workspaceInvitations.role, email: workspaceInvitations.email })
      if (!invitation) return null
      await tx.insert(workspaceMembers).values({ id: crypto.randomUUID(), workspaceId: invitation.workspaceId, userId: session.user.id, role: invitation.role }).onConflictDoNothing()
      await tx.insert(auditLogs).values(auditValues({ workspaceId: invitation.workspaceId, actorUserId: session.user.id, action: 'invitation.accepted', targetType: 'member', targetId: session.user.id, metadata: { email: invitation.email, role: invitation.role } }))
      return invitation.workspaceId
    })
    if (!result) return response({ error: 'This invitation is invalid, already used, expired, or addressed to another email.' }, 404)
    return response({ workspaceId: result, accepted: true })
  }

  if (body.action === 'create-workspace') {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (name.length < 2 || name.length > 80) return response({ error: 'Workspace names must be between 2 and 80 characters.' }, 400)
    const workspaceId = await db.transaction(async (tx) => {
      const id = crypto.randomUUID()
      await tx.insert(workspaces).values({ id, name, createdBy: session.user.id })
      await tx.insert(workspaceMembers).values({ id: crypto.randomUUID(), workspaceId: id, userId: session.user.id, role: 'owner' })
      await tx.insert(auditLogs).values(auditValues({ workspaceId: id, actorUserId: session.user.id, action: 'workspace.created', targetType: 'workspace', targetId: id, metadata: { name } }))
      return id
    })
    return response({ workspaceId, created: true })
  }

  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId : ''
  if (!workspaceId || workspaceId.length > 100) return response({ error: 'Choose a valid workspace.' }, 400)
  const [actor] = await db.select({ role: workspaceMembers.role }).from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, session.user.id))).limit(1)
  if (!actor) return response({ error: 'You do not have access to this workspace.' }, 403)

  if (body.action === 'invite') {
    if (!canManageWorkspace(actor.role)) return response({ error: 'Only workspace owners and admins can invite members.' }, 403)
    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''
    const role = body.role
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !isInvitableWorkspaceRole(role)) {
      return response({ error: 'Enter a valid email and choose an allowed role.' }, 400)
    }
    if (!canInviteWorkspaceRole(actor.role, role)) return response({ error: 'Only the workspace owner can invite an admin.' }, 403)
    const existingMember = await db.select({ id: workspaceMembers.id }).from(workspaceMembers)
      .innerJoin(user, eq(user.id, workspaceMembers.userId))
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(user.email, email))).limit(1)
    if (existingMember.length) return response({ error: 'That account is already a workspace member.' }, 409)

    const token = randomBytes(32).toString('base64url')
    const invitationId = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    await db.transaction(async (tx) => {
      await tx.insert(workspaceInvitations).values({ id: invitationId, workspaceId, email, role, tokenHash: hashInviteToken(token), invitedBy: session.user.id, expiresAt })
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: 'invitation.created', targetType: 'invitation', targetId: invitationId, metadata: { email, role, expiresAt: expiresAt.toISOString() } }))
    })
    const origin = new URL(request.url).origin
    return response({ invitationLink: `${origin}/dashboard?invite=${token}`, expiresAt: expiresAt.toISOString() }, 201)
  }

  const memberId = typeof body.memberId === 'string' ? body.memberId : ''
  if (!memberId || memberId.length > 100) return response({ error: 'Choose a valid member.' }, 400)
  const [target] = await db.select({ id: workspaceMembers.id, userId: workspaceMembers.userId, role: workspaceMembers.role, email: user.email })
    .from(workspaceMembers).innerJoin(user, eq(user.id, workspaceMembers.userId))
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.id, memberId))).limit(1)
  if (!target) return response({ error: 'That member could not be found.' }, 404)
  if (body.action === 'change-role' && !canManageWorkspace(actor.role)) return response({ error: 'Only workspace owners and admins can change member roles.' }, 403)
  if (target.role === 'owner' || target.userId === session.user.id) return response({ error: 'The workspace owner cannot be changed or removed here.' }, 400)
  if (body.action === 'change-role' && !canManageMember(actor.role, target.role)) return response({ error: 'Only the workspace owner can change an admin.' }, 403)
  if (body.action === 'remove-member' && !canManageMember(actor.role, target.role)) return response({ error: 'Only the workspace owner can remove an admin.' }, 403)

  if (body.action === 'change-role') {
    const nextRole = body.role
    if (!INVITABLE_ROLES.includes(nextRole as typeof INVITABLE_ROLES[number])) return response({ error: 'Choose a valid member role.' }, 400)
    if (!canAssignWorkspaceRole(actor.role, nextRole as Exclude<WorkspaceRole, 'owner'>)) return response({ error: 'Only the workspace owner can grant admin access.' }, 403)
    await db.transaction(async (tx) => {
      await tx.update(workspaceMembers).set({ role: nextRole as Exclude<WorkspaceRole, 'owner'> }).where(eq(workspaceMembers.id, memberId))
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: 'member.role_changed', targetType: 'member', targetId: target.userId, metadata: { email: target.email, from: target.role, to: nextRole } }))
    })
    return response({ updated: true })
  }

  if (body.action === 'remove-member') {
    if (!canManageWorkspace(actor.role)) return response({ error: 'Only workspace owners and admins can remove members.' }, 403)
    await db.transaction(async (tx) => {
      await tx.delete(workspaceMembers).where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.workspaceId, workspaceId)))
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: 'member.removed', targetType: 'member', targetId: target.userId, metadata: { email: target.email, role: target.role } }))
    })
    return response({ removed: true })
  }

  return response({ error: 'That workspace action is not supported.' }, 400)
}
