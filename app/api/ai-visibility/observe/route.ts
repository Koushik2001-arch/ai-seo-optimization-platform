import crypto from 'node:crypto'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { generateWithFreeLlm, resolveFreeLlmProvider, type FreeLlmProvider } from '@/lib/ai/free-llm'
import { checkPromptQuota } from '@/lib/plans'
import {
  getDailyPromptUsage,
  getOrCreateUserPlan,
  incrementDailyPromptUsage,
  requirePlanAccess,
} from '@/lib/user-plans'
import type { PromptObservation } from '@/lib/seo/ai-visibility'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to run a live AI visibility check.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  const userPlan = await getOrCreateUserPlan(session.user.id)
  const promptCountToday = await getDailyPromptUsage(session.user.id)
  const promptQuota = checkPromptQuota(userPlan.planTier, promptCountToday)
  if (!promptQuota.allowed) {
    return NextResponse.json(
      { error: promptQuota.message, upgradeRequired: true, limit: promptQuota.limit },
      { status: 403 }
    )
  }

  let body: { prompt?: unknown; websiteUrl?: unknown; apiKey?: unknown; provider?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  const websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : ''
  const userKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
  const preferredProvider =
    body.provider === 'groq' || body.provider === 'nvidia' || body.provider === 'gemini'
      ? (body.provider as FreeLlmProvider)
      : undefined

  if (!prompt || prompt.length > 500 || !websiteUrl) {
    return NextResponse.json({ error: 'Provide a prompt (under 500 chars) and websiteUrl.' }, { status: 400 })
  }
  const resolvedLlm = resolveFreeLlmProvider({ preferredProvider, apiKey: userKey })
  if (!resolvedLlm) {
    return NextResponse.json(
      { error: 'Provide a free Groq, NVIDIA, or Gemini API key (or set GROQ_API_KEY / NVIDIA_API_KEY / GEMINI_API_KEY) to run a live AI visibility check.' },
      { status: 400 }
    )
  }

  let domain = websiteUrl.toLowerCase()
  try {
    domain = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    // keep raw domain
  }
  const brandToken = domain.split('.')[0] || domain

  try {
    const llmResult = await generateWithFreeLlm(prompt, {
      preferredProvider,
      apiKey: userKey,
      timeoutMs: 20_000,
    })
    const answerText = llmResult.text
    const lower = answerText.toLowerCase()

    const brandMentioned = lower.includes(domain) || (brandToken.length >= 3 && lower.includes(brandToken))
    const urlCited = lower.includes(domain)

    const mentionedDomains = [...new Set((answerText.match(/\b[a-z0-9-]+\.(?:com|in|org|net|io|ai|co\.in)\b/gi) ?? []).map((d) => d.toLowerCase()))]
      .filter((d) => d !== domain)
      .slice(0, 5)

    const observation: PromptObservation = {
      id: `obs-${crypto.randomUUID().slice(0, 8)}`,
      prompt,
      surface: llmResult.provider === 'gemini' ? 'gemini' : 'chatgpt',
      brandMentioned,
      urlCited,
      citationUrl: urlCited ? `https://${domain}` : undefined,
      sentiment: brandMentioned ? 'positive' : 'neutral',
      competitorsMentioned: mentionedDomains,
      testedAt: new Date().toISOString(),
    }

    const usedToday = await incrementDailyPromptUsage(session.user.id)

    return NextResponse.json({
      observation,
      provider: llmResult.provider,
      model: llmResult.model,
      quota: { usedToday, dailyLimit: promptQuota.limit },
      answerExcerpt: answerText.slice(0, 600),
      sourceLabel: `Live ${llmResult.provider.toUpperCase()} (${llmResult.model}) answer`,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Live AI visibility check failed.' },
      { status: 502 }
    )
  }
}
