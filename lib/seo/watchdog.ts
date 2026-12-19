import { fetchTextResource } from '@/lib/seo/scan'

export type DeployWatchdogResult = {
  url: string
  checkedAt: string
  healthy: boolean
  issues: Array<{
    id: 'accidental-noindex' | 'blocked-robots' | 'missing-title'
    severity: 'critical' | 'high'
    detail: string
    suggestedFix: string
  }>
}

export async function runDeployWatchdog(url: string): Promise<DeployWatchdogResult> {
  const parsed = new URL(url.startsWith('http') ? url : `https://${url}`)
  const [pageRes, robotsRes] = await Promise.all([
    fetchTextResource(parsed, parsed.hostname).catch(() => ({ status: 0, text: '' })),
    fetchTextResource(new URL('/robots.txt', parsed.origin), parsed.hostname).catch(() => ({ status: 0, text: '' })),
  ])

  const issues: DeployWatchdogResult['issues'] = []
  if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(pageRes.text)) {
    issues.push({
      id: 'accidental-noindex',
      severity: 'critical',
      detail: 'The live page has a meta robots noindex directive.',
      suggestedFix: 'Remove the noindex directive from the page metadata or layout.',
    })
  }
  if (/User-agent:\s*\*\s*[\r\n]+Disallow:\s*\/\s*$/im.test(robotsRes.text)) {
    issues.push({
      id: 'blocked-robots',
      severity: 'critical',
      detail: 'robots.txt blocks all crawlers with Disallow: /.',
      suggestedFix: 'Update robots.txt to Allow: / for public pages.',
    })
  }
  const titleMatch = pageRes.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (!titleMatch || !titleMatch[1].trim()) {
    issues.push({
      id: 'missing-title',
      severity: 'high',
      detail: 'The live page is missing a non-empty <title> tag.',
      suggestedFix: 'Restore a descriptive <title> tag in the page head.',
    })
  }

  return {
    url: parsed.toString(),
    checkedAt: new Date().toISOString(),
    healthy: issues.length === 0,
    issues,
  }
}
