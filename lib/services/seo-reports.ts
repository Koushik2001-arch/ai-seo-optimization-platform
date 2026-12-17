import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoProjects, seoScans } from '@/lib/db/schema'
import { buildSeoReportCsv, getSeoReportWindow, type SeoReportPeriod } from '@/lib/seo/reports'

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to download scan reports.' }, { status: 401 })

  const period = new URL(request.url).searchParams.get('period')
  if (period !== 'weekly' && period !== 'monthly') {
    return NextResponse.json({ error: 'Choose a weekly or monthly report.' }, { status: 400 })
  }

  const { start, end } = getSeoReportWindow(period as SeoReportPeriod)
  const scans = await db.select({
    websiteUrl: seoProjects.websiteUrl,
    score: seoScans.score,
    pagesScanned: seoScans.pagesScanned,
    findings: seoScans.findings,
    createdAt: seoScans.createdAt,
  }).from(seoScans)
    .innerJoin(seoProjects, eq(seoProjects.id, seoScans.projectId))
    .where(and(
      eq(seoScans.userId, session.user.id),
      eq(seoProjects.userId, session.user.id),
      gte(seoScans.createdAt, start),
      lte(seoScans.createdAt, end),
    ))
    .orderBy(asc(seoScans.createdAt))

  const csv = buildSeoReportCsv(period, start, end, scans)
  const filename = `rank-riot-${period}-seo-report-${end.toISOString().slice(0, 10)}.csv`

  return new Response(csv, {
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Type': 'text/csv; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
