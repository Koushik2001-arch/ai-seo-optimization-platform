import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { startMetaAdsAuthorization } from '@/lib/meta-ads'

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to connect Meta Ads.' }, { status: 401, headers: PRIVATE_HEADERS })
  }

  try {
    const url = await startMetaAdsAuthorization(session.user.id)
    return NextResponse.json({ url }, { headers: PRIVATE_HEADERS })
  } catch {
    return NextResponse.json(
      { error: 'Meta Ads authorization could not be started. Please try again.' },
      { status: 502, headers: PRIVATE_HEADERS },
    )
  }
}
