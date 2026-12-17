import { and, desc, eq, inArray, max } from 'drizzle-orm'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardWorkspace } from '@/components/dashboard-workspace'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { getOrCreateUserPlan } from '@/lib/user-plans'
import { adsCampaignDrafts, adsCreatives, seoAiReviews, seoContentDrafts, seoProjects, seoReportShares, seoScans, seoScanAlerts, seoScanSchedules, type SeoFinding } from '@/lib/db/schema'
import '../workspace.css'
import '../search-console.css'
import '../ads-campaigns.css'
import '../meta-ads.css'
import '../meta-ads-controls.css'
import '../ads-creative-studio.css'
import '../seo-report.css'
import '../scan-schedule.css'
import '../account-settings.css'

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ url?: string; invite?: string; gscConnected?: string; ga4Connected?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null)
  if (!session?.user) redirect('/sign-in')

  const latestScanTimestamps = db.select({ projectId: seoScans.projectId, createdAt: max(seoScans.createdAt).as('created_at') })
    .from(seoScans).where(eq(seoScans.userId, session.user.id)).groupBy(seoScans.projectId).as('latest_scan_timestamps')
  const [userPlan, projectRows, scanRows, latestScanRows, reviewRows, contentDraftRows, draftRows, creativeRows, scheduleRows, alertRows, params] = await Promise.all([
    getOrCreateUserPlan(session.user.id),
    db.select({ id: seoProjects.id, websiteUrl: seoProjects.websiteUrl })
      .from(seoProjects).where(eq(seoProjects.userId, session.user.id)).orderBy(desc(seoProjects.updatedAt)).limit(50),
    db.select({ id: seoScans.id, projectId: seoScans.projectId, score: seoScans.score, pagesScanned: seoScans.pagesScanned, findings: seoScans.findings, createdAt: seoScans.createdAt })
      .from(seoScans).where(eq(seoScans.userId, session.user.id)).orderBy(desc(seoScans.createdAt)).limit(20),
    db.select({ projectId: latestScanTimestamps.projectId, score: seoScans.score, createdAt: seoScans.createdAt })
      .from(latestScanTimestamps)
      .innerJoin(seoScans, and(
        eq(seoScans.userId, session.user.id),
        eq(seoScans.projectId, latestScanTimestamps.projectId),
        eq(seoScans.createdAt, latestScanTimestamps.createdAt),
      )),
    db.select({ id: seoAiReviews.id, scanId: seoAiReviews.scanId, status: seoAiReviews.status, stages: seoAiReviews.stages, createdAt: seoAiReviews.createdAt, updatedAt: seoAiReviews.updatedAt })
      .from(seoAiReviews).where(eq(seoAiReviews.userId, session.user.id)).orderBy(desc(seoAiReviews.updatedAt)).limit(20),
    db.select({ id: seoContentDrafts.id, scanId: seoContentDrafts.scanId, findingId: seoContentDrafts.findingId, url: seoContentDrafts.url, seoTitle: seoContentDrafts.seoTitle, metaDescription: seoContentDrafts.metaDescription, h1: seoContentDrafts.h1, intro: seoContentDrafts.intro, status: seoContentDrafts.status, createdAt: seoContentDrafts.createdAt, updatedAt: seoContentDrafts.updatedAt }).from(seoContentDrafts).where(eq(seoContentDrafts.userId, session.user.id)).orderBy(desc(seoContentDrafts.updatedAt)).limit(200),
    db.select({ id: adsCampaignDrafts.id, platform: adsCampaignDrafts.platform, campaignName: adsCampaignDrafts.campaignName, objective: adsCampaignDrafts.objective, destinationUrl: adsCampaignDrafts.destinationUrl, dailyBudgetCents: adsCampaignDrafts.dailyBudgetCents, status: adsCampaignDrafts.status, createdAt: adsCampaignDrafts.createdAt, updatedAt: adsCampaignDrafts.updatedAt })
      .from(adsCampaignDrafts).where(eq(adsCampaignDrafts.userId, session.user.id)).orderBy(desc(adsCampaignDrafts.createdAt)).limit(50),
    db.select({ id: adsCreatives.id, filename: adsCreatives.filename, contentType: adsCreatives.contentType, sizeBytes: adsCreatives.sizeBytes, source: adsCreatives.source, prompt: adsCreatives.prompt, createdAt: adsCreatives.createdAt })
      .from(adsCreatives).where(eq(adsCreatives.userId, session.user.id)).orderBy(desc(adsCreatives.createdAt)).limit(100),
    db.select({ id: seoScanSchedules.id, projectId: seoScanSchedules.projectId, frequency: seoScanSchedules.frequency, nextRunAt: seoScanSchedules.nextRunAt, lastRunAt: seoScanSchedules.lastRunAt, lastStatus: seoScanSchedules.lastStatus, consecutiveFailures: seoScanSchedules.consecutiveFailures, lastError: seoScanSchedules.lastError })
      .from(seoScanSchedules).where(eq(seoScanSchedules.userId, session.user.id)),
    db.select({ id: seoScanAlerts.id, projectId: seoScanAlerts.projectId, alertType: seoScanAlerts.alertType, message: seoScanAlerts.message, isRead: seoScanAlerts.isRead, createdAt: seoScanAlerts.createdAt })
      .from(seoScanAlerts).where(eq(seoScanAlerts.userId, session.user.id)).orderBy(desc(seoScanAlerts.createdAt)).limit(20),
    searchParams,
  ])
  const shareRows = scanRows.length ? await db.select({ scanId: seoReportShares.scanId, expiresAt: seoReportShares.expiresAt, revokedAt: seoReportShares.revokedAt })
    .from(seoReportShares)
    .where(and(eq(seoReportShares.userId, session.user.id), inArray(seoReportShares.scanId, scanRows.map((scan) => scan.id)))) : []
  const activeShareByScan = new Map<string, string>(shareRows.filter((share) => !share.revokedAt && share.expiresAt.getTime() > Date.now()).map((share): [string, string] => [share.scanId, share.expiresAt.toISOString()]))
  const urlByProject = new Map(projectRows.map((project) => [project.id, project.websiteUrl]))
  const reviewByScan = new Map(reviewRows.map((review) => [review.scanId, {
    id: review.id,
    status: review.status,
    stages: review.stages,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  }]))
  const contentDraftsByScan = new Map<string, typeof contentDraftRows>()
  for (const draft of contentDraftRows) {
    const drafts = contentDraftsByScan.get(draft.scanId) ?? []
    drafts.push(draft)
    contentDraftsByScan.set(draft.scanId, drafts)
  }
  const latestScanByProject = new Map(latestScanRows.map((scan) => [scan.projectId, scan]))
  const initialProjects = projectRows.map((project) => {
    const latestScan = latestScanByProject.get(project.id)
    return {
      id: project.id,
      websiteUrl: project.websiteUrl,
      lastScannedAt: latestScan?.createdAt.toISOString() ?? null,
      latestScore: latestScan?.score ?? null,
    }
  }).sort((left, right) => (right.lastScannedAt ?? '').localeCompare(left.lastScannedAt ?? ''))
  const initialSchedules = scheduleRows.map((schedule) => ({ ...schedule, nextRunAt: schedule.nextRunAt.toISOString(), lastRunAt: schedule.lastRunAt?.toISOString() ?? null }))
  const initialAlerts = alertRows.map((alert) => ({ ...alert, createdAt: alert.createdAt.toISOString() }))
  const initialDrafts = draftRows.map((draft) => ({ ...draft, createdAt: draft.createdAt.toISOString(), updatedAt: draft.updatedAt.toISOString() }))
  const initialCreatives = creativeRows.map((creative) => ({ ...creative, createdAt: creative.createdAt.toISOString() }))
  const initialScans = scanRows.flatMap((scan) => {
    const websiteUrl = urlByProject.get(scan.projectId)
    if (!websiteUrl) return []
    const contentDrafts = (contentDraftsByScan.get(scan.id) ?? []).map((draft) => ({ ...draft, createdAt: draft.createdAt.toISOString(), updatedAt: draft.updatedAt.toISOString() }))
  return [{ ...scan, websiteUrl, findings: scan.findings as SeoFinding[], createdAt: scan.createdAt.toISOString(), review: reviewByScan.get(scan.id) ?? null, contentDrafts, shareExpiresAt: activeShareByScan.get(scan.id) ?? null }]
  })

  return <DashboardWorkspace name={session.user.name || session.user.email} email={session.user.email} userId={session.user.id} emailVerified={Boolean(session.user.emailVerified)} initialPlanTier={userPlan.planTier} initialProjects={initialProjects} initialScans={initialScans} initialDrafts={initialDrafts} initialCreatives={initialCreatives} initialSchedules={initialSchedules} initialAlerts={initialAlerts} initialNow={new Date().toISOString()} initialUrl={params.url?.slice(0, 2048)} invitationToken={params.invite?.slice(0, 64)} authorizationReturned={params.gscConnected === '1'} analyticsAuthorizationReturned={params.ga4Connected === '1'} />
}
