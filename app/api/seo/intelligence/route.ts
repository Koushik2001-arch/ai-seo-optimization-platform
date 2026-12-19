import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { checkKeywordQuota } from '@/lib/plans'
import { type FreeLlmProvider } from '@/lib/ai/free-llm'
import { estimateKeywordInsightsWithFreeLlm, fetchOpenPageRank } from '@/lib/seo/backlinks'
import {
  analyzeKeywordCannibalization,
  calculateSeoShareOfVoice,
  type SearchConsoleQueryPageRow,
} from '@/lib/seo/keyword-intelligence'
import { getOrCreateUserPlan, requirePlanAccess } from '@/lib/user-plans'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to run keyword intelligence.' }, { status: 401 })
  }

  const planError = await requirePlanAccess(session.user.id, 'pro_max')
  if (planError) return planError

  let body: {
    targetDomain?: unknown
    queryPageRows?: unknown
    shareOfVoiceEntries?: unknown
    provider?: unknown
    apiKey?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const rows: SearchConsoleQueryPageRow[] = Array.isArray(body.queryPageRows)
    ? body.queryPageRows.filter(
        (r): r is SearchConsoleQueryPageRow =>
          typeof r === 'object' &&
          r !== null &&
          typeof (r as SearchConsoleQueryPageRow).query === 'string' &&
          typeof (r as SearchConsoleQueryPageRow).page === 'string' &&
          typeof (r as SearchConsoleQueryPageRow).clicks === 'number' &&
          typeof (r as SearchConsoleQueryPageRow).impressions === 'number' &&
          typeof (r as SearchConsoleQueryPageRow).position === 'number',
      )
    : []

  const userPlan = await getOrCreateUserPlan(session.user.id)
  const uniqueKeywords = new Set(rows.map((r) => r.query.trim().toLowerCase()).filter(Boolean)).size
  const keywordQuota = checkKeywordQuota(userPlan.planTier, uniqueKeywords)
  if (!keywordQuota.allowed) {
    return NextResponse.json(
      { error: keywordQuota.message, upgradeRequired: true, limit: keywordQuota.limit },
      { status: 403 },
    )
  }

  const cannibalization = analyzeKeywordCannibalization(rows)

  const targetDomain = typeof body.targetDomain === 'string' ? body.targetDomain.trim() : ''
  const sovEntries = Array.isArray(body.shareOfVoiceEntries)
    ? body.shareOfVoiceEntries.filter(
        (e): e is {
          domain: string
          impressions: number
          clicks: number
          avgPosition: number
          trackedKeywords: number
        } =>
          typeof e === 'object' &&
          e !== null &&
          typeof (e as { domain?: unknown }).domain === 'string' &&
          typeof (e as { impressions?: unknown }).impressions === 'number' &&
          typeof (e as { clicks?: unknown }).clicks === 'number' &&
          typeof (e as { avgPosition?: unknown }).avgPosition === 'number' &&
          typeof (e as { trackedKeywords?: unknown }).trackedKeywords === 'number',
      )
    : []

  const shareOfVoice = targetDomain && sovEntries.length
    ? calculateSeoShareOfVoice(sovEntries, targetDomain)
    : null

  const preferredProvider =
    body.provider === 'groq' || body.provider === 'nvidia' || body.provider === 'gemini'
      ? (body.provider as FreeLlmProvider)
      : undefined
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : undefined

  const uniqueKeywordList = [...new Set(rows.map((r) => r.query.trim()).filter(Boolean))]
  const [backlinkAuthority, llmKeywordInsights] = await Promise.all([
    targetDomain ? fetchOpenPageRank(targetDomain) : Promise.resolve(null),
    uniqueKeywordList.length && targetDomain
      ? estimateKeywordInsightsWithFreeLlm(uniqueKeywordList, targetDomain, { preferredProvider, apiKey })
      : Promise.resolve(null),
  ])

  return NextResponse.json({
    cannibalization,
    shareOfVoice,
    backlinkAuthority,
    llmKeywordInsights,
    quota: {
      keywordsAnalyzed: uniqueKeywords,
      dailyLimit: keywordQuota.limit,
    },
  })
}
