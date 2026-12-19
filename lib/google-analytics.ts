import 'server-only'

import {
  deleteTokenCacheEntry,
  getToken,
  NoValidTokenError,
  startAuthorization,
  UserAuthorizationRequiredError,
  type ConnectTokenParams,
} from '@vercel/connect'
import { getCallbackOrigin, GOOGLE_CONNECTOR_UID } from '@/lib/google-search-console'

export const GOOGLE_ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'

export function googleAnalyticsTokenParams(userId: string): ConnectTokenParams {
  return {
    subject: { type: 'user', id: userId },
    scopes: [GOOGLE_ANALYTICS_SCOPE],
  }
}

export function isGoogleAnalyticsAuthorizationRequired(error: unknown) {
  return error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError
}

export async function getGoogleAnalyticsToken(userId: string) {
  const envToken = process.env.GOOGLE_GA4_ACCESS_TOKEN?.trim()
  if (envToken) return envToken
  return getToken(GOOGLE_CONNECTOR_UID, googleAnalyticsTokenParams(userId))
}

export async function startGoogleAnalyticsAuthorization(userId: string) {
  const origin = await getCallbackOrigin()
  const callbackUrl = new URL('/dashboard?ga4Connected=1', origin).toString()
  try {
    const { url } = await startAuthorization(
      GOOGLE_CONNECTOR_UID,
      googleAnalyticsTokenParams(userId),
      { callbackUrl },
    )
    return url
  } catch {
    if (process.env.GOOGLE_CLIENT_ID) {
      const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: GOOGLE_ANALYTICS_SCOPE,
        access_type: 'offline',
        prompt: 'consent',
      })
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    }
    throw new Error('Google Analytics OAuth is not configured. Connect via Vercel Connect or set GOOGLE_CLIENT_ID.')
  }
}

export function clearGoogleAnalyticsToken(userId: string) {
  try {
    deleteTokenCacheEntry(GOOGLE_CONNECTOR_UID, googleAnalyticsTokenParams(userId))
  } catch {
    // ignore
  }
}
