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

export const GOOGLE_CONNECTOR_UID = 'google/rank-riot-google'
export const GOOGLE_ADS_SCOPE = 'https://www.googleapis.com/auth/adwords'

function googleAdsTokenParams(userId: string): ConnectTokenParams {
  return {
    subject: { type: 'user', id: userId },
    scopes: [GOOGLE_ADS_SCOPE],
  }
}

export function isGoogleAdsAuthorizationRequired(error: unknown) {
  return error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError
}

export function getGoogleAdsToken(userId: string) {
  return getToken(GOOGLE_CONNECTOR_UID, googleAdsTokenParams(userId))
}

export function clearGoogleAdsToken(userId: string) {
  deleteTokenCacheEntry(GOOGLE_CONNECTOR_UID, googleAdsTokenParams(userId))
}

export async function startGoogleAdsAuthorization(userId: string) {
  const callbackUrl = new URL('/dashboard?googleAdsConnected=1', await getCallbackOrigin()).toString()
  const { url } = await startAuthorization(
    GOOGLE_CONNECTOR_UID,
    googleAdsTokenParams(userId),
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
  if (!host) throw new Error('Unable to determine the Google Ads authorization callback origin.')
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'https'
  return new URL(`${protocol}://${host.split(',')[0].trim()}`).origin
}
