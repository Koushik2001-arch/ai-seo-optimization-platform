export type Phase4SignalsReport = {
  hreflangTags: Array<{ lang: string; href: string }>
  hasEcommerceOfferSchema: boolean
  hasLocalNapSignal: boolean
  internalLinkTopics: string[]
}

export function inspectPhase4Signals(html: string, baseUrl: string): Phase4SignalsReport {
  const hreflangTags: Array<{ lang: string; href: string }> = []
  const linkMatches = [...html.matchAll(/<link\b[^>]*rel\s*=\s*["']alternate["'][^>]*>/gi)]
  for (const [tag] of linkMatches) {
    const langMatch = tag.match(/hreflang\s*=\s*["']([^"']+)["']/i)
    const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i)
    if (langMatch?.[1] && hrefMatch?.[1]) {
      hreflangTags.push({ lang: langMatch[1], href: hrefMatch[1] })
    }
  }

  const hasEcommerceOfferSchema = /"@type"\s*:\s*"(?:Product|Offer)"/i.test(html)
  const hasLocalNapSignal = /tel:|<address\b/i.test(html)

  const host = (() => {
    try {
      return new URL(baseUrl).hostname
    } catch {
      return ''
    }
  })()

  const topicSet = new Set<string>()
  const anchorMatches = [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi)]
  for (const [, href] of anchorMatches) {
    try {
      const parsed = new URL(href, baseUrl)
      if (host && parsed.hostname !== host) continue
      const firstSeg = parsed.pathname.split('/').filter(Boolean)[0]
      if (firstSeg && firstSeg.length >= 3) topicSet.add(firstSeg.toLowerCase())
    } catch {
      continue
    }
  }

  return {
    hreflangTags,
    hasEcommerceOfferSchema,
    hasLocalNapSignal,
    internalLinkTopics: [...topicSet].slice(0, 20),
  }
}

export async function fetchCommonCrawlSample(domain: string): Promise<{
  source: 'common-crawl-cdx'
  coverageNote: string
  sampleUrls: string[]
}> {
  const cleanDomain = domain.replace(/^https?:\/\//i, '').split('/')[0].trim()
  const coverageNote = 'Common Crawl CDX sample (limited coverage; not a full backlink index).'
  if (!cleanDomain) return { source: 'common-crawl-cdx', coverageNote, sampleUrls: [] }

  try {
    const endpoint = `https://index.commoncrawl.org/CC-MAIN-2024-51-index?url=${encodeURIComponent(cleanDomain)}/*&output=json&limit=10`
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
    if (!res.ok) return { source: 'common-crawl-cdx', coverageNote, sampleUrls: [] }
    const text = await res.text()
    const sampleUrls = text
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        try {
          return (JSON.parse(line) as { url?: string }).url ?? ''
        } catch {
          return ''
        }
      })
      .filter(Boolean)
    return { source: 'common-crawl-cdx', coverageNote, sampleUrls: [...new Set(sampleUrls)].slice(0, 10) }
  } catch {
    return { source: 'common-crawl-cdx', coverageNote, sampleUrls: [] }
  }
}

export function applyWhiteLabelBranding<T extends Record<string, unknown>>(
  report: T,
  branding: { brandName: string; logoUrl?: string | null; accentColor?: string | null }
) {
  return {
    ...report,
    whiteLabel: {
      brandName: branding.brandName.trim() || 'Rank Riot',
      logoUrl: branding.logoUrl ?? null,
      accentColor: branding.accentColor ?? '#0f172a',
    },
  }
}

export function computeCompetitorTopicGaps(
  ownTopics: string[],
  competitorTopics: string[]
): string[] {
  const ownSet = new Set(ownTopics.map((t) => t.trim().toLowerCase()).filter(Boolean))
  return [...new Set(competitorTopics.map((t) => t.trim().toLowerCase()).filter((t) => t && !ownSet.has(t)))]
}

export function testAiAgentReadiness(html: string): {
  ready: boolean
  hasSemanticMain: boolean
  hasServiceText: boolean
  hasContactStep: boolean
  issues: string[]
} {
  const hasSemanticMain = /<(?:main|article|section)\b/i.test(html)
  const hasServiceText = /(?:services|pricing|book|order|appointment|consultation|products)/i.test(html)
  const hasContactStep = /href\s*=\s*["'](?:tel:|mailto:|https?:\/\/wa\.me)|<form\b/i.test(html)

  const issues: string[] = []
  if (!hasSemanticMain) issues.push('Missing semantic <main>, <article>, or <section> landmarks.')
  if (!hasServiceText) issues.push('No clear service, product, or pricing keywords found in HTML.')
  if (!hasContactStep) issues.push('No reachable contact step (tel:, mailto:, WhatsApp, or form) found.')

  return {
    ready: issues.length === 0,
    hasSemanticMain,
    hasServiceText,
    hasContactStep,
    issues,
  }
}

export function draftSiteFromBusinessProfile(input: {
  businessName: string
  tagline: string
  phone?: string
  whatsapp?: string
  address?: string
  services: string[]
  photoUrls?: string[]
}): { html: string } {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const name = esc(input.businessName.trim())
  const tagline = esc(input.tagline.trim())
  const servicesHtml = input.services.map((s) => `      <li>${esc(s.trim())}</li>`).join('\n')
  const photosHtml = (input.photoUrls ?? [])
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 6)
    .map((u) => `      <img src="${esc(u)}" alt="${name} photo" loading="lazy" />`)
    .join('\n')

  const contactLinks = [
    input.phone ? `<a href="tel:${esc(input.phone)}">Call ${esc(input.phone)}</a>` : '',
    input.whatsapp ? `<a href="https://wa.me/${esc(input.whatsapp.replace(/\D/g, ''))}">WhatsApp Us</a>` : '',
  ]
    .filter(Boolean)
    .join(' | ')

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${name} — ${tagline}</title>
  <meta name="description" content="${tagline}" />
</head>
<body>
  <main>
    <header>
      <h1>${name}</h1>
      <p>${tagline}</p>
      ${contactLinks ? `<p>${contactLinks}</p>` : ''}
      ${input.address ? `<address>${esc(input.address)}</address>` : ''}
    </header>
    <section>
      <h2>Our Services</h2>
      <ul>
${servicesHtml}
      </ul>
    </section>
    ${photosHtml ? `<section><h2>Gallery</h2>\n${photosHtml}\n    </section>` : ''}
  </main>
</body>
</html>
`
  return { html }
}

export function buildByokVisibilityNote(provider: string) {
  return {
    provider,
    sourceLabel: 'API answers (may differ from consumer web apps)',
    requiresUserKey: true,
  }
}
