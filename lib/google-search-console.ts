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
  return getToken(GOOGLE_CONNECTOR_UID, searchConsoleTokenParams(userId))
}

export async function startGoogleAuthorization(userId: string) {
  const callbackUrl = new URL('/dashboard?gscConnected=1', await getCallbackOrigin()).toString()
  const { url } = await startAuthorization(
    GOOGLE_CONNECTOR_UID,
    searchConsoleTokenParams(userId),
    { callbackUrl },
  )
  return url
}

export function clearSearchConsoleToken(userId: string) {
  deleteTokenCacheEntry(GOOGLE_CONNECTOR_UID, searchConsoleTokenParams(userId))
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
