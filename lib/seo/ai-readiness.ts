export type AiEngineId = 'chatgpt' | 'gemini' | 'perplexity' | 'claude'

export type AiCrawlerRole = 'search' | 'training'

export type AiCrawlerStatus = {
  bot: string
  engine: AiEngineId
  engineName: string
  role: AiCrawlerRole
  allowed: boolean
  reason: string
}

export type AiCodeSuggestion = {
  id: string
  filePath: string
  title: string
  reason: string
  impact: string
  content: string
}

export type AiReadinessReport = {
  websiteUrl: string
  hostname: string
  checkedAt: string
  overallScore: number
  knowsWebsiteVerdict: 'likely_known' | 'partially_discoverable' | 'invisible_to_ai'
  summary: string
  signals: {
    hasRobotsTxt: boolean
    hasLlmsTxt: boolean
    hasSitemapXml: boolean
    hasJsonLd: boolean
    hasSameAs: boolean
    hasFaqOrAnswerBlocks: boolean
    hasNoAiDirective: boolean
    title: string
    description: string
  }
  crawlers: AiCrawlerStatus[]
  trainingSteps: {
    step: number
    title: string
    status: 'done' | 'missing'
    detail: string
    targetEngines: string[]
  }[]
  codeSuggestions: AiCodeSuggestion[]
}

const AI_BOTS: { bot: string; engine: AiEngineId; engineName: string; role: AiCrawlerRole }[] = [
  { bot: 'GPTBot', engine: 'chatgpt', engineName: 'ChatGPT Training (OpenAI)', role: 'training' },
  { bot: 'OAI-SearchBot', engine: 'chatgpt', engineName: 'ChatGPT Search', role: 'search' },
  { bot: 'Google-Extended', engine: 'gemini', engineName: 'Google Gemini Training', role: 'training' },
  { bot: 'PerplexityBot', engine: 'perplexity', engineName: 'Perplexity AI Search', role: 'search' },
  { bot: 'ClaudeBot', engine: 'claude', engineName: 'Claude Training (Anthropic)', role: 'training' },
]

export function isPublicHttpHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase()
  if (!lower || lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) return false
  if (/^127\.|^10\.|^192\.168\.|^169\.254\.|^0\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return false
  if (lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc00:') || lower.startsWith('fd00:')) return false
  return lower.includes('.')
}

export function evaluateRobotsForAiBots(robotsText: string | null): AiCrawlerStatus[] {
  if (!robotsText) {
    return AI_BOTS.map((entry) => ({
      ...entry,
      allowed: true,
      reason: 'No robots.txt found; crawlers are not explicitly blocked, but explicit Allow rules are recommended.',
    }))
  }

  const lines = robotsText.split(/\r?\n/).map((line) => line.split('#')[0].trim()).filter(Boolean)
  const rulesByAgent = new Map<string, { allow: string[]; disallow: string[] }>()
  let activeAgents: string[] = []

  for (const line of lines) {
    const colon = line.indexOf(':')
    if (colon === -1) continue
    const key = line.slice(0, colon).trim().toLowerCase()
    const value = line.slice(colon + 1).trim()
    if (key === 'user-agent') {
      const agent = value.toLowerCase()
      if (!rulesByAgent.has(agent)) rulesByAgent.set(agent, { allow: [], disallow: [] })
      activeAgents = [agent]
    } else if (key === 'disallow' && activeAgents.length) {
      for (const agent of activeAgents) rulesByAgent.get(agent)?.disallow.push(value)
    } else if (key === 'allow' && activeAgents.length) {
      for (const agent of activeAgents) rulesByAgent.get(agent)?.allow.push(value)
    }
  }

  const wildcardRules = rulesByAgent.get('*')
  return AI_BOTS.map((entry) => {
    const specific = rulesByAgent.get(entry.bot.toLowerCase())
    const rules = specific ?? wildcardRules
    if (!rules) {
      return { ...entry, allowed: true, reason: 'Allowed by default (no blocking rule).' }
    }
    const blocksRoot = rules.disallow.includes('/') && !rules.allow.includes('/')
    return {
      ...entry,
      allowed: !blocksRoot,
      reason: blocksRoot
        ? `Blocked by ${specific ? entry.bot : '*'} Disallow: / rule in robots.txt.`
        : specific
          ? `Explicitly permitted for ${entry.bot} in robots.txt.`
          : 'Allowed via wildcard robots.txt rules.',
    }
  })
}

export function buildAiReadinessReport(input: {
  websiteUrl: string
  hostname: string
  robotsText: string | null
  llmsText: string | null
  sitemapText: string | null
  html: string
  confirmedSameAs?: string[]
}): AiReadinessReport {
  const { websiteUrl, hostname, robotsText, llmsText, sitemapText, html, confirmedSameAs } = input
  const cleanOrigin = websiteUrl.replace(/\/+$/, '')

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 140) : hostname
  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)
  const description = descMatch ? descMatch[1].trim().slice(0, 300) : `Official website of ${hostname}.`

  const hasRobotsTxt = Boolean(robotsText && robotsText.trim().length > 0)
  const hasLlmsTxt = Boolean(llmsText && llmsText.trim().length > 20)
  const hasSitemapXml = Boolean(sitemapText && /<urlset|<sitemapindex/i.test(sitemapText))
  const hasJsonLd = /<script[^>]+type=["']application\/ld\+json["'][^>]*>/i.test(html)
  const hasSameAs = /"sameAs"\s*:/i.test(html)
  const hasFaqOrAnswerBlocks = /FAQPage|"@type"\s*:\s*"Question"|<h2[^>]*>.*?\?/i.test(html)
  const hasNoAiDirective = /name=["']robots["'][^>]+content=["'][^"']*(?:noai|noimageai|noindex)/i.test(html)

  const crawlers = evaluateRobotsForAiBots(robotsText)
  const allowedCount = crawlers.filter((c) => c.allowed).length

  let score = 0
  score += Math.round((allowedCount / crawlers.length) * 40)
  // llms.txt is informational only and carries 0 score weight
  if (hasJsonLd) score += 25
  if (hasSameAs) score += 10
  if (hasSitemapXml) score += 15
  if (hasFaqOrAnswerBlocks) score += 10
  if (hasNoAiDirective) score = Math.max(0, score - 30)

  const knowsWebsiteVerdict: AiReadinessReport['knowsWebsiteVerdict'] =
    score >= 75 ? 'likely_known' : score >= 45 ? 'partially_discoverable' : 'invisible_to_ai'

  const summary =
    knowsWebsiteVerdict === 'likely_known'
      ? `${hostname} has strong AI discovery signals (${score}/100). ChatGPT, Gemini, Perplexity, and Claude can crawl and cite your brand.`
      : knowsWebsiteVerdict === 'partially_discoverable'
        ? `${hostname} is partially discoverable (${score}/100), but missing key AI training files like /llms.txt or entity JSON-LD.`
        : `${hostname} has low AI visibility (${score}/100). AI tools may not know or cite your site until you add crawler access, llms.txt, and structured data.`

  const brandName = hostname.replace(/^www\./, '').split('.')[0]
  const capitalizedBrand = brandName.charAt(0).toUpperCase() + brandName.slice(1)

  const codeSuggestions: AiCodeSuggestion[] = []

  if (!hasLlmsTxt) {
    codeSuggestions.push({
      id: 'add-llms-txt',
      filePath: 'public/llms.txt',
      title: 'Add /llms.txt for ChatGPT, Gemini & Claude',
      reason: 'Optional /llms.txt provides a clean markdown summary of your product and key URLs.',
      impact: '0 pts (informational only)',
      content: `# ${title}\n\n> ${description}\n\n## Core Pages\n- [Home](${cleanOrigin}/): Overview of ${capitalizedBrand}\n- [Pricing](${cleanOrigin}/pricing): Plans and capabilities\n- [Methodology](${cleanOrigin}/methodology): How ${capitalizedBrand} works\n\n## Sitemap\n- [XML Sitemap](${cleanOrigin}/sitemap.xml)\n`,
    })
  }

  if (!hasRobotsTxt || allowedCount < crawlers.length) {
    codeSuggestions.push({
      id: 'update-robots-txt',
      filePath: 'public/robots.txt',
      title: 'Allow AI Search Crawlers in robots.txt',
      reason: 'Explicitly allow GPTBot, OAI-SearchBot, Google-Extended, PerplexityBot, and ClaudeBot so AI engines can index your site.',
      impact: '+20 crawler access pts',
      content: `User-agent: *\nAllow: /\n\n# AI Search & Training Crawlers\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ChatGPT-User\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nSitemap: ${cleanOrigin}/sitemap.xml\n`,
    })
  }

  if (!hasJsonLd || !hasSameAs) {
    codeSuggestions.push({
      id: 'add-ai-entity-schema',
      filePath: 'public/ai-schema.json',
      title: 'Add Organization + FAQ JSON-LD Entity Schema',
      reason: 'Structured JSON-LD with sameAs entity links teaches Google Gemini, AI Overviews, and ChatGPT who you are.',
      impact: '+25 entity confidence pts',
      content: JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Organization',
              name: capitalizedBrand,
              url: cleanOrigin,
              description,
              ...(confirmedSameAs?.length ? { sameAs: confirmedSameAs } : {}),
            },
            {
              '@type': 'WebSite',
              name: title,
              url: cleanOrigin,
            },
            {
              '@type': 'FAQPage',
              mainEntity: [
                {
                  '@type': 'Question',
                  name: `What does ${capitalizedBrand} do?`,
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: description,
                  },
                },
              ],
            },
          ],
        },
        null,
        2
      ) + '\n',
    })
  }

  const trainingSteps: AiReadinessReport['trainingSteps'] = [
    {
      step: 1,
      title: 'Allow AI Crawlers in robots.txt',
      status: allowedCount === crawlers.length && hasRobotsTxt ? 'done' : 'missing',
      detail: 'Permit GPTBot, OAI-SearchBot, Google-Extended, PerplexityBot, and ClaudeBot so AI engines can read your public pages.',
      targetEngines: ['ChatGPT', 'Gemini', 'Perplexity', 'Claude'],
    },
    {
      step: 2,
      title: 'Publish /llms.txt Context File',
      status: hasLlmsTxt ? 'done' : 'missing',
      detail: 'Provide a concise markdown index at /llms.txt summarizing what your site does and linking to your authoritative pages.',
      targetEngines: ['ChatGPT', 'Gemini', 'Claude'],
    },
    {
      step: 3,
      title: 'Embed Organization + sameAs JSON-LD',
      status: hasJsonLd && hasSameAs ? 'done' : 'missing',
      detail: 'Connect your website to your GitHub, LinkedIn, and brand entities so Knowledge Graph & Gemini verify your identity.',
      targetEngines: ['Gemini', 'Google AI Overviews', 'ChatGPT'],
    },
    {
      step: 4,
      title: 'Maintain XML Sitemap & Quotable Q&A Blocks',
      status: hasSitemapXml && hasFaqOrAnswerBlocks ? 'done' : 'missing',
      detail: 'Keep /sitemap.xml updated and include direct 2-3 sentence answer blocks under question headings for AI citations.',
      targetEngines: ['Perplexity', 'ChatGPT Search', 'Google AI Overviews'],
    },
  ]

  return {
    websiteUrl: cleanOrigin,
    hostname,
    checkedAt: new Date().toISOString(),
    overallScore: score,
    knowsWebsiteVerdict,
    summary,
    signals: {
      hasRobotsTxt,
      hasLlmsTxt,
      hasSitemapXml,
      hasJsonLd,
      hasSameAs,
      hasFaqOrAnswerBlocks,
      hasNoAiDirective,
      title,
      description,
    },
    crawlers,
    trainingSteps,
    codeSuggestions,
  }
}
