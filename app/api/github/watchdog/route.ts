import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { runDeployWatchdog } from '@/lib/seo/watchdog'
import { requirePlanAccess } from '@/lib/user-plans'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to run the deploy watchdog.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  let body: { url?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const url = typeof body.url === 'string' ? body.url.trim() : ''
  if (!url) {
    return NextResponse.json({ error: 'Enter a deployed HTTPS URL to check.' }, { status: 400 })
  }

  try {
    const result = await runDeployWatchdog(url)
    return NextResponse.json({ watchdog: result })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Deploy watchdog check failed.' },
      { status: 400 }
    )
  }
}
