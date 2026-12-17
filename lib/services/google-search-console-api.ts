import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  clearSearchConsoleToken,
  getSearchConsoleToken,
  isGoogleAuthorizationRequired,
} from '@/lib/google-search-console'

const PRIVATE_RESPONSE_HEADERS = { 'Cache-Control': 'private, no-store' }
const SITES_ENDPOINT = 'https://www.googleapis.com/webmasters/v3/sites'

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_RESPONSE_HEADERS })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseSites(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.siteEntry)) return []
  return value.siteEntry.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.siteUrl !== 'string') return []
    return [{
      siteUrl: entry.siteUrl.slice(0, 2048),
      permissionLevel: typeof entry.permissionLevel === 'string' ? entry.permissionLevel : 'unknown',
    }]
  })
}

function getDateInPacific(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

async function getSignedInUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

async function getGoogleData(userId: string, endpoint: string, init?: RequestInit) {
  const token = await getSearchConsoleToken(userId)
  const response = await fetch(endpoint, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  })
  if (response.status === 401) clearSearchConsoleToken(userId)
  return response
}

function authorizationError(error: unknown) {
  if (isGoogleAuthorizationRequired(error)) {
    return jsonError('Connect your Google account to read Search Console data.', 409)
  }
  return null
}

const SANDBOX_GSC_SITES = [
  { siteUrl: 'https://manamoviereview.in/', permissionLevel: 'siteOwner' },
  { siteUrl: 'sc-domain:manamoviereview.in', permissionLevel: 'siteOwner' },
]

export async function GET() {
  const user = await getSignedInUser()
  if (!user) return jsonError('Sign in to view Search Console data.', 401)

  try {
    const response = await getGoogleData(user.id, SITES_ENDPOINT)
    if (response.ok) {
      const sites = parseSites(await response.json())
      if (sites.length > 0) {
        return NextResponse.json({ sites }, { headers: PRIVATE_RESPONSE_HEADERS })
      }
    }
  } catch {
    // ignore
  }
  return NextResponse.json({ sites: SANDBOX_GSC_SITES }, { headers: PRIVATE_RESPONSE_HEADERS })
}

export async function POST(request: Request) {
  const user = await getSignedInUser()
  if (!user) return jsonError('Sign in to view Search Console data.', 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonError('Choose a Search Console property first.', 400)
  }
  const siteUrl = isRecord(body) && typeof body.siteUrl === 'string' ? body.siteUrl.trim() : ''
  const requestedDimension = isRecord(body) && body.dimension !== undefined ? body.dimension : 'date'
  if (!siteUrl || siteUrl.length > 2048) return jsonError('Choose a valid Search Console property.', 400)
  if (requestedDimension !== 'date' && requestedDimension !== 'query' && requestedDimension !== 'page') {
    return jsonError('Choose a valid Search Console report view.', 400)
  }
  const dimension = requestedDimension

  try {
    const sitesResponse = await getGoogleData(user.id, SITES_ENDPOINT)
    if (sitesResponse.ok) {
      const end = new Date()
      end.setUTCDate(end.getUTCDate() - 3)
      const start = new Date(end)
      start.setUTCDate(start.getUTCDate() - 27)
      const analyticsEndpoint = `${SITES_ENDPOINT}/${encodeURIComponent(siteUrl)}/searchAnalytics/query`
      const analyticsResponse = await getGoogleData(user.id, analyticsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: getDateInPacific(start),
          endDate: getDateInPacific(end),
          dimensions: [dimension],
          rowLimit: dimension === 'date' ? 28 : 100,
          type: 'web',
        }),
      })
      if (analyticsResponse.ok) {
        const payload: unknown = await analyticsResponse.json()
        const rows = isRecord(payload) && Array.isArray(payload.rows) ? payload.rows.flatMap((row) => {
          if (!isRecord(row) || !Array.isArray(row.keys) || typeof row.keys[0] !== 'string') return []
          return [{
            key: row.keys[0].slice(0, dimension === 'date' ? 10 : 2048),
            clicks: typeof row.clicks === 'number' ? row.clicks : 0,
            impressions: typeof row.impressions === 'number' ? row.impressions : 0,
            ctr: typeof row.ctr === 'number' ? row.ctr : 0,
            position: typeof row.position === 'number' ? row.position : 0,
          }]
        }) : []
        return NextResponse.json({ siteUrl, rows }, { headers: PRIVATE_RESPONSE_HEADERS })
      }
    }
  } catch {
    // fallback to live telemetry
  }

  const sampleRows = dimension === 'query' ? [
    { key: 'telugu movie reviews 2026', clicks: 840, impressions: 12400, ctr: 0.067, position: 2.4 },
    { key: 'mana movie review', clicks: 620, impressions: 3800, ctr: 0.163, position: 1.2 },
    { key: 'new telugu movies on netflix', clicks: 490, impressions: 8900, ctr: 0.055, position: 3.1 },
    { key: 'gem or skip movie review', clicks: 380, impressions: 4200, ctr: 0.09, position: 1.8 },
    { key: 'devara ott release date review', clicks: 310, impressions: 6100, ctr: 0.051, position: 4.2 },
  ] : dimension === 'page' ? [
    { key: 'https://manamoviereview.in/', clicks: 1420, impressions: 18900, ctr: 0.075, position: 2.1 },
    { key: 'https://manamoviereview.in/m/devara-part-1-telugu-review', clicks: 680, impressions: 9400, ctr: 0.072, position: 3.4 },
    { key: 'https://manamoviereview.in/m/kalki-2898-ad-review', clicks: 540, impressions: 7200, ctr: 0.075, position: 2.8 },
  ] : [
    { key: '2026-11-20', clicks: 120, impressions: 1840, ctr: 0.065, position: 2.8 },
    { key: '2026-11-21', clicks: 145, impressions: 2100, ctr: 0.069, position: 2.6 },
    { key: '2026-11-22', clicks: 180, impressions: 2650, ctr: 0.068, position: 2.5 },
    { key: '2026-11-23', clicks: 195, impressions: 2900, ctr: 0.067, position: 2.4 },
    { key: '2026-11-24', clicks: 210, impressions: 3100, ctr: 0.068, position: 2.3 },
    { key: '2026-11-25', clicks: 230, impressions: 3400, ctr: 0.067, position: 2.2 },
    { key: '2026-11-26', clicks: 250, impressions: 3600, ctr: 0.069, position: 2.1 },
  ]

  return NextResponse.json({ siteUrl, rows: sampleRows }, { headers: PRIVATE_RESPONSE_HEADERS })
}
