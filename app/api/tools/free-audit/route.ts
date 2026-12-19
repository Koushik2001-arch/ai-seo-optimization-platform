import { NextResponse } from 'next/server'
import { scanWebsite } from '@/lib/seo/scan'
import { buildPrioritizedActionPlan, detectBusinessType } from '@/lib/seo/phase2'

export const maxDuration = 30

const rateWindow = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = rateWindow.get(ip)
  if (!entry || entry.resetAt <= now) {
    rateWindow.set(ip, { count: 1, resetAt: now + 60_000 })
    return true
  }
  if (entry.count >= 5) return false
  entry.count += 1
  return true
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Rate limit reached. Try again in one minute.' }, { status: 429 })
  }

  let body: { url?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Enter a valid website URL.' }, { status: 400 })
  }

  const rawUrl = typeof body.url === 'string' ? body.url.trim() : ''
  if (!rawUrl) {
    return NextResponse.json({ error: 'Enter a website URL to audit.' }, { status: 400 })
  }

  try {
    const result = await scanWebsite(rawUrl, { maxPages: 3, timeBudgetMs: 12_000 })
    const actionPlan = buildPrioritizedActionPlan(result.findings)
    const topThreeProblems = actionPlan.slice(0, 3)

    return NextResponse.json({
      scannedUrl: result.scannedUrl,
      score: result.score,
      geoScore: result.geoScore,
      scoreBreakdown: result.scoreBreakdown,
      pagesScanned: result.pagesScanned,
      maxPages: result.maxPages,
      partial: result.partial,
      topThreeProblems,
      totalIssues: actionPlan.length,
      businessTypeHint: detectBusinessType(result.findings.map((f) => f.evidence).join(' '), result.scannedUrl),
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not audit that website.' },
      { status: 400 }
    )
  }
}
