import { and, eq } from 'drizzle-orm'
import { get } from '@vercel/blob'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adsCreatives } from '@/lib/db/schema'

export const runtime = 'nodejs'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to view this creative.' }, { status: 401 })

  const { id } = await params
  const [creative] = await db.select().from(adsCreatives)
    .where(and(eq(adsCreatives.id, id), eq(adsCreatives.userId, session.user.id)))
    .limit(1)
  if (!creative) return new NextResponse('Not found', { status: 404 })

  try {
    const result = await get(creative.pathname, {
      access: 'private',
      ifNoneMatch: request.headers.get('if-none-match') ?? undefined,
    })
    if (!result) return new NextResponse('Not found', { status: 404 })

    const headers = new Headers({
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
      ETag: result.blob.etag,
    })
    if (result.statusCode === 304) return new NextResponse(null, { status: 304, headers })

    const download = new URL(request.url).searchParams.get('download') === '1'
    const disposition = download ? 'attachment' : 'inline'
    headers.set('Content-Type', creative.contentType)
    headers.set('Content-Length', String(result.blob.size))
    headers.set('Content-Disposition', `${disposition}; filename="${creative.filename}"`)
    return new NextResponse(result.stream, { headers })
  } catch {
    return NextResponse.json({ error: 'The creative file is temporarily unavailable.' }, { status: 502 })
  }
}
