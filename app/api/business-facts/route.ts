import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getConfirmedBusinessFacts, saveConfirmedBusinessFacts } from '@/lib/business-facts'

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to view confirmed business facts.' }, { status: 401 })
  }
  const facts = await getConfirmedBusinessFacts(session.user.id)
  return NextResponse.json({ facts })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to save confirmed business facts.' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const facts = await saveConfirmedBusinessFacts(session.user.id, body)
  return NextResponse.json({ facts })
}
