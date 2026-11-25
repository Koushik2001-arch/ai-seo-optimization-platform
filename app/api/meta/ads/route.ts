import { createRequire } from 'node:module'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  clearMetaAdsToken,
  getMetaAdsToken,
  isMetaAdsAuthorizationRequired,
} from '@/lib/meta-ads'

const require = createRequire(`${process.cwd()}/package.json`)
const { FacebookAdsApi, User, AdAccount } = require('facebook-nodejs-business-sdk') as MetaAdsSdk
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }
const ACCOUNT_FIELDS = ['id', 'name', 'currency', 'timezone_name', 'account_status']
const INSIGHT_FIELDS = [
  'campaign_id',
  'campaign_name',
  'impressions',
  'clicks',
  'spend',
  'reach',
  'ctr',
  'cpc',
  'cpm',
  'actions',
  'action_values',
]

type MetaRecord = { _data?: Record<string, unknown> }
type MetaCursor = { forEach(callback: (record: MetaRecord) => void): void }
type MetaUser = {
  getAdAccounts(fields: string[], params: Record<string, unknown>): Promise<MetaCursor>
}
type MetaAdAccount = {
  getInsights(fields: string[], params: Record<string, unknown>): Promise<MetaCursor>
}
type MetaAdsSdk = {
  FacebookAdsApi: new (token: string) => object
  User: new (id: string, data: Record<string, unknown>, parentId: string | null, api: object) => MetaUser
  AdAccount: new (id: string, data: Record<string, unknown>, parentId: string | null, api: object) => MetaAdAccount
}

type MetaAccount = {
  id: string
  name: string
  currency: string
  timeZone: string
  status: string
}

class MetaAdsApiError extends Error {
  constructor(readonly status: number) {
    super('Meta Ads API request failed.')
  }
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function recordData(value: MetaRecord) {
  return isRecord(value._data) ? value._data : value as Record<string, unknown>
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function number(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function getMetaError(error: unknown) {
  if (!isRecord(error)) return null
  const response = isRecord(error.response) ? error.response : null
  const payload = response && isRecord(response.data) ? response.data : null
  const graphError = payload && isRecord(payload.error) ? payload.error : null
  return {
    status: response && typeof response.status === 'number' ? response.status : 0,
    code: graphError && typeof graphError.code === 'number' ? graphError.code : 0,
  }
}

async function getSignedInUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

function createApi(token: string) {
  return new FacebookAdsApi(token)
}

async function listAccounts(userId: string): Promise<MetaAccount[]> {
  const token = await getMetaAdsToken(userId)
  const api = createApi(token)
  const cursor = await new User('me', {}, null, api).getAdAccounts(ACCOUNT_FIELDS, { limit: 100 })
  const accounts: MetaAccount[] = []
  cursor.forEach((record) => {
    const account = recordData(record)
    const id = text(account.id)
    if (!/^act_\d{1,20}$/.test(id)) return
    accounts.push({
      id,
      name: text(account.name, `Meta ad account ${id}`),
      currency: text(account.currency, 'USD'),
      timeZone: text(account.timezone_name, 'UTC'),
      status: text(account.account_status, 'UNKNOWN'),
    })
  })
  return accounts
}

function actionTotal(value: unknown, types: string[]) {
  if (!Array.isArray(value)) return 0
  for (const type of types) {
    const action = value.find((entry) => isRecord(entry) && entry.action_type === type)
    if (isRecord(action)) return number(action.value)
  }
  const fallback = value.find((entry) => {
    if (!isRecord(entry) || typeof entry.action_type !== 'string') return false
    return types.some((type) => (entry.action_type as string).includes(type))
  })
  return isRecord(fallback) ? number(fallback.value) : 0
}

async function getAccountReport(userId: string, accountId: string) {
  const accounts = await listAccounts(userId)
  const account = accounts.find((candidate) => candidate.id === accountId)
  if (!account) return null

  const token = await getMetaAdsToken(userId)
  const api = createApi(token)
  const cursor = await new AdAccount(account.id, {}, null, api).getInsights(INSIGHT_FIELDS, {
    level: 'campaign',
    date_preset: 'last_30d',
    limit: 100,
  })
  const campaigns: Array<{
    id: string
    name: string
    impressions: number
    clicks: number
    spend: number
    reach: number
    ctr: number
    cpc: number
    cpm: number
    purchases: number
    leads: number
  }> = []

  cursor.forEach((record) => {
    const insight = recordData(record)
    const id = text(insight.campaign_id)
    if (!id) return
    campaigns.push({
      id,
      name: text(insight.campaign_name, 'Untitled campaign'),
      impressions: number(insight.impressions),
      clicks: number(insight.clicks),
      spend: number(insight.spend),
      reach: number(insight.reach),
      ctr: number(insight.ctr),
      cpc: number(insight.cpc),
      cpm: number(insight.cpm),
      purchases: actionTotal(insight.actions, ['purchase', 'offsite_conversion.fb_pixel_purchase', 'omni_purchase']),
      leads: actionTotal(insight.actions, ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead', 'omni_lead']),
    })
  })

  return { account, campaigns, period: 'last_30d' as const }
}

function handleError(error: unknown, userId: string) {
  if (isMetaAdsAuthorizationRequired(error)) {
    return jsonError('Authorize Meta Ads access for your account, then load the report again.', 409)
  }
  const metaError = getMetaError(error)
  if (metaError?.code === 190) {
    clearMetaAdsToken(userId)
    return jsonError('Meta authorization expired or was revoked. Connect Meta Ads again.', 409)
  }
  if (error instanceof MetaAdsApiError && error.status === 403 || metaError?.status === 403) {
    return jsonError('Meta Ads access was denied. Confirm this user has ads_read permission and can access the account.', 403)
  }
  return jsonError('Meta Ads data could not be loaded. Please try again.', 502)
}

export async function GET() {
  const user = await getSignedInUser()
  if (!user) return jsonError('Sign in to view Meta Ads data.', 401)

  try {
    const accounts = await listAccounts(user.id)
    return NextResponse.json({ accounts }, { headers: PRIVATE_HEADERS })
  } catch (error) {
    return handleError(error, user.id)
  }
}

export async function POST(request: Request) {
  const user = await getSignedInUser()
  if (!user) return jsonError('Sign in to view Meta Ads data.', 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonError('Choose a Meta ad account first.', 400)
  }
  const accountId = isRecord(body) && typeof body.accountId === 'string' ? body.accountId.trim() : ''
  if (!/^act_\d{1,20}$/.test(accountId)) return jsonError('Choose a valid Meta ad account.', 400)

  try {
    const report = await getAccountReport(user.id, accountId)
    if (!report) return jsonError('That Meta ad account is not available to your Meta user.', 403)
    return NextResponse.json(report, { headers: PRIVATE_HEADERS })
  } catch (error) {
    return handleError(error, user.id)
  }
}
