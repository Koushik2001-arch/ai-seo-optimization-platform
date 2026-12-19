import { and, eq, gte } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoProjects, seoScans } from '@/lib/db/schema'
import { checkWebsiteQuota, USER_PLANS } from '@/lib/plans'
import { scanWebsite } from '@/lib/seo/scan'
import { getOrCreateUserPlan } from '@/lib/user-plans'

export const maxDuration = 60

function sendEvent(controller: ReadableStreamDefaultController<Uint8Array>, encoder: TextEncoder, event: string, data: unknown) {
  controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to run and save a scan.' }, { status: 401 })
  const userId = session.user.id

  const recentScans = await db
    .select({ id: seoScans.id })
    .from(seoScans)
    .where(and(eq(seoScans.userId, userId), gte(seoScans.createdAt, new Date(Date.now() - 60_000))))
    .limit(3)
  if (recentScans.length >= 3) return NextResponse.json({ error: 'For safety, you can run up to three scans per minute. Try again shortly.' }, { status: 429 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Enter a valid website address.' }, { status: 400 })
  }
  const rawUrl = typeof body === 'object' && body !== null && 'url' in body ? body.url : null
  if (typeof rawUrl !== 'string' || rawUrl.trim().length < 1 || rawUrl.length > 2048) {
    return NextResponse.json({ error: 'Enter a valid website address.' }, { status: 400 })
  }

  const trimmedUrl = rawUrl.trim()
  let candidateOriginUrl = trimmedUrl
  try {
    const parsed = new URL(trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://') ? trimmedUrl : `https://${trimmedUrl}`)
    candidateOriginUrl = parsed.toString()
  } catch {
    // scanWebsite will validate and throw a clear error
  }

  const userPlan = await getOrCreateUserPlan(userId)
  const existingProjects = await db
    .select({ id: seoProjects.id, websiteUrl: seoProjects.websiteUrl })
    .from(seoProjects)
    .where(eq(seoProjects.userId, userId))

  const isExisting = existingProjects.some((p) => p.websiteUrl === candidateOriginUrl || p.websiteUrl === trimmedUrl)
  const quota = checkWebsiteQuota(userPlan.planTier, existingProjects.length, isExisting)
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.message, upgradeRequired: true, limit: quota.limit }, { status: 403 })
  }

  const maxPages = USER_PLANS[userPlan.planTier].limits.crawlPagesPerScan

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const result = await scanWebsite(trimmedUrl, {
          maxPages,
          onProgress: (progress) => sendEvent(controller, encoder, 'progress', progress),
        })
        const now = new Date()
        const [project] = await db
          .insert(seoProjects)
          .values({ id: crypto.randomUUID(), userId: userId, websiteUrl: result.scannedUrl, createdAt: now, updatedAt: now })
          .onConflictDoUpdate({
            target: [seoProjects.userId, seoProjects.websiteUrl],
            set: { updatedAt: now },
          })
          .returning({ id: seoProjects.id })
        const scanId = crypto.randomUUID()
        await db.insert(seoScans).values({
          id: scanId,
          userId: userId,
          projectId: project.id,
          score: result.score,
          pagesScanned: result.pagesScanned,
          findings: result.findings,
          createdAt: now,
        })
        sendEvent(controller, encoder, 'complete', {
          result: { ...result, id: scanId, projectId: project.id, createdAt: now.toISOString() },
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The site could not be scanned right now.'
        sendEvent(controller, encoder, 'error', { error: message })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no',
    },
  })
}
