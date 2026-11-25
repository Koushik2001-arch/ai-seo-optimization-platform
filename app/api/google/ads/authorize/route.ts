import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { startGoogleAdsAuthorization } from '@/lib/google-ads'

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to connect Google Ads.' }, { status: 401, headers: PRIVATE_HEADERS })
  }

  try {
    const url = await startGoogleAdsAuthorization(session.user.id)
    return NextResponse.json({ url }, { headers: PRIVATE_HEADERS })
  } catch {
    return NextResponse.json(
      { error: 'Google Ads authorization could not be started. Please try again.' },
      { status: 502, headers: PRIVATE_HEADERS },
    )
  }
}
