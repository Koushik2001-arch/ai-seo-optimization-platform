import { and, desc, eq, gt, gte } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoProjects, seoScans } from '@/lib/db/schema'
import { scanWebsite } from '@/lib/seo/scan'

export const maxDuration = 60

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to run and save a scan.' }, { status: 401 })

  const recentScans = await db
    .select({ id: seoScans.id })
    .from(seoScans)
    .where(and(eq(seoScans.userId, session.user.id), gte(seoScans.createdAt, new Date(Date.now() - 60_000))))
    .limit(3)
  if (recentScans.length >= 3) return NextResponse.json({ error: 'For safety, you can run up to three scans per minute. Try again shortly.' }, { status: 429 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Enter a valid website address.' }, { status: 400 })
  }
  const rawUrl = typeof body === 'object' && body !== null && 'url' in body ? body.url : null
  if (typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    return NextResponse.json({ error: 'Enter a valid website address.' }, { status: 400 })
  }

  try {
    const result = await scanWebsite(rawUrl.trim())
    const now = new Date()
    const projectId = crypto.randomUUID()
    const [project] = await db
      .insert(seoProjects)
      .values({ id: projectId, userId: session.user.id, websiteUrl: result.scannedUrl, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: [seoProjects.userId, seoProjects.websiteUrl],
        set: { updatedAt: now },
      })
      .returning({ id: seoProjects.id })
    const scanId = crypto.randomUUID()
    await db.insert(seoScans).values({
      id: scanId,
      userId: session.user.id,
      projectId: project.id,
      score: result.score,
      pagesScanned: result.pagesScanned,
      findings: result.findings,
      createdAt: now,
    })

    return NextResponse.json({ ...result, id: scanId, projectId: project.id, createdAt: now.toISOString() })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The site could not be scanned right now.'
    return NextResponse.json({ error: message }, { status: 422 })
  }
}
