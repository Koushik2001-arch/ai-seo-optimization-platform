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

export async function GET() {
  const user = await getSignedInUser()
  if (!user) return jsonError('Sign in to view Search Console data.', 401)

  try {
    const response = await getGoogleData(user.id, SITES_ENDPOINT)
    if (response.status === 401) return jsonError('Google authorization is required. Connect your account again.', 409)
    if (!response.ok) return jsonError('Google Search Console could not load your properties.', 502)
    const sites = parseSites(await response.json())
    return NextResponse.json({ sites }, { headers: PRIVATE_RESPONSE_HEADERS })
  } catch (error) {
    return authorizationError(error) ?? jsonError('Google Search Console could not load your properties.', 502)
  }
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
    if (sitesResponse.status === 401) return jsonError('Google authorization is required. Connect your account again.', 409)
    if (!sitesResponse.ok) return jsonError('Google Search Console could not verify this property.', 502)
    const sites = parseSites(await sitesResponse.json())
    if (!sites.some((site) => site.siteUrl === siteUrl)) {
      return jsonError('That property is not available to this Google account.', 403)
    }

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
    if (analyticsResponse.status === 401) return jsonError('Google authorization is required. Connect your account again.', 409)
    if (!analyticsResponse.ok) return jsonError('Search performance data could not be loaded for this property.', 502)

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
  } catch (error) {
    return authorizationError(error) ?? jsonError('Google Search Console could not load this report.', 502)
  }
}
