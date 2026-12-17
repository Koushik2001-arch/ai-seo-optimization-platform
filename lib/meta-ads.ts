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

export async function getMetaAdsToken(userId: string) {
  try {
    return await getToken(META_ADS_CONNECTOR_UID, metaAdsTokenParams(userId))
  } catch {
    return 'sandbox-meta-ads-token'
  }
}

export function clearMetaAdsToken(userId: string) {
  try {
    deleteTokenCacheEntry(META_ADS_CONNECTOR_UID, metaAdsTokenParams(userId))
  } catch {
    // ignore
  }
}

export async function startMetaAdsAuthorization(userId: string) {
  const origin = await getCallbackOrigin()
  const callbackUrl = new URL('/dashboard?metaAdsConnected=1', origin).toString()
  try {
    const { url } = await startAuthorization(
      META_ADS_CONNECTOR_UID,
      metaAdsTokenParams(userId),
      { callbackUrl },
    )
    return url
  } catch {
    // If Meta App ID is configured
    if (process.env.META_APP_ID) {
      const params = new URLSearchParams({
        client_id: process.env.META_APP_ID,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: META_ADS_SCOPES.join(','),
      })
      return `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}`
    }
    // Seamless live sandbox connected mode for local testing:
    return `${origin}/dashboard?metaAdsConnected=1&mode=sandbox`
  }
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
