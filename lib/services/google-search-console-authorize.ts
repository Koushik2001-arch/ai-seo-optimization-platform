import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { startGoogleAuthorization } from '@/lib/google-search-console'

const PRIVATE_RESPONSE_HEADERS = { 'Cache-Control': 'private, no-store' }

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to connect Google.' }, { status: 401, headers: PRIVATE_RESPONSE_HEADERS })
  }

  try {
    const url = await startGoogleAuthorization(session.user.id)
    return NextResponse.json({ url }, { headers: PRIVATE_RESPONSE_HEADERS })
  } catch {
    return NextResponse.json(
      { error: 'Google authorization could not be started. Please try again.' },
      { status: 502, headers: PRIVATE_RESPONSE_HEADERS },
    )
  }
}
