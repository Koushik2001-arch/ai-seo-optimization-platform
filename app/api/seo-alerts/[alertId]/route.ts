import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoScanAlerts } from '@/lib/db/schema'

type RouteContext = { params: Promise<{ alertId: string }> }

export async function PATCH(_request: Request, { params }: RouteContext) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to manage alerts.' }, { status: 401 })
  const { alertId } = await params
  if (!alertId || alertId.length > 100) return NextResponse.json({ error: 'A valid alert is required.' }, { status: 400 })

  const [alert] = await db.update(seoScanAlerts).set({ isRead: true })
    .where(and(eq(seoScanAlerts.id, alertId), eq(seoScanAlerts.userId, session.user.id)))
    .returning({ id: seoScanAlerts.id })
  if (!alert) return NextResponse.json({ error: 'That alert could not be found in your workspace.' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
