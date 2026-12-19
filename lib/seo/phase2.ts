import type { SeoFinding } from '@/lib/db/schema'

export type BusinessType = 'local-business' | 'ecommerce' | 'saas' | 'blog' | 'agency' | 'general'

export function detectBusinessType(html: string, url: string): BusinessType {
  const lowerHtml = html.toLowerCase()
  const lowerUrl = url.toLowerCase()

  if (/localbusiness|postaladdress|openinghoursspecification|href=["']tel:/i.test(html) && /<address\b/i.test(html)) {
    return 'local-business'
  }
  if (/add to cart|"@type"\s*:\s*"product"|\/checkout|\/cart\b/i.test(lowerHtml) || /\/shop|\/store/.test(lowerUrl)) {
    return 'ecommerce'
  }
  if (/pricing|free trial|sign up|api docs|dashboard|"@type"\s*:\s*"softwareapplication"/i.test(lowerHtml)) {
    return 'saas'
  }
  if (/"@type"\s*:\s*"(?:blogposting|newsarticle|article)"/i.test(lowerHtml) || /<article\b/i.test(lowerHtml)) {
    return 'blog'
  }
  if (/portfolio|case stud|our services|book a call|agency/i.test(lowerHtml)) {
    return 'agency'
  }
  return 'general'
}

export type EnquiryPathReport = {
  passed: boolean
  phoneLinks: string[]
  whatsappLinks: string[]
  emailLinks: string[]
  formsCount: number
  submittableFormsCount: number
  issues: string[]
}

export function testEnquiryPaths(html: string): EnquiryPathReport {
  const phoneLinks = [...html.matchAll(/href\s*=\s*["'](tel:[^"']+)["']/gi)].map((m) => m[1])
  const whatsappLinks = [...html.matchAll(/href\s*=\s*["'](https?:\/\/(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)[^"']*)["']/gi)].map((m) => m[1])
  const emailLinks = [...html.matchAll(/href\s*=\s*["'](mailto:[^"']+)["']/gi)].map((m) => m[1])

  const forms = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)]
  const formsCount = forms.length
  let submittableFormsCount = 0
  for (const [, formBody] of forms) {
    if (/<(?:button|input)\b[^>]*type\s*=\s*["']submit["']|<button\b(?![^>]*type\s*=\s*["'](?:button|reset)["'])/i.test(formBody)) {
      submittableFormsCount += 1
    }
  }

  const issues: string[] = []
  if (phoneLinks.length === 0 && whatsappLinks.length === 0 && emailLinks.length === 0 && formsCount === 0) {
    issues.push('No phone (tel:), WhatsApp, email (mailto:), or contact form was found on the page.')
  }
  if (formsCount > 0 && submittableFormsCount === 0) {
    issues.push('A form was detected without a submit button.')
  }

  return {
    passed: issues.length === 0,
    phoneLinks,
    whatsappLinks,
    emailLinks,
    formsCount,
    submittableFormsCount,
    issues,
  }
}

export type PrioritizedActionItem = {
  findingId: string
  url: string
  title: string
  severity: SeoFinding['severity']
  effort: 'low' | 'medium' | 'high'
  howToVerify: string
  recommendation: string
}

const SEVERITY_ORDER: Record<SeoFinding['severity'], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  good: 4,
}

export function buildPrioritizedActionPlan(findings: SeoFinding[]): PrioritizedActionItem[] {
  return findings
    .filter((f) => f.severity !== 'good')
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    .map((f) => {
      const id = f.id.toLowerCase()
      const effort: 'low' | 'medium' | 'high' =
        /title|description|alt|robots|llms|og-|canonical|noindex/.test(id)
          ? 'low'
          : /schema|h1|thin-content|enquiry|local/.test(id)
            ? 'medium'
            : 'high'

      const howToVerify = /noindex|robots/.test(id)
        ? 'Fetch the live page and /robots.txt and confirm indexing is allowed.'
        : /title|description|h1/.test(id)
          ? 'Inspect the rendered HTML head/body and rescan the URL in Rank Riot.'
          : /schema/.test(id)
            ? 'Validate the JSON-LD block in Google Rich Results Test and rescan.'
            : /slow|response/.test(id)
              ? 'Run PageSpeed Insights on the URL and check TTFB / LCP.'
              : 'Rescan the page in Rank Riot after deploying the fix.'

      return {
        findingId: f.id,
        url: f.url,
        title: f.title,
        severity: f.severity,
        effort,
        howToVerify,
        recommendation: f.recommendation,
      }
    })
}

export type FixRiskLevel = 'low risk' | 'needs developer review'

export function classifyFixRisk(filePath: string, changeType?: string): { risk: FixRiskLevel; reason: string } {
  const lower = filePath.toLowerCase()
  if (
    lower.endsWith('robots.txt') ||
    lower.endsWith('llms.txt') ||
    lower.endsWith('.json') ||
    changeType === 'meta' ||
    changeType === 'schema'
  ) {
    return {
      risk: 'low risk',
      reason: 'Metadata, robots, or JSON-LD update that does not alter application logic or routing.',
    }
  }
  return {
    risk: 'needs developer review',
    reason: 'Edits application source code or templates; review the diff and run a build before merging.',
  }
}

export function checkDoNoHarm(
  pageUrl: string,
  gscPages: Array<{ page: string; clicks: number; impressions?: number }>
): { warning: boolean; clicks: number; message: string | null } {
  const normalized = pageUrl.replace(/\/+$/, '').toLowerCase()
  const match = gscPages.find((p) => p.page.replace(/\/+$/, '').toLowerCase() === normalized)
  if (match && match.clicks >= 10) {
    return {
      warning: true,
      clicks: match.clicks,
      message: `Do-no-harm warning: this page already receives ${match.clicks} Search Console clicks. Review carefully before changing its title, H1, or URL.`,
    }
  }
  return { warning: false, clicks: match?.clicks ?? 0, message: null }
}

export type CoreWebVitalsResult = {
  available: boolean
  performanceScore: number | null
  lcpMs: number | null
  cls: number | null
  inpMs: number | null
  error?: string
}

export async function fetchCoreWebVitals(url: string, apiKey?: string): Promise<CoreWebVitalsResult> {
  try {
    const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed')
    endpoint.searchParams.set('url', url)
    endpoint.searchParams.set('strategy', 'mobile')
    endpoint.searchParams.set('category', 'performance')
    if (apiKey?.trim()) endpoint.searchParams.set('key', apiKey.trim())

    const res = await fetch(endpoint.toString(), {
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    })
    if (!res.ok) {
      return { available: false, performanceScore: null, lcpMs: null, cls: null, inpMs: null, error: `PageSpeed API returned HTTP ${res.status}` }
    }
    const data = (await res.json()) as Record<string, unknown>
    const lighthouse = data.lighthouseResult as Record<string, unknown> | undefined
    const categories = lighthouse?.categories as Record<string, { score?: number }> | undefined
    const audits = lighthouse?.audits as Record<string, { numericValue?: number }> | undefined
    const perfRaw = categories?.performance?.score
    return {
      available: true,
      performanceScore: typeof perfRaw === 'number' ? Math.round(perfRaw * 100) : null,
      lcpMs: typeof audits?.['largest-contentful-paint']?.numericValue === 'number' ? Math.round(audits['largest-contentful-paint'].numericValue) : null,
      cls: typeof audits?.['cumulative-layout-shift']?.numericValue === 'number' ? Number(audits['cumulative-layout-shift'].numericValue.toFixed(3)) : null,
      inpMs: typeof audits?.['interaction-to-next-paint']?.numericValue === 'number' ? Math.round(audits['interaction-to-next-paint'].numericValue) : null,
    }
  } catch (err) {
    return {
      available: false,
      performanceScore: null,
      lcpMs: null,
      cls: null,
      inpMs: null,
      error: err instanceof Error ? err.message : 'PageSpeed Insights request failed.',
    }
  }
}

export function evaluateExpiryAlertThreshold(daysRemaining: number | null): 30 | 14 | 7 | 0 | null {
  if (daysRemaining === null) return null
  if (daysRemaining <= 0) return 0
  if (daysRemaining <= 7) return 7
  if (daysRemaining <= 14) return 14
  if (daysRemaining <= 30) return 30
  return null
}

export type FixReceipt = {
  whatChanged: string[]
  why: string
  pullRequestUrl: string
  beforeScore: number | null
  afterScore: number | null
  scoreDelta: number | null
  verifiedAt: string
}

export function buildFixReceipt(input: {
  whatChanged: string[]
  why: string
  pullRequestUrl: string
  beforeScore: number | null
  afterScore: number | null
}): FixReceipt {
  const scoreDelta =
    input.beforeScore !== null && input.afterScore !== null
      ? input.afterScore - input.beforeScore
      : null
  return {
    ...input,
    scoreDelta,
    verifiedAt: new Date().toISOString(),
  }
}
