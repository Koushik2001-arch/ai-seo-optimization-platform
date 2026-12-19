import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { inspectDomainAndSsl } from '@/lib/seo/domain-ssl'
import { requirePlanAccess } from '@/lib/user-plans'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to check domain and SSL expiry.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  let body: { websiteUrl?: unknown; domainAlarmDays?: unknown; sslAlarmDays?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : ''
  if (!websiteUrl) {
    return NextResponse.json({ error: 'Enter a domain or website URL.' }, { status: 400 })
  }

  const domainAlarmDays = typeof body.domainAlarmDays === 'number' && Number.isFinite(body.domainAlarmDays)
    ? body.domainAlarmDays
    : 30
  const sslAlarmDays = typeof body.sslAlarmDays === 'number' && Number.isFinite(body.sslAlarmDays)
    ? body.sslAlarmDays
    : 14

  try {
    const report = await inspectDomainAndSsl(websiteUrl, domainAlarmDays, sslAlarmDays)
    return NextResponse.json({ report })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not inspect domain and SSL certificate.' },
      { status: 400 }
    )
  }
}
