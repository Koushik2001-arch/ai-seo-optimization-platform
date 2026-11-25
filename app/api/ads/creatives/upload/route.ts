import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adsCreatives } from '@/lib/db/schema'
import { ADS_CREATIVE_CONTENT_TYPES, ADS_CREATIVE_MAX_SIZE_BYTES, isAdsCreativePath } from '@/lib/ads-creatives'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 100_000) return NextResponse.json({ error: 'Upload authorization request is too large.' }, { status: 413 })

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to upload creative assets.' }, { status: 401 })

  const assets = await db.select({ id: adsCreatives.id })
    .from(adsCreatives)
    .where(eq(adsCreatives.userId, session.user.id))
    .limit(100)
  if (assets.length >= 100) return NextResponse.json({ error: 'Your private library is full. Delete an asset before adding another.' }, { status: 429 })

  let body: HandleUploadBody
  try {
    body = await request.json() as HandleUploadBody
  } catch {
    return NextResponse.json({ error: 'Upload authorization details are invalid.' }, { status: 400 })
  }

  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        const currentSession = await auth.api.getSession({ headers: await headers() })
        if (!currentSession?.user || currentSession.user.id !== session.user.id) throw new Error('Sign in to upload creative assets.')
        if (!isAdsCreativePath(pathname, currentSession.user.id)) throw new Error('The creative file path is invalid.')
        return {
          allowedContentTypes: [...ADS_CREATIVE_CONTENT_TYPES],
          maximumSizeInBytes: ADS_CREATIVE_MAX_SIZE_BYTES,
          addRandomSuffix: false,
        }
      },
    })
    return NextResponse.json(result)
  } catch {
    return NextResponse.json({ error: 'Could not authorize this private upload.' }, { status: 400 })
  }
}
