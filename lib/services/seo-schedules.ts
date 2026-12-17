import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoProjects, seoScanSchedules, type SeoScanFrequency } from '@/lib/db/schema'
import { nextScheduleAt } from '@/lib/seo/schedules'

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function POST(request: Request) {
  const userId = await getUserId()
  if (!userId) return jsonError('Sign in to manage scheduled scans.', 401)

  let body: unknown
  try { body = await request.json() } catch { return jsonError('Enter a valid schedule.', 400) }
  if (!body || typeof body !== 'object' || !('projectId' in body) || !('frequency' in body)) return jsonError('A project and frequency are required.', 400)
  const { projectId, frequency } = body as { projectId: unknown; frequency: unknown }
  if (typeof projectId !== 'string' || projectId.length > 100 || (frequency !== 'weekly' && frequency !== 'monthly')) return jsonError('Choose a valid project and frequency.', 400)

  const [project] = await db.select({ id: seoProjects.id }).from(seoProjects).where(and(eq(seoProjects.id, projectId), eq(seoProjects.userId, userId))).limit(1)
  if (!project) return jsonError('That website could not be found in your workspace.', 404)

  const now = new Date()
  const [schedule] = await db.insert(seoScanSchedules).values({
    id: crypto.randomUUID(), userId, projectId, frequency: frequency as SeoScanFrequency,
    nextRunAt: nextScheduleAt(frequency as SeoScanFrequency, now), lastStatus: 'scheduled',
    consecutiveFailures: 0, lastError: null, createdAt: now, updatedAt: now,
  }).onConflictDoUpdate({
    target: [seoScanSchedules.userId, seoScanSchedules.projectId],
    set: { frequency: frequency as SeoScanFrequency, nextRunAt: nextScheduleAt(frequency as SeoScanFrequency, now), lastStatus: 'scheduled', consecutiveFailures: 0, lastError: null, updatedAt: now },
  }).returning()

  return NextResponse.json({ schedule: { ...schedule, nextRunAt: schedule.nextRunAt.toISOString(), lastRunAt: schedule.lastRunAt?.toISOString() ?? null } })
}

export async function PATCH(request: Request) {
  const userId = await getUserId()
  if (!userId) return jsonError('Sign in to manage scheduled scans.', 401)

  let body: unknown
  try { body = await request.json() } catch { return jsonError('Enter a valid schedule action.', 400) }
  if (!body || typeof body !== 'object' || !('projectId' in body) || !('action' in body)) return jsonError('A project and action are required.', 400)
  const { projectId, action } = body as { projectId: unknown; action: unknown }
  if (typeof projectId !== 'string' || projectId.length > 100 || (action !== 'pause' && action !== 'resume')) return jsonError('Choose a valid project and action.', 400)

  const now = new Date()
  const [schedule] = await db.update(seoScanSchedules).set({
    lastStatus: action === 'pause' ? 'paused' : 'scheduled',
    nextRunAt: action === 'resume' ? new Date(now.getTime() + 60 * 60 * 1000) : undefined,
    consecutiveFailures: action === 'resume' ? 0 : undefined,
    lastError: action === 'resume' ? null : undefined,
    updatedAt: now,
  }).where(and(eq(seoScanSchedules.projectId, projectId), eq(seoScanSchedules.userId, userId))).returning()
  if (!schedule) return jsonError('That schedule could not be found in your workspace.', 404)

  return NextResponse.json({ schedule: { ...schedule, nextRunAt: schedule.nextRunAt.toISOString(), lastRunAt: schedule.lastRunAt?.toISOString() ?? null } })
}
