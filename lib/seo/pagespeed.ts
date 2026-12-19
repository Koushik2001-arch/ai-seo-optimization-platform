import type { SeoFinding } from '@/lib/db/schema'

export type PageSpeedMetrics = {
  performanceScore: number
  lcpMs: number | null
  cls: number | null
  inpMs: number | null
  fcpMs: number | null
}

type PsiAudit = {
  numericValue?: number
}

type PsiResponse = {
  lighthouseResult?: {
    categories?: {
      performance?: {
        score?: number | null
      }
    }
    audits?: Record<string, PsiAudit | undefined>
  }
}

export function parsePageSpeedResponse(payload: unknown): PageSpeedMetrics | null {
  if (!payload || typeof payload !== 'object') return null
  const data = payload as PsiResponse
  const rawScore = data.lighthouseResult?.categories?.performance?.score
  if (typeof rawScore !== 'number' || !Number.isFinite(rawScore)) return null

  const audits = data.lighthouseResult?.audits ?? {}
  const num = (key: string) => {
    const val = audits[key]?.numericValue
    return typeof val === 'number' && Number.isFinite(val) ? val : null
  }

  return {
    performanceScore: Math.round(Math.max(0, Math.min(1, rawScore)) * 100),
    lcpMs: num('largest-contentful-paint') !== null ? Math.round(num('largest-contentful-paint')!) : null,
    cls: num('cumulative-layout-shift') !== null ? Number(num('cumulative-layout-shift')!.toFixed(3)) : null,
    inpMs: num('interaction-to-next-paint') !== null ? Math.round(num('interaction-to-next-paint')!) : null,
    fcpMs: num('first-contentful-paint') !== null ? Math.round(num('first-contentful-paint')!) : null,
  }
}

export async function fetchPageSpeedInsights(
  targetUrl: string,
  options: { apiKey?: string; timeoutMs?: number } = {},
): Promise<PageSpeedMetrics | null> {
  const apiKey = options.apiKey ?? process.env.PAGESPEED_API_KEY?.trim()
  const timeoutMs = options.timeoutMs ?? 6_000

  const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed')
  endpoint.searchParams.set('url', targetUrl)
  endpoint.searchParams.set('strategy', 'mobile')
  endpoint.searchParams.set('category', 'performance')
  if (apiKey) endpoint.searchParams.set('key', apiKey)

  try {
    const res = await fetch(endpoint.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return null
    const json = await res.json()
    return parsePageSpeedResponse(json)
  } catch {
    return null
  }
}

export function pageSpeedFindings(url: string, metrics: PageSpeedMetrics): SeoFinding[] {
  const findings: SeoFinding[] = []
  const cwvSummary = [
    `Mobile Performance ${metrics.performanceScore}/100`,
    metrics.lcpMs !== null ? `LCP ${(metrics.lcpMs / 1000).toFixed(2)}s` : null,
    metrics.cls !== null ? `CLS ${metrics.cls}` : null,
    metrics.inpMs !== null ? `INP ${metrics.inpMs}ms` : null,
  ].filter(Boolean).join(' · ')

  if (metrics.performanceScore < 50) {
    findings.push({
      id: 'psi-performance-low',
      url,
      title: 'Mobile Core Web Vitals performance is low',
      severity: 'high',
      evidence: cwvSummary,
      recommendation: 'Optimize largest contentful image/font loading, defer non-critical JavaScript, and enable caching.',
      category: 'performance',
      element: 'lighthouse mobile',
    })
  } else if (metrics.performanceScore < 80) {
    findings.push({
      id: 'psi-performance-fair',
      url,
      title: 'Mobile Core Web Vitals performance can be improved',
      severity: 'medium',
      evidence: cwvSummary,
      recommendation: 'Reduce render-blocking scripts/CSS and compress hero media to push mobile performance above 80.',
      category: 'performance',
      element: 'lighthouse mobile',
    })
  } else {
    findings.push({
      id: 'psi-performance-ok',
      url,
      title: 'Mobile Core Web Vitals performance is strong',
      severity: 'good',
      evidence: cwvSummary,
      recommendation: 'Keep monitoring Core Web Vitals after major theme or script updates.',
      category: 'performance',
      element: 'lighthouse mobile',
    })
  }

  if (metrics.lcpMs !== null && metrics.lcpMs > 2500) {
    findings.push({
      id: 'psi-lcp-slow',
      url,
      title: 'Largest Contentful Paint (LCP) exceeds 2.5s',
      severity: metrics.lcpMs > 4000 ? 'high' : 'medium',
      evidence: `Measured mobile LCP is ${(metrics.lcpMs / 1000).toFixed(2)}s (target <= 2.5s).`,
      recommendation: 'Preload the hero image or main webfont, reduce server TTFB, and remove render-blocking styles.',
      category: 'performance',
      element: 'largest-contentful-paint',
    })
  }

  if (metrics.cls !== null && metrics.cls > 0.1) {
    findings.push({
      id: 'psi-cls-high',
      url,
      title: 'Cumulative Layout Shift (CLS) exceeds 0.1',
      severity: metrics.cls > 0.25 ? 'high' : 'medium',
      evidence: `Measured mobile CLS is ${metrics.cls} (target <= 0.1).`,
      recommendation: 'Set explicit width/height attributes on images and reserve space for banners or embeds.',
      category: 'performance',
      element: 'cumulative-layout-shift',
    })
  }

  return findings
}
