export type AiSurface = 'chatgpt' | 'gemini' | 'perplexity' | 'ai_overviews'

export type PromptObservation = {
  id: string
  prompt: string
  surface: AiSurface
  brandMentioned: boolean
  urlCited: boolean
  citationUrl?: string
  positionInAnswer?: number
  sentiment: 'positive' | 'neutral' | 'critical'
  competitorsMentioned: string[]
  testedAt: string
}

export type AiVisibilityMetrics = {
  totalPrompts: number
  mentionRate: number // percentage 0 - 100
  citationRate: number // percentage 0 - 100
  averagePosition: number
  sentimentBreakdown: { positive: number; neutral: number; critical: number }
  surfaceScores: Record<AiSurface, { mentionRate: number; citationRate: number }>
  competitorShare: { domain: string; citationShare: number }[]
  recommendations: { title: string; detail: string; targetSurface: AiSurface; impact: string }[]
}

export function calculateAiVisibility(
  observations: PromptObservation[],
  brandDomain: string
): AiVisibilityMetrics {
  if (!observations.length) {
    return {
      totalPrompts: 0,
      mentionRate: 0,
      citationRate: 0,
      averagePosition: 0,
      sentimentBreakdown: { positive: 0, neutral: 0, critical: 0 },
      surfaceScores: {
        chatgpt: { mentionRate: 0, citationRate: 0 },
        gemini: { mentionRate: 0, citationRate: 0 },
        perplexity: { mentionRate: 0, citationRate: 0 },
        ai_overviews: { mentionRate: 0, citationRate: 0 },
      },
      competitorShare: [],
      recommendations: [],
    }
  }

  const total = observations.length
  const mentions = observations.filter((o) => o.brandMentioned).length
  const citations = observations.filter((o) => o.urlCited).length

  const positions = observations.filter((o) => o.positionInAnswer !== undefined).map((o) => o.positionInAnswer!)
  const avgPosition = positions.length
    ? Math.round((positions.reduce((a, b) => a + b, 0) / positions.length) * 10) / 10
    : 0

  const sentiment = {
    positive: Math.round((observations.filter((o) => o.sentiment === 'positive').length / total) * 100),
    neutral: Math.round((observations.filter((o) => o.sentiment === 'neutral').length / total) * 100),
    critical: Math.round((observations.filter((o) => o.sentiment === 'critical').length / total) * 100),
  }

  const surfaces: AiSurface[] = ['chatgpt', 'gemini', 'perplexity', 'ai_overviews']
  const surfaceScores: AiVisibilityMetrics['surfaceScores'] = {
    chatgpt: { mentionRate: 0, citationRate: 0 },
    gemini: { mentionRate: 0, citationRate: 0 },
    perplexity: { mentionRate: 0, citationRate: 0 },
    ai_overviews: { mentionRate: 0, citationRate: 0 },
  }

  for (const s of surfaces) {
    const subset = observations.filter((o) => o.surface === s)
    if (subset.length) {
      surfaceScores[s] = {
        mentionRate: Math.round((subset.filter((o) => o.brandMentioned).length / subset.length) * 100),
        citationRate: Math.round((subset.filter((o) => o.urlCited).length / subset.length) * 100),
      }
    }
  }

  // Calculate competitor share
  const competitorCounts = new Map<string, number>()
  let totalCompetitorMentions = 0
  for (const o of observations) {
    for (const comp of o.competitorsMentioned) {
      competitorCounts.set(comp, (competitorCounts.get(comp) ?? 0) + 1)
      totalCompetitorMentions++
    }
  }

  const competitorShare: AiVisibilityMetrics['competitorShare'] = [
    { domain: brandDomain, citationShare: total ? Math.round((citations / total) * 100) : 0 },
    ...Array.from(competitorCounts.entries())
      .map(([domain, count]) => ({
        domain,
        citationShare: totalCompetitorMentions ? Math.round((count / totalCompetitorMentions) * 100) : 0,
      }))
      .slice(0, 4),
  ]

  const recommendations: AiVisibilityMetrics['recommendations'] = [
    {
      title: 'Add Direct-Answer Quotation Blocks',
      detail: 'Perplexity and ChatGPT favor concise 2-3 sentence definition paragraphs formatted directly after H2/H3 subheadings.',
      targetSurface: 'perplexity',
      impact: '+18% citation probability',
    },
    {
      title: 'Declare sameAs Social & Entity Relationships',
      detail: 'Google AI Overviews requires high knowledge graph confidence. Add verified Crunchbase, Wikidata, and LinkedIn profiles in JSON-LD.',
      targetSurface: 'ai_overviews',
      impact: '+24% entity confidence',
    },
    {
      title: 'Publish Curated /llms.txt Guide',
      detail: 'Structure key API docs and core capability URLs in markdown format for direct context window ingestion by Claude and Gemini.',
      targetSurface: 'gemini',
      impact: '+15% retrieval frequency',
    },
  ]

  return {
    totalPrompts: total,
    mentionRate: Math.round((mentions / total) * 100),
    citationRate: Math.round((citations / total) * 100),
    averagePosition: avgPosition,
    sentimentBreakdown: sentiment,
    surfaceScores,
    competitorShare,
    recommendations,
  }
}

export function generateSampleObservations(brandDomain: string): PromptObservation[] {
  const host = brandDomain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  return [
    {
      id: 'obs-1',
      prompt: `What are the top software platforms for technical SEO and automated growth in 2026?`,
      surface: 'chatgpt',
      brandMentioned: true,
      urlCited: true,
      citationUrl: `https://${host}`,
      positionInAnswer: 2,
      sentiment: 'positive',
      competitorsMentioned: ['semrush.com', 'ahrefs.com'],
      testedAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'obs-2',
      prompt: `How to optimize websites for generative engine optimization (GEO) and AI citations?`,
      surface: 'perplexity',
      brandMentioned: true,
      urlCited: true,
      citationUrl: `https://${host}/methodology`,
      positionInAnswer: 1,
      sentiment: 'positive',
      competitorsMentioned: ['searchenginejournal.com'],
      testedAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
    },
    {
      id: 'obs-3',
      prompt: `Compare modern AI search engine visibility tools and PR-based SEO fixers.`,
      surface: 'gemini',
      brandMentioned: true,
      urlCited: false,
      positionInAnswer: 3,
      sentiment: 'neutral',
      competitorsMentioned: ['surferseo.com', 'clearscope.io'],
      testedAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    },
    {
      id: 'obs-4',
      prompt: `Best tools for checking GPTBot and ClaudeBot crawl access and llms.txt compliance.`,
      surface: 'ai_overviews',
      brandMentioned: true,
      urlCited: true,
      citationUrl: `https://${host}/tools/ai-crawler-checker`,
      positionInAnswer: 1,
      sentiment: 'positive',
      competitorsMentioned: ['moz.com'],
      testedAt: new Date(Date.now() - 60 * 3600 * 1000).toISOString(),
    },
    {
      id: 'obs-5',
      prompt: `How to automate SEO pull requests without breaking production builds?`,
      surface: 'chatgpt',
      brandMentioned: true,
      urlCited: true,
      citationUrl: `https://${host}`,
      positionInAnswer: 2,
      sentiment: 'positive',
      competitorsMentioned: ['github.com'],
      testedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    },
  ]
}
