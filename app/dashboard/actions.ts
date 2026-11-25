'use server'

import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adsCampaignDrafts, type AdsCampaignDraft, type AdsCampaignDraftView, type AdsCampaignObjective, type AdsCampaignPlatform } from '@/lib/db/schema'

function toDraftView(row: AdsCampaignDraft): AdsCampaignDraftView {
  return {
    id: row.id,
    platform: row.platform,
    campaignName: row.campaignName,
    objective: row.objective,
    destinationUrl: row.destinationUrl,
    dailyBudgetCents: row.dailyBudgetCents,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function createAdsCampaignDraft(input: unknown) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false as const, error: 'Sign in to save a campaign draft.' }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false as const, error: 'Check the campaign details and try again.' }
  }

  const values = input as Record<string, unknown>
  const platforms: AdsCampaignPlatform[] = ['meta', 'google']
  const objectives: AdsCampaignObjective[] = ['awareness', 'traffic', 'leads', 'sales']
  if (typeof values.platform !== 'string' || !platforms.includes(values.platform as AdsCampaignPlatform)) {
    return { ok: false as const, error: 'Choose Meta Ads or Google Ads.' }
  }
  if (typeof values.objective !== 'string' || !objectives.includes(values.objective as AdsCampaignObjective)) {
    return { ok: false as const, error: 'Choose a campaign objective.' }
  }
  if (typeof values.campaignName !== 'string' || values.campaignName.trim().length < 1 || values.campaignName.trim().length > 100) {
    return { ok: false as const, error: 'Campaign names must be between 1 and 100 characters.' }
  }
  if (typeof values.destinationUrl !== 'string' || values.destinationUrl.length > 2048) {
    return { ok: false as const, error: 'Enter a valid HTTPS destination URL.' }
  }
  let destinationUrl: string
  try {
    const parsedUrl = new URL(values.destinationUrl)
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) throw new Error('Invalid URL')
    destinationUrl = parsedUrl.toString()
  } catch {
    return { ok: false as const, error: 'Enter a valid HTTPS destination URL.' }
  }
  if (typeof values.dailyBudgetCents !== 'number' || !Number.isSafeInteger(values.dailyBudgetCents) || values.dailyBudgetCents < 1 || values.dailyBudgetCents > 10_000_000) {
    return { ok: false as const, error: 'Set a daily planning budget between $0.01 and $100,000.' }
  }

  try {
    const [draft] = await db.insert(adsCampaignDrafts).values({
      id: crypto.randomUUID(),
      userId: session.user.id,
      platform: values.platform as AdsCampaignPlatform,
      campaignName: values.campaignName.trim(),
      objective: values.objective as AdsCampaignObjective,
      destinationUrl,
      dailyBudgetCents: values.dailyBudgetCents,
      status: 'draft',
    }).returning()
    revalidatePath('/dashboard')
    return { ok: true as const, draft: toDraftView(draft) }
  } catch {
    return { ok: false as const, error: 'The draft could not be saved. Please try again.' }
  }
}

export async function deleteAdsCampaignDraft(id: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false as const, error: 'Sign in to manage campaign drafts.' }
  if (typeof id !== 'string' || id.length < 1 || id.length > 80) {
    return { ok: false as const, error: 'This draft could not be found.' }
  }

  try {
    await db.delete(adsCampaignDrafts).where(and(eq(adsCampaignDrafts.id, id), eq(adsCampaignDrafts.userId, session.user.id)))
    revalidatePath('/dashboard')
    return { ok: true as const }
  } catch {
    return { ok: false as const, error: 'The draft could not be deleted. Please try again.' }
  }
}
