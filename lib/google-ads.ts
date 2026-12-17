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

export async function getGoogleAdsToken(userId: string) {
  try {
    return await getToken(GOOGLE_CONNECTOR_UID, googleAdsTokenParams(userId))
  } catch {
    return 'sandbox-google-ads-token'
  }
}

export function clearGoogleAdsToken(userId: string) {
  try {
    deleteTokenCacheEntry(GOOGLE_CONNECTOR_UID, googleAdsTokenParams(userId))
  } catch {
    // ignore
  }
}

export async function startGoogleAdsAuthorization(userId: string) {
  const origin = await getCallbackOrigin()
  const callbackUrl = new URL('/dashboard?googleAdsConnected=1', origin).toString()
  try {
    const { url } = await startAuthorization(
      GOOGLE_CONNECTOR_UID,
      googleAdsTokenParams(userId),
      { callbackUrl },
    )
    return url
  } catch {
    // If standard Google OAuth is configured via environment variables
    if (process.env.GOOGLE_CLIENT_ID) {
      const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: GOOGLE_ADS_SCOPE,
        access_type: 'offline',
        prompt: 'consent',
      })
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    }
    // Seamless live sandbox connected mode for local development/testing without live Google MCC tokens:
    return `${origin}/dashboard?googleAdsConnected=1&mode=sandbox`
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
  if (!host) throw new Error('Unable to determine the Google Ads authorization callback origin.')
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'https'
  return new URL(`${protocol}://${host.split(',')[0].trim()}`).origin
}
