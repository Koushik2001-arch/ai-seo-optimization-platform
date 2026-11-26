import { desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardWorkspace } from '@/components/dashboard-workspace'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adsCampaignDrafts, adsCreatives, seoAiReviews, seoProjects, seoScans, type SeoFinding } from '@/lib/db/schema'

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ url?: string; gscConnected?: string; ga4Connected?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')

  const [projectRows, scanRows, reviewRows, draftRows, creativeRows, params] = await Promise.all([
    db.select({ id: seoProjects.id, websiteUrl: seoProjects.websiteUrl, createdAt: seoProjects.createdAt })
      .from(seoProjects).where(eq(seoProjects.userId, session.user.id)).orderBy(desc(seoProjects.updatedAt)).limit(50),
    db.select({ id: seoScans.id, projectId: seoScans.projectId, score: seoScans.score, pagesScanned: seoScans.pagesScanned, findings: seoScans.findings, createdAt: seoScans.createdAt })
      .from(seoScans).where(eq(seoScans.userId, session.user.id)).orderBy(desc(seoScans.createdAt)).limit(20),
    db.select({ id: seoAiReviews.id, scanId: seoAiReviews.scanId, status: seoAiReviews.status, stages: seoAiReviews.stages, createdAt: seoAiReviews.createdAt, updatedAt: seoAiReviews.updatedAt })
      .from(seoAiReviews).where(eq(seoAiReviews.userId, session.user.id)).orderBy(desc(seoAiReviews.updatedAt)).limit(20),
    db.select({ id: adsCampaignDrafts.id, platform: adsCampaignDrafts.platform, campaignName: adsCampaignDrafts.campaignName, objective: adsCampaignDrafts.objective, destinationUrl: adsCampaignDrafts.destinationUrl, dailyBudgetCents: adsCampaignDrafts.dailyBudgetCents, status: adsCampaignDrafts.status, createdAt: adsCampaignDrafts.createdAt, updatedAt: adsCampaignDrafts.updatedAt })
      .from(adsCampaignDrafts).where(eq(adsCampaignDrafts.userId, session.user.id)).orderBy(desc(adsCampaignDrafts.createdAt)).limit(50),
    db.select({ id: adsCreatives.id, filename: adsCreatives.filename, contentType: adsCreatives.contentType, sizeBytes: adsCreatives.sizeBytes, source: adsCreatives.source, prompt: adsCreatives.prompt, createdAt: adsCreatives.createdAt })
      .from(adsCreatives).where(eq(adsCreatives.userId, session.user.id)).orderBy(desc(adsCreatives.createdAt)).limit(100),
    searchParams,
  ])
  const urlByProject = new Map(projectRows.map((project) => [project.id, project.websiteUrl]))
  const reviewByScan = new Map(reviewRows.map((review) => [review.scanId, {
    id: review.id,
    status: review.status,
    stages: review.stages,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  }]))
  const initialProjects = projectRows.map((project) => ({ ...project, createdAt: project.createdAt.toISOString() }))
  const initialDrafts = draftRows.map((draft) => ({ ...draft, createdAt: draft.createdAt.toISOString(), updatedAt: draft.updatedAt.toISOString() }))
  const initialCreatives = creativeRows.map((creative) => ({ ...creative, createdAt: creative.createdAt.toISOString() }))
  const initialScans = scanRows.flatMap((scan) => {
    const websiteUrl = urlByProject.get(scan.projectId)
    if (!websiteUrl) return []
    return [{ ...scan, websiteUrl, findings: scan.findings as SeoFinding[], createdAt: scan.createdAt.toISOString(), review: reviewByScan.get(scan.id) ?? null }]
  })

  return <DashboardWorkspace name={session.user.name || session.user.email} userId={session.user.id} initialProjects={initialProjects} initialScans={initialScans} initialDrafts={initialDrafts} initialCreatives={initialCreatives} initialUrl={params.url?.slice(0, 2048)} authorizationReturned={params.gscConnected === '1'} analyticsAuthorizationReturned={params.ga4Connected === '1'} />
}
