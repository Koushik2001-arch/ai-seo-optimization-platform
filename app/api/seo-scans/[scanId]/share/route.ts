import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoReportShares, seoScans } from '@/lib/db/schema'

const SHARE_DURATION_MS = 30 * 24 * 60 * 60 * 1000
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }
type RouteContext = { params: Promise<{ scanId: string }> }

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: PRIVATE_HEADERS })
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user.id ?? null
}

async function ownsScan(scanId: string, userId: string) {
  const [scan] = await db.select({ id: seoScans.id }).from(seoScans)
    .where(and(eq(seoScans.id, scanId), eq(seoScans.userId, userId)))
    .limit(1)
  return Boolean(scan)
}

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

async function validOwnerScan(scanId: string, userId: string) {
  if (!scanId || scanId.length > 100) return false
  return ownsScan(scanId, userId)
}

export async function GET(_request: Request, { params }: RouteContext) {
  const userId = await getUserId()
  if (!userId) return json({ error: 'Sign in to manage report links.' }, 401)

  const { scanId } = await params
  if (!await validOwnerScan(scanId, userId)) return json({ error: 'That scan could not be found in your workspace.' }, 404)

  const [share] = await db.select({ expiresAt: seoReportShares.expiresAt, revokedAt: seoReportShares.revokedAt })
    .from(seoReportShares)
    .where(and(eq(seoReportShares.userId, userId), eq(seoReportShares.scanId, scanId)))
    .limit(1)
  const active = Boolean(share && !share.revokedAt && share.expiresAt.getTime() > Date.now())
  return json({ active, expiresAt: active ? share?.expiresAt.toISOString() : null })
}

export async function POST(request: Request, { params }: RouteContext) {
  const userId = await getUserId()
  if (!userId) return json({ error: 'Sign in to share this report.' }, 401)
  if (!sameOrigin(request)) return json({ error: 'Share links can only be managed from this site.' }, 403)

  const { scanId } = await params
  if (!await validOwnerScan(scanId, userId)) return json({ error: 'That scan could not be found in your workspace.' }, 404)

  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SHARE_DURATION_MS)

  await db.insert(seoReportShares).values({
    id: randomUUID(),
    userId,
    scanId,
    tokenHash,
    createdAt: now,
    expiresAt,
    revokedAt: null,
  }).onConflictDoUpdate({
    target: [seoReportShares.userId, seoReportShares.scanId],
    set: { tokenHash, createdAt: now, expiresAt, revokedAt: null },
  })

  return json({ path: `/share/${token}`, expiresAt: expiresAt.toISOString() })
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const userId = await getUserId()
  if (!userId) return json({ error: 'Sign in to revoke this report link.' }, 401)
  if (!sameOrigin(request)) return json({ error: 'Share links can only be managed from this site.' }, 403)

  const { scanId } = await params
  if (!await validOwnerScan(scanId, userId)) return json({ error: 'That scan could not be found in your workspace.' }, 404)

  await db.update(seoReportShares).set({ revokedAt: new Date() })
    .where(and(eq(seoReportShares.userId, userId), eq(seoReportShares.scanId, scanId)))
  return json({ revoked: true })
}
