import { and, desc, eq } from 'drizzle-orm'
import { del, head } from '@vercel/blob'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adsCreatives } from '@/lib/db/schema'
import { ADS_CREATIVE_MAX_SIZE_BYTES, isAdsCreativeContentType, isAdsCreativePath, sanitizeCreativeFilename, toAdsCreativeView } from '@/lib/ads-creatives'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to save creative assets.' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Creative details are invalid.' }, { status: 400 })
  }

  const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {}
  const { pathname, filename, contentType, sizeBytes } = record
  if (typeof pathname !== 'string' || !isAdsCreativePath(pathname, session.user.id)
    || typeof filename !== 'string' || filename.length > 255
    || !isAdsCreativeContentType(contentType)
    || !Number.isInteger(sizeBytes) || (sizeBytes as number) <= 0 || (sizeBytes as number) > ADS_CREATIVE_MAX_SIZE_BYTES) {
    return NextResponse.json({ error: 'Creative details did not pass validation.' }, { status: 400 })
  }

  const assets = await db.select({ id: adsCreatives.id })
    .from(adsCreatives)
    .where(eq(adsCreatives.userId, session.user.id))
    .limit(100)
  if (assets.length >= 100) return NextResponse.json({ error: 'Your private library is full. Delete an asset before adding another.' }, { status: 429 })

  try {
    const blob = await head(pathname)
    if (blob.pathname !== pathname || blob.size !== sizeBytes || blob.contentType !== contentType) {
      return NextResponse.json({ error: 'The uploaded file does not match its declared details.' }, { status: 400 })
    }
  } catch {
    return NextResponse.json({ error: 'The uploaded file could not be verified.' }, { status: 400 })
  }

  const now = new Date()
  const [creative] = await db.insert(adsCreatives).values({
    id: crypto.randomUUID(),
    userId: session.user.id,
    pathname,
    filename: sanitizeCreativeFilename(filename),
    contentType,
    sizeBytes: sizeBytes as number,
    source: 'upload',
    prompt: null,
    createdAt: now,
  }).returning()

  revalidatePath('/dashboard')
  return NextResponse.json({ creative: toAdsCreativeView(creative) }, { status: 201 })
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to view creative assets.' }, { status: 401 })
  const creatives = await db.select().from(adsCreatives)
    .where(eq(adsCreatives.userId, session.user.id))
    .orderBy(desc(adsCreatives.createdAt))
    .limit(100)
  return NextResponse.json({ creatives: creatives.map(toAdsCreativeView) })
}

export async function DELETE(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to remove creative assets.' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Choose a creative asset to remove.' }, { status: 400 })
  }

  const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {}
  if (typeof record.pathname === 'string' && isAdsCreativePath(record.pathname, session.user.id)) {
    try {
      await del(record.pathname)
      return NextResponse.json({ ok: true })
    } catch {
      return NextResponse.json({ error: 'The temporary upload could not be removed.' }, { status: 502 })
    }
  }

  if (typeof record.id !== 'string') return NextResponse.json({ error: 'Choose a creative asset to remove.' }, { status: 400 })
  const [creative] = await db.select().from(adsCreatives)
    .where(and(eq(adsCreatives.id, record.id), eq(adsCreatives.userId, session.user.id)))
    .limit(1)
  if (!creative) return NextResponse.json({ error: 'Creative asset not found.' }, { status: 404 })

  try {
    await del(creative.pathname)
    await db.delete(adsCreatives).where(and(eq(adsCreatives.id, creative.id), eq(adsCreatives.userId, session.user.id)))
  } catch {
    return NextResponse.json({ error: 'The creative asset could not be removed. Please try again.' }, { status: 502 })
  }

  revalidatePath('/dashboard')
  return NextResponse.json({ ok: true })
}
