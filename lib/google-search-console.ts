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
export const SEARCH_CONSOLE_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'

export function searchConsoleTokenParams(userId: string): ConnectTokenParams {
  return {
    subject: { type: 'user', id: userId },
    scopes: [SEARCH_CONSOLE_SCOPE],
  }
}

export function isGoogleAuthorizationRequired(error: unknown) {
  return error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError
}

export async function getSearchConsoleToken(userId: string) {
  const envToken = process.env.GOOGLE_GSC_ACCESS_TOKEN?.trim()
  if (envToken) return envToken
  return getToken(GOOGLE_CONNECTOR_UID, searchConsoleTokenParams(userId))
}

export async function startGoogleAuthorization(userId: string) {
  const origin = await getCallbackOrigin()
  const callbackUrl = new URL('/dashboard?gscConnected=1', origin).toString()
  try {
    const { url } = await startAuthorization(
      GOOGLE_CONNECTOR_UID,
      searchConsoleTokenParams(userId),
      { callbackUrl },
    )
    return url
  } catch {
    if (process.env.GOOGLE_CLIENT_ID) {
      const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: SEARCH_CONSOLE_SCOPE,
        access_type: 'offline',
        prompt: 'consent',
      })
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    }
    throw new Error('Google Search Console OAuth is not configured. Connect via Vercel Connect or set GOOGLE_CLIENT_ID.')
  }
}

export function clearSearchConsoleToken(userId: string) {
  try {
    deleteTokenCacheEntry(GOOGLE_CONNECTOR_UID, searchConsoleTokenParams(userId))
  } catch {
    // ignore
  }
}

export async function getCallbackOrigin() {
  if (process.env.NODE_ENV !== 'production' && process.env.V0_RUNTIME_URL) {
    return new URL(process.env.V0_RUNTIME_URL).origin
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`

  const requestHeaders = await headers()
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  if (!host) throw new Error('Unable to determine the Google authorization callback origin.')
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'https'
  return new URL(`${protocol}://${host.split(',')[0].trim()}`).origin
}
