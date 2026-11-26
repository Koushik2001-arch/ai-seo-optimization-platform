import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { scanWebsite } from '@/lib/seo/scan'

export const maxDuration = 60

const recentComparisons = new Map<string, number>()
const MAX_COMPETITORS = 2
const ONE_MINUTE = 60_000

type RequestBody = { siteUrl?: unknown; competitorDomains?: unknown }

function normalizedAddress(value: string) {
  const input = value.trim()
  const url = new URL(input.startsWith('http://') || input.startsWith('https://') ? input : `https://${input}`)
  if (url.username || url.password) throw new Error('Enter a public website address without login details.')
  return new URL('/', url.origin).toString()
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to compare websites.' }, { status: 401 })

  const previousComparison = recentComparisons.get(session.user.id)
  if (previousComparison && Date.now() - previousComparison < ONE_MINUTE) {
    return NextResponse.json({ error: 'For safety, you can run one competitor comparison per minute. Try again shortly.' }, { status: 429 })
  }

  let body: RequestBody
  try {
    body = await request.json() as RequestBody
  } catch {
    return NextResponse.json({ error: 'Enter your website and at least one competitor.' }, { status: 400 })
  }

  if (typeof body.siteUrl !== 'string' || body.siteUrl.trim().length < 1 || body.siteUrl.length > 2048) {
    return NextResponse.json({ error: 'Enter a valid website address for your site.' }, { status: 400 })
  }
  if (!Array.isArray(body.competitorDomains) || body.competitorDomains.length < 1 || body.competitorDomains.length > MAX_COMPETITORS || body.competitorDomains.some((domain) => typeof domain !== 'string' || domain.trim().length < 1 || domain.length > 2048)) {
    return NextResponse.json({ error: 'Enter one or two valid competitor website addresses.' }, { status: 400 })
  }

  let addresses: string[]
  try {
    addresses = [body.siteUrl, ...(body.competitorDomains as string[])].map(normalizedAddress)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Enter valid public website addresses.' }, { status: 400 })
  }
  const hosts = addresses.map((address) => new URL(address).hostname.toLowerCase())
  if (new Set(hosts).size !== hosts.length) {
    return NextResponse.json({ error: 'Use a different website for each comparison entry.' }, { status: 400 })
  }

  recentComparisons.set(session.user.id, Date.now())
  if (recentComparisons.size > 2_000) {
    const cutoff = Date.now() - ONE_MINUTE
    for (const [userId, timestamp] of recentComparisons) if (timestamp < cutoff) recentComparisons.delete(userId)
  }

  const scans = await Promise.allSettled(addresses.map((address) => scanWebsite(address, { maxPages: 1, timeBudgetMs: 12_000 })))
  const sites = scans.map((scan, index) => scan.status === 'fulfilled'
    ? {
      websiteUrl: scan.value.scannedUrl,
      score: scan.value.score,
      pagesScanned: scan.value.pagesScanned,
      partial: scan.value.partial,
      scoreBreakdown: scan.value.scoreBreakdown,
      findings: scan.value.findings,
    }
    : { websiteUrl: addresses[index], error: scan.reason instanceof Error ? scan.reason.message : 'This website could not be checked safely.' })

  const failedSite = sites.find((site): site is { websiteUrl: string; error: string } => 'error' in site)
  if (failedSite) {
    return NextResponse.json({ error: `${new URL(failedSite.websiteUrl).hostname} could not be checked safely.`, sites }, { status: 422 })
  }

  return NextResponse.json({ sites }, { headers: { 'Cache-Control': 'private, no-store' } })
}
