import 'server-only'

import { headers } from 'next/headers'
import {
  deleteTokenCacheEntry,
  getToken,
  NoValidTokenError,
  startAuthorization,
  UserAuthorizationRequiredError,
  type ConnectTokenParams,
} from '@vercel/connect'

export const META_ADS_CONNECTOR_UID = 'developers.facebook.com/rank-riot-meta-ads'
export const META_ADS_SCOPES = ['ads_read', 'ads_management'] as const

function metaAdsTokenParams(userId: string): ConnectTokenParams {
  return {
    subject: { type: 'user', id: userId },
    scopes: [...META_ADS_SCOPES],
  }
}

export function isMetaAdsAuthorizationRequired(error: unknown) {
  return error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError
}

export function getMetaAdsToken(userId: string) {
  return getToken(META_ADS_CONNECTOR_UID, metaAdsTokenParams(userId))
}

export function clearMetaAdsToken(userId: string) {
  deleteTokenCacheEntry(META_ADS_CONNECTOR_UID, metaAdsTokenParams(userId))
}

export async function startMetaAdsAuthorization(userId: string) {
  const callbackUrl = new URL('/dashboard?metaAdsConnected=1', await getCallbackOrigin()).toString()
  const { url } = await startAuthorization(
    META_ADS_CONNECTOR_UID,
    metaAdsTokenParams(userId),
    { callbackUrl },
  )
  return url
}

async function getCallbackOrigin() {
  if (process.env.NODE_ENV !== 'production' && process.env.V0_RUNTIME_URL) {
    return new URL(process.env.V0_RUNTIME_URL).origin
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`

  const requestHeaders = await headers()
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  if (!host) throw new Error('Unable to determine the Meta Ads authorization callback origin.')
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'https'
  return new URL(`${protocol}://${host.split(',')[0].trim()}`).origin
}
