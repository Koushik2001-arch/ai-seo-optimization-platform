import { createHash } from 'node:crypto'
import type { Metadata } from 'next'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import '../../seo-report.css'
import { seoProjects, seoReportShares, seoScans, type SeoFinding } from '@/lib/db/schema'
import { calculateSeoScoreBreakdown } from '@/lib/seo/scoring'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export const metadata: Metadata = {
  title: 'Shared SEO report | Rank Riot',
  description: 'A read-only technical SEO scan report shared with a private link.',
  robots: { index: false, follow: false },
}

type PageProps = { params: Promise<{ token: string }> }

function formatDate(value: Date) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(value)
}

export default async function SharedReportPage({ params }: PageProps) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound()

  const tokenHash = createHash('sha256').update(token).digest('hex')
  const [share] = await db.select({ scanId: seoReportShares.scanId, userId: seoReportShares.userId })
    .from(seoReportShares)
    .where(and(
      eq(seoReportShares.tokenHash, tokenHash),
      isNull(seoReportShares.revokedAt),
      gt(seoReportShares.expiresAt, new Date()),
    ))
    .limit(1)
  if (!share) notFound()

  const [scan] = await db.select({ id: seoScans.id, projectId: seoScans.projectId, score: seoScans.score, pagesScanned: seoScans.pagesScanned, findings: seoScans.findings, createdAt: seoScans.createdAt })
    .from(seoScans)
    .where(and(eq(seoScans.id, share.scanId), eq(seoScans.userId, share.userId)))
    .limit(1)
  if (!scan) notFound()

  const [project] = await db.select({ websiteUrl: seoProjects.websiteUrl }).from(seoProjects)
    .where(and(eq(seoProjects.id, scan.projectId), eq(seoProjects.userId, share.userId)))
    .limit(1)
  if (!project) notFound()

  const findings = Array.isArray(scan.findings) ? scan.findings as SeoFinding[] : []
  const highPriorityCount = findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').length
  const localScore = calculateSeoScoreBreakdown(findings).localScore

  return (
    <main className="shared-report-page">
      <div className="shared-report-container">
        <a className="shared-report-brand" href="/" aria-label="Rank Riot home"><span className="mark-icon">R</span> RANK<span>RIOT</span><b>.</b></a>
        <header className="shared-report-header">
          <span className="panel-kicker">SHARED REPORT · VIEW ONLY</span>
          <h1>{project.websiteUrl}</h1>
          <p>Technical checks from a live, robots-aware crawl. This shared snapshot does not include workspace drafts, account details, or private action plans.</p>
          <div className="shared-report-metrics" aria-label="Scan summary">
            <div><span>SEO score</span><strong>{scan.score}<small>/100</small></strong></div>
            <div><span>Pages checked</span><strong>{scan.pagesScanned}</strong></div>
            <div><span>Findings</span><strong>{findings.length}</strong></div>
            <div><span>High priority</span><strong>{highPriorityCount}</strong></div>
            {localScore !== null && <div><span>Local readiness</span><strong>{localScore}<small>/100</small></strong></div>}
          </div>
          <p className="shared-report-caveat">Recommendations are based on the pages checked. They are not a promise of search rankings, traffic, or business results.</p>
          {localScore !== null && <p className="shared-report-caveat">Local readiness reflects public page and structured-data signals only; this report does not check Google Business Profile or third-party listings.</p>}
          <p className="shared-report-date">Scan completed <time dateTime={scan.createdAt.toISOString()}>{formatDate(scan.createdAt)}</time></p>
        </header>

        <section className="shared-report-findings" aria-labelledby="shared-findings-title">
          <div className="shared-report-section-heading"><div><span className="panel-kicker">OBSERVED ON THE SITE</span><h2 id="shared-findings-title">Scan findings</h2></div><span>{findings.length} total</span></div>
          {findings.length ? <div className="shared-report-list">{findings.map((finding) => (
            <article className="shared-report-finding" key={finding.id}>
              <div className="shared-report-finding-heading"><span className={`shared-report-severity severity-${finding.severity}`}>{finding.severity}</span><span className="shared-report-category">{finding.category ?? 'on-page'}{finding.element ? ` · ${finding.element}` : ''}</span></div>
              <h3>{finding.title}</h3>
              <p className="shared-report-url">{finding.url}</p>
              <p>{finding.evidence}</p>
              <div className="shared-report-recommendation"><strong>Recommended next step</strong><p>{finding.recommendation}</p></div>
            </article>
          ))}</div> : <p className="shared-report-empty">No findings were recorded for this scan.</p>}
        </section>
        <footer className="shared-report-footer"><span>Shared with a time-limited link · Rank Riot</span><a href="/">Learn about Rank Riot</a></footer>
      </div>
    </main>
  )
}
