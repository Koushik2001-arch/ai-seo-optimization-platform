import { del } from '@vercel/blob'
import { eq } from 'drizzle-orm'
import { removeAccountData } from '@/lib/account-data-cleanup'
import { db } from '@/lib/db'
import {
  adsCampaignDrafts,
  adsCreatives,
  seoAiReviews,
  seoContentDrafts,
  seoDeploymentVerifications,
  seoGithubPullRequests,
  seoProjects,
  seoRankChecks,
  seoRankTrackers,
  seoReportShares,
  seoScans,
  seoScanAlerts,
  seoScanSchedules,
  verification,
} from '@/lib/db/schema'

export async function deleteAccountData(userId: string, email: string) {
  const creatives = await db.select({ pathname: adsCreatives.pathname })
    .from(adsCreatives)
    .where(eq(adsCreatives.userId, userId))

  await removeAccountData(userId, email, {
    creativePaths: creatives.map(({ pathname }) => pathname),
    deleteCreative: del,
    deleteDatabaseRecords: async (accountUserId, accountEmail) => {
      await db.transaction(async (tx) => {
        await tx.delete(seoReportShares).where(eq(seoReportShares.userId, accountUserId))
        await tx.delete(seoContentDrafts).where(eq(seoContentDrafts.userId, accountUserId))
        await tx.delete(seoAiReviews).where(eq(seoAiReviews.userId, accountUserId))
        await tx.delete(seoGithubPullRequests).where(eq(seoGithubPullRequests.userId, accountUserId))
        await tx.delete(seoDeploymentVerifications).where(eq(seoDeploymentVerifications.userId, accountUserId))
        await tx.delete(seoScanAlerts).where(eq(seoScanAlerts.userId, accountUserId))
        await tx.delete(seoScanSchedules).where(eq(seoScanSchedules.userId, accountUserId))
        await tx.delete(seoRankChecks).where(eq(seoRankChecks.userId, accountUserId))
        await tx.delete(seoRankTrackers).where(eq(seoRankTrackers.userId, accountUserId))
        await tx.delete(seoScans).where(eq(seoScans.userId, accountUserId))
        await tx.delete(seoProjects).where(eq(seoProjects.userId, accountUserId))
        await tx.delete(adsCampaignDrafts).where(eq(adsCampaignDrafts.userId, accountUserId))
        await tx.delete(adsCreatives).where(eq(adsCreatives.userId, accountUserId))
        await tx.delete(verification).where(eq(verification.identifier, accountEmail))
      })
    },
  })
}
