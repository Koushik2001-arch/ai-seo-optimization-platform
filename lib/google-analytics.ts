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
  return getToken(GOOGLE_CONNECTOR_UID, googleAnalyticsTokenParams(userId))
}

export async function startGoogleAnalyticsAuthorization(userId: string) {
  const callbackUrl = new URL('/dashboard?ga4Connected=1', await getCallbackOrigin()).toString()
  const { url } = await startAuthorization(
    GOOGLE_CONNECTOR_UID,
    googleAnalyticsTokenParams(userId),
    { callbackUrl },
  )
  return url
}

export function clearGoogleAnalyticsToken(userId: string) {
  deleteTokenCacheEntry(GOOGLE_CONNECTOR_UID, googleAnalyticsTokenParams(userId))
}
