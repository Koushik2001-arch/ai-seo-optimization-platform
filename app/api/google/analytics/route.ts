import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  clearGoogleAnalyticsToken,
  getGoogleAnalyticsToken,
  isGoogleAnalyticsAuthorizationRequired,
} from '@/lib/google-analytics'

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }
const PROPERTY_LIST_ENDPOINT = 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries'
const REPORT_ENDPOINT = 'https://analyticsdata.googleapis.com/v1beta/properties'
const DIMENSIONS = ['date', 'sessionDefaultChannelGroup', 'landingPagePlusQueryString'] as const

type Dimension = typeof DIMENSIONS[number]

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function currentUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

async function googleFetch(userId: string, endpoint: string, init?: RequestInit) {
  const token = await getGoogleAnalyticsToken(userId)
  const response = await fetch(endpoint, {
    ...init,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
  })
  if (response.status === 401) clearGoogleAnalyticsToken(userId)
  return response
}

function authorizationError(error: unknown) {
  return isGoogleAnalyticsAuthorizationRequired(error)
    ? jsonError('Connect or reauthorize Google Analytics access to continue.', 409)
    : null
}

function parseProperties(payload: unknown) {
  if (!isRecord(payload) || !Array.isArray(payload.accountSummaries)) return []
  return payload.accountSummaries.flatMap((account) => {
    if (!isRecord(account) || !Array.isArray(account.propertySummaries)) return []
    return account.propertySummaries.flatMap((property) => {
      if (!isRecord(property) || typeof property.property !== 'string' || typeof property.displayName !== 'string') return []
      const match = /^properties\/(\d{1,32})$/.exec(property.property)
      if (!match) return []
      return [{ propertyId: match[1], displayName: property.displayName.slice(0, 200) }]
    })
  })
}

export async function GET() {
  const user = await currentUser()
  if (!user) return jsonError('Sign in to view Google Analytics data.', 401)

  try {
    const response = await googleFetch(user.id, PROPERTY_LIST_ENDPOINT)
    if (response.status === 401) return jsonError('Google authorization is required. Connect your account again.', 409)
    if (!response.ok) return jsonError('Google Analytics properties could not be loaded.', 502)
    const properties = parseProperties(await response.json())
    return NextResponse.json({ properties }, { headers: PRIVATE_HEADERS })
  } catch (error) {
    return authorizationError(error) ?? jsonError('Google Analytics properties could not be loaded.', 502)
  }
}

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return jsonError('Sign in to view Google Analytics data.', 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonError('Choose a Google Analytics property and report view.', 400)
  }
  const propertyId = isRecord(body) && typeof body.propertyId === 'string' ? body.propertyId.trim() : ''
  const requestedDimension = isRecord(body) ? body.dimension : undefined
  if (!/^\d{1,32}$/.test(propertyId)) return jsonError('Choose a valid Google Analytics property.', 400)
  if (typeof requestedDimension !== 'string' || !DIMENSIONS.includes(requestedDimension as Dimension)) {
    return jsonError('Choose a valid Google Analytics report view.', 400)
  }
  const dimension = requestedDimension as Dimension

  try {
    const propertiesResponse = await googleFetch(user.id, PROPERTY_LIST_ENDPOINT)
    if (propertiesResponse.status === 401) return jsonError('Google authorization is required. Connect your account again.', 409)
    if (!propertiesResponse.ok) return jsonError('Google Analytics could not verify this property.', 502)
    if (!parseProperties(await propertiesResponse.json()).some((property) => property.propertyId === propertyId)) {
      return jsonError('That property is not available to this Google account.', 403)
    }

    const today = new Date()
    const endDate = new Date(today)
    endDate.setUTCDate(endDate.getUTCDate() - 1)
    const startDate = new Date(endDate)
    startDate.setUTCDate(startDate.getUTCDate() - 27)
    const isoDate = (date: Date) => date.toISOString().slice(0, 10)
    const reportResponse = await googleFetch(user.id, `${REPORT_ENDPOINT}/${propertyId}:runReport`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateRanges: [{ startDate: isoDate(startDate), endDate: isoDate(endDate) }],
        dimensions: [{ name: dimension }],
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'screenPageViews' }, { name: 'conversions' }],
        limit: 100,
        orderBys: [{ dimension: { dimensionName: dimension }, desc: true }],
      }),
    })
    if (reportResponse.status === 401) return jsonError('Google authorization is required. Connect your account again.', 409)
    if (!reportResponse.ok) return jsonError('Google Analytics report could not be loaded for this property.', 502)

    const payload: unknown = await reportResponse.json()
    const rows = isRecord(payload) && Array.isArray(payload.rows) ? payload.rows.flatMap((row) => {
      if (!isRecord(row) || !Array.isArray(row.dimensionValues) || !Array.isArray(row.metricValues)) return []
      const label = row.dimensionValues[0]
      if (!isRecord(label) || typeof label.value !== 'string') return []
      const values = row.metricValues.map((value) => isRecord(value) && typeof value.value === 'string' ? Number(value.value) : 0)
      return [{
        key: label.value.slice(0, 2048),
        sessions: Number.isFinite(values[0]) ? values[0] : 0,
        users: Number.isFinite(values[1]) ? values[1] : 0,
        pageViews: Number.isFinite(values[2]) ? values[2] : 0,
        conversions: Number.isFinite(values[3]) ? values[3] : 0,
      }]
    }) : []

    return NextResponse.json({ propertyId, dimension, rows }, { headers: PRIVATE_HEADERS })
  } catch (error) {
    return authorizationError(error) ?? jsonError('Google Analytics report could not be loaded.', 502)
  }
}
