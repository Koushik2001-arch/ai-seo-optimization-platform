import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { auditLogs, user, workspaceApprovalRequests, workspaceComments, workspaceMembers, workspaceSettings, type WorkspaceRole } from '@/lib/db/schema'
import { canManageWorkspace } from '@/lib/workspace-access'

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }
type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function response(payload: JsonRecord, status = 200) {
  return NextResponse.json(payload, { status, headers: PRIVATE_HEADERS })
}

function auditValues(input: {
  workspaceId: string
  actorUserId: string
  action: string
  targetType: string
  targetId: string
  metadata?: Record<string, unknown>
}) {
  return {
    id: crypto.randomUUID(),
    workspaceId: input.workspaceId,
    actorUserId: input.actorUserId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: input.metadata ?? {},
  }
}

async function getSession() {
  return auth.api.getSession({ headers: await headers() })
}

export async function GET(request: Request) {
  const session = await getSession()
  if (!session?.user) return response({ error: 'Sign in to view workspace reviews.' }, 401)

  const workspaceId = new URL(request.url).searchParams.get('workspaceId') ?? ''
  if (!workspaceId || workspaceId.length > 100) return response({ error: 'Choose a valid workspace.' }, 400)
  const [actor] = await db.select({ role: workspaceMembers.role }).from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, session.user.id))).limit(1)
  if (!actor) return response({ error: 'You do not have access to this workspace.' }, 403)

  const requestRows = await db.select({
    id: workspaceApprovalRequests.id,
    title: workspaceApprovalRequests.title,
    description: workspaceApprovalRequests.description,
    status: workspaceApprovalRequests.status,
    decisionNote: workspaceApprovalRequests.decisionNote,
    createdAt: workspaceApprovalRequests.createdAt,
    updatedAt: workspaceApprovalRequests.updatedAt,
    createdByName: user.name,
  }).from(workspaceApprovalRequests)
    .leftJoin(user, eq(user.id, workspaceApprovalRequests.createdBy))
    .where(eq(workspaceApprovalRequests.workspaceId, workspaceId))
    .orderBy(desc(workspaceApprovalRequests.createdAt)).limit(40)

  const commentRows = requestRows.length ? await db.select({
    id: workspaceComments.id,
    requestId: workspaceComments.requestId,
    body: workspaceComments.body,
    createdAt: workspaceComments.createdAt,
    authorName: user.name,
  }).from(workspaceComments)
    .leftJoin(user, eq(user.id, workspaceComments.authorUserId))
    .where(and(eq(workspaceComments.workspaceId, workspaceId), inArray(workspaceComments.requestId, requestRows.map(({ id }) => id))))
    .orderBy(asc(workspaceComments.createdAt)).limit(200) : []

  const [brandingRow] = await db.select({
    brandName: workspaceSettings.brandName,
    logoUrl: workspaceSettings.logoUrl,
    brandColor: workspaceSettings.brandColor,
    updatedAt: workspaceSettings.updatedAt,
  }).from(workspaceSettings).where(eq(workspaceSettings.workspaceId, workspaceId)).limit(1)

  return response({
    role: actor.role,
    requests: requestRows.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString(), updatedAt: entry.updatedAt.toISOString() })),
    comments: commentRows.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
    branding: brandingRow ? { ...brandingRow, updatedAt: brandingRow.updatedAt.toISOString() } : { brandName: '', logoUrl: null, brandColor: '#C8FF36', updatedAt: null },
  })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session?.user) return response({ error: 'Sign in to update workspace reviews.' }, 401)

  let body: unknown
  try { body = await request.json() } catch { return response({ error: 'Enter a valid workspace action.' }, 400) }
  if (!isRecord(body) || typeof body.action !== 'string') return response({ error: 'Choose a valid workspace action.' }, 400)

  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId : ''
  if (!workspaceId || workspaceId.length > 100) return response({ error: 'Choose a valid workspace.' }, 400)
  const [actor] = await db.select({ role: workspaceMembers.role }).from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, session.user.id))).limit(1)
  if (!actor) return response({ error: 'You do not have access to this workspace.' }, 403)

  if (body.action === 'create-request') {
    if (actor.role === 'viewer') return response({ error: 'Workspace viewers cannot submit approval requests.' }, 403)
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    if (title.length < 2 || title.length > 120 || description.length > 2000) {
      return response({ error: 'Use a title between 2 and 120 characters and a description under 2,000 characters.' }, 400)
    }
    const requestId = crypto.randomUUID()
    await db.transaction(async (tx) => {
      await tx.insert(workspaceApprovalRequests).values({ id: requestId, workspaceId, title, description, createdBy: session.user.id })
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: 'approval.created', targetType: 'approval-request', targetId: requestId, metadata: { title } }))
    })
    return response({ requestId, created: true }, 201)
  }

  if (body.action === 'add-comment') {
    const requestId = typeof body.requestId === 'string' ? body.requestId : ''
    const commentBody = typeof body.body === 'string' ? body.body.trim() : ''
    if (!requestId || requestId.length > 100 || commentBody.length < 1 || commentBody.length > 2000) {
      return response({ error: 'Comments must be between 1 and 2,000 characters.' }, 400)
    }
    const [approvalRequest] = await db.select({ id: workspaceApprovalRequests.id }).from(workspaceApprovalRequests)
      .where(and(eq(workspaceApprovalRequests.id, requestId), eq(workspaceApprovalRequests.workspaceId, workspaceId))).limit(1)
    if (!approvalRequest) return response({ error: 'That approval request could not be found.' }, 404)
    const commentId = crypto.randomUUID()
    await db.transaction(async (tx) => {
      await tx.insert(workspaceComments).values({ id: commentId, workspaceId, requestId, authorUserId: session.user.id, body: commentBody })
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: 'approval.comment_added', targetType: 'approval-request', targetId: requestId }))
    })
    return response({ commentId, created: true }, 201)
  }

  if (body.action === 'decide-request') {
    if (!canManageWorkspace(actor.role)) return response({ error: 'Only workspace owners and admins can decide approval requests.' }, 403)
    const requestId = typeof body.requestId === 'string' ? body.requestId : ''
    const status = body.status
    const decisionNote = typeof body.decisionNote === 'string' ? body.decisionNote.trim() : ''
    if (!requestId || requestId.length > 100 || !['approved', 'changes_requested'].includes(String(status)) || decisionNote.length > 1000) {
      return response({ error: 'Choose a valid decision and an optional note under 1,000 characters.' }, 400)
    }
    const updated = await db.transaction(async (tx) => {
      const [entry] = await tx.update(workspaceApprovalRequests).set({
        status: status as 'approved' | 'changes_requested',
        decidedBy: session.user.id,
        decisionNote: decisionNote || null,
        updatedAt: new Date(),
      }).where(and(eq(workspaceApprovalRequests.id, requestId), eq(workspaceApprovalRequests.workspaceId, workspaceId), eq(workspaceApprovalRequests.status, 'pending')))
        .returning({ id: workspaceApprovalRequests.id, title: workspaceApprovalRequests.title })
      if (!entry) return null
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: `approval.${status}`, targetType: 'approval-request', targetId: requestId, metadata: { title: entry.title } }))
      return entry
    })
    if (!updated) return response({ error: 'This request is no longer pending. Refresh and try again.' }, 409)
    return response({ updated: true })
  }

  if (body.action === 'save-branding') {
    if (!canManageWorkspace(actor.role)) return response({ error: 'Only workspace owners and admins can change agency branding.' }, 403)
    const brandName = typeof body.brandName === 'string' ? body.brandName.trim() : ''
    const logoUrlInput = typeof body.logoUrl === 'string' ? body.logoUrl.trim() : ''
    const brandColor = typeof body.brandColor === 'string' ? body.brandColor.trim() : ''
    if (brandName.length > 80 || !/^#[0-9A-Fa-f]{6}$/.test(brandColor)) {
      return response({ error: 'Use a brand name up to 80 characters and a valid six-digit hex color.' }, 400)
    }
    let logoUrl: string | null = null
    if (logoUrlInput) {
      try {
        const parsed = new URL(logoUrlInput)
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || logoUrlInput.length > 2048) throw new Error('invalid')
        logoUrl = parsed.toString()
      } catch {
        return response({ error: 'Logo URLs must use HTTPS and be no longer than 2,048 characters.' }, 400)
      }
    }
    await db.transaction(async (tx) => {
      await tx.insert(workspaceSettings).values({ workspaceId, brandName, logoUrl, brandColor, updatedBy: session.user.id, updatedAt: new Date() })
        .onConflictDoUpdate({ target: workspaceSettings.workspaceId, set: { brandName, logoUrl, brandColor, updatedBy: session.user.id, updatedAt: new Date() } })
      await tx.insert(auditLogs).values(auditValues({ workspaceId, actorUserId: session.user.id, action: 'workspace.branding_updated', targetType: 'workspace-settings', targetId: workspaceId, metadata: { brandName, brandColor, logoUpdated: Boolean(logoUrl) } }))
    })
    return response({ saved: true })
  }

  return response({ error: 'That workspace action is not supported.' }, 400)
}
