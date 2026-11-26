import { timingSafeEqual } from 'node:crypto'
import { and, asc, desc, eq, lte, or } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { seoProjects, seoScanAlerts, seoScanSchedules, seoScans } from '@/lib/db/schema'
import { nextScheduleAt, retryAt } from '@/lib/seo/schedules'
import { scanWebsite } from '@/lib/seo/scan'

export const maxDuration = 60
const MAX_BATCH = 4
const MAX_FAILURES = 3

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET
  const authorization = request.headers.get('authorization') ?? ''
  if (!secret || !authorization.startsWith('Bearer ')) return false
  const provided = Buffer.from(authorization.slice(7))
  const expected = Buffer.from(secret)
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })

  const now = new Date()
  const due = await db.select({ schedule: seoScanSchedules, websiteUrl: seoProjects.websiteUrl })
    .from(seoScanSchedules)
    .innerJoin(seoProjects, and(eq(seoProjects.id, seoScanSchedules.projectId), eq(seoProjects.userId, seoScanSchedules.userId)))
    .where(and(lte(seoScanSchedules.nextRunAt, now), or(eq(seoScanSchedules.lastStatus, 'scheduled'), eq(seoScanSchedules.lastStatus, 'succeeded'), eq(seoScanSchedules.lastStatus, 'failed'))))
    .orderBy(asc(seoScanSchedules.nextRunAt))
    .limit(MAX_BATCH)

  const results = await Promise.all(due.map(async ({ schedule, websiteUrl }) => {
    const leaseUntil = new Date(Date.now() + 60 * 60 * 1000)
    const [claimed] = await db.update(seoScanSchedules).set({ nextRunAt: leaseUntil, updatedAt: new Date() })
      .where(and(eq(seoScanSchedules.id, schedule.id), eq(seoScanSchedules.userId, schedule.userId), eq(seoScanSchedules.nextRunAt, schedule.nextRunAt), lte(seoScanSchedules.nextRunAt, now)))
      .returning({ id: seoScanSchedules.id })
    if (!claimed) return { id: schedule.id, status: 'skipped' as const }

    try {
      const [previous] = await db.select({ score: seoScans.score }).from(seoScans)
        .where(and(eq(seoScans.projectId, schedule.projectId), eq(seoScans.userId, schedule.userId)))
        .orderBy(desc(seoScans.createdAt)).limit(1)
      const result = await scanWebsite(websiteUrl)
      const completedAt = new Date()
      const scanId = crypto.randomUUID()
      await db.insert(seoScans).values({ id: scanId, userId: schedule.userId, projectId: schedule.projectId, score: result.score, pagesScanned: result.pagesScanned, findings: result.findings, createdAt: completedAt })
      await db.update(seoScanSchedules).set({
        nextRunAt: nextScheduleAt(schedule.frequency, completedAt), lastRunAt: completedAt, lastStatus: 'succeeded', consecutiveFailures: 0, lastError: null, updatedAt: completedAt,
      }).where(and(eq(seoScanSchedules.id, schedule.id), eq(seoScanSchedules.userId, schedule.userId)))

      if (schedule.consecutiveFailures > 0) {
        await db.insert(seoScanAlerts).values({ id: crypto.randomUUID(), userId: schedule.userId, projectId: schedule.projectId, scheduleId: schedule.id, alertType: 'scan_recovered', message: 'A scheduled scan completed successfully after earlier failures.', createdAt: completedAt })
      }
      if (previous && result.score <= previous.score - 10) {
        await db.insert(seoScanAlerts).values({ id: crypto.randomUUID(), userId: schedule.userId, projectId: schedule.projectId, scheduleId: schedule.id, alertType: 'score_regressed', message: `SEO score dropped from ${previous.score} to ${result.score} since the previous scan.`, createdAt: completedAt })
      }
      return { id: schedule.id, status: 'succeeded' as const }
    } catch (error) {
      const completedAt = new Date()
      const failures = schedule.consecutiveFailures + 1
      const retry = retryAt(failures, completedAt)
      const message = error instanceof Error ? error.message.slice(0, 500) : 'The scheduled scan failed.'
      await db.update(seoScanSchedules).set({
        nextRunAt: retry ?? new Date(completedAt.getTime() + 365 * 24 * 60 * 60 * 1000), lastRunAt: completedAt,
        lastStatus: retry ? 'failed' : 'paused', consecutiveFailures: failures, lastError: message, updatedAt: completedAt,
      }).where(and(eq(seoScanSchedules.id, schedule.id), eq(seoScanSchedules.userId, schedule.userId)))
      if (failures >= MAX_FAILURES) {
        await db.insert(seoScanAlerts).values({ id: crypto.randomUUID(), userId: schedule.userId, projectId: schedule.projectId, scheduleId: schedule.id, alertType: 'scan_failed', message: `Scheduled scans were paused after ${MAX_FAILURES} consecutive failures: ${message}`, createdAt: completedAt })
      }
      return { id: schedule.id, status: 'failed' as const }
    }
  }))

  return NextResponse.json({ processed: results.length, results })
}
