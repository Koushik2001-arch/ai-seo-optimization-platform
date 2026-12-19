import { generateWithFreeLlm, resolveFreeLlmProvider, type FreeLlmProvider } from '@/lib/ai/free-llm'

export type OpenPageRankResult = {
  domain: string
  pageRankDecimal: number | null
  rank: string | null
  source: 'openpagerank' | 'unavailable'
}

export async function fetchOpenPageRank(
  domain: string,
  options: { apiKey?: string; timeoutMs?: number } = {},
): Promise<OpenPageRankResult> {
  const cleanDomain = domain.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].toLowerCase()
  const apiKey = options.apiKey ?? process.env.OPENPAGERANK_API_KEY?.trim()
  if (!apiKey || !cleanDomain) {
    return { domain: cleanDomain, pageRankDecimal: null, rank: null, source: 'unavailable' }
  }

  try {
    const endpoint = `https://openpagerank.com/api/v1.0/getPageRank?domains[]=${encodeURIComponent(cleanDomain)}`
    const res = await fetch(endpoint, {
      headers: { 'API-OPR': apiKey },
      signal: AbortSignal.timeout(options.timeoutMs ?? 5_000),
    })
    if (!res.ok) return { domain: cleanDomain, pageRankDecimal: null, rank: null, source: 'unavailable' }
    const data = (await res.json()) as {
      response?: Array<{ page_rank_decimal?: number; rank?: string | null }>
    }
    const first = data.response?.[0]
    return {
      domain: cleanDomain,
      pageRankDecimal: typeof first?.page_rank_decimal === 'number' ? first.page_rank_decimal : null,
      rank: typeof first?.rank === 'string' ? first.rank : null,
      source: 'openpagerank',
    }
  } catch {
    return { domain: cleanDomain, pageRankDecimal: null, rank: null, source: 'unavailable' }
  }
}

export type LlmKeywordInsight = {
  keyword: string
  intent: 'informational' | 'commercial' | 'transactional' | 'navigational'
  difficulty: 'low' | 'medium' | 'high'
  actionHint: string
}

export async function estimateKeywordInsightsWithFreeLlm(
  keywords: string[],
  domain: string,
  options: { preferredProvider?: FreeLlmProvider; apiKey?: string } = {},
): Promise<{ provider: FreeLlmProvider; model: string; insights: LlmKeywordInsight[] } | null> {
  const cleaned = [...new Set(keywords.map((k) => k.trim()).filter(Boolean))].slice(0, 10)
  if (!cleaned.length) return null

  const resolved = resolveFreeLlmProvider(options)
  if (!resolved) return null

  const prompt = [
    `You are an SEO strategist analyzing keywords for ${domain}.`,
    `Return ONLY valid JSON array (no markdown fences) with objects: {"keyword": string, "intent": "informational"|"commercial"|"transactional"|"navigational", "difficulty": "low"|"medium"|"high", "actionHint": string (max 15 words)}.`,
    `Keywords: ${JSON.stringify(cleaned)}`,
  ].join('\n')

  try {
    const res = await generateWithFreeLlm(prompt, {
      preferredProvider: options.preferredProvider,
      apiKey: options.apiKey,
      timeoutMs: 15_000,
    })
    const jsonMatch = res.text.match(/\[[\s\S]*\]/)
    if (!jsonMatch) return null
    const parsed = JSON.parse(jsonMatch[0]) as unknown
    if (!Array.isArray(parsed)) return null
    const insights: LlmKeywordInsight[] = parsed
      .filter((item): item is LlmKeywordInsight =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as LlmKeywordInsight).keyword === 'string' &&
        typeof (item as LlmKeywordInsight).actionHint === 'string',
      )
      .slice(0, 10)
    return { provider: res.provider, model: res.model, insights }
  } catch {
    return null
  }
}
