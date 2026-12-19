import { and, eq, gte } from 'drizzle-orm'
import { generateImage } from 'ai'
import { del, put } from '@vercel/blob'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adsCreatives } from '@/lib/db/schema'
import { ADS_CREATIVE_MAX_SIZE_BYTES, createAdsCreativePath, isAdsCreativeContentType, toAdsCreativeView } from '@/lib/ads-creatives'
import { requirePlanAccess } from '@/lib/user-plans'

export const runtime = 'nodejs'
export const maxDuration = 60

const placements = {
  feed: { label: 'square feed', size: '1024x1024' },
  story: { label: 'vertical story', size: '1024x1536' },
  youtube: { label: 'landscape video thumbnail', size: '1536x1024' },
} as const

type Placement = keyof typeof placements

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to generate creative assets.' }, { status: 401 })
  const planError = await requirePlanAccess(session.user.id, 'pro_max')
  if (planError) return planError

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Add a short creative brief and choose a placement.' }, { status: 400 })
  }

  const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {}
  const userApiKey = typeof record.apiKey === 'string' && record.apiKey.trim()
    ? record.apiKey.trim()
    : request.headers.get('x-ai-api-key')?.trim() || ''
  if (!userApiKey) {
    return NextResponse.json(
      { error: 'Image generation is disabled by default to avoid paid API charges. Provide your own API key to generate images.' },
      { status: 403 }
    )
  }
  const brief = typeof record.brief === 'string' ? record.brief.trim() : ''
  const placement = record.placement
  if (brief.length < 5 || brief.length > 500 || typeof placement !== 'string' || !(placement in placements)) {
    return NextResponse.json({ error: 'Use a creative brief between 5 and 500 characters and select a placement.' }, { status: 400 })
  }

  const recentGenerations = await db.select({ id: adsCreatives.id })
    .from(adsCreatives)
    .where(and(
      eq(adsCreatives.userId, session.user.id),
      eq(adsCreatives.source, 'generated'),
      gte(adsCreatives.createdAt, new Date(Date.now() - 60_000)),
    ))
    .limit(3)
  if (recentGenerations.length >= 3) return NextResponse.json({ error: 'For safety, you can generate up to three images per minute.' }, { status: 429 })

  const existingAssets = await db.select({ id: adsCreatives.id })
    .from(adsCreatives)
    .where(eq(adsCreatives.userId, session.user.id))
    .limit(100)
  if (existingAssets.length >= 100) return NextResponse.json({ error: 'Your private library is full. Delete an asset before generating another.' }, { status: 429 })

  const selectedPlacement = placements[placement as Placement]
  const generationPrompt = [
    'Create one original, polished advertising image draft for a real business campaign.',
    `Creative brief: ${brief}`,
    `Composition: ${selectedPlacement.label}. Keep the focal subject inside the central safe area and leave intentional negative space for later copy placement.`,
    'Use a clear visual hierarchy, natural lighting, believable materials, and a restrained campaign-ready color palette.',
    'Do not render any text, letters, numbers, logos, watermarks, brand marks, interface elements, or fake product claims.',
    'Return only the visual artwork, not a mockup, device frame, collage, or platform screenshot.',
  ].join('\n')

  let pathname: string | null = null
  try {
    const { image } = await generateImage({
      model: 'openai/gpt-image-2.6-sunburst',
      prompt: generationPrompt,
      size: selectedPlacement.size,
      abortSignal: AbortSignal.timeout(55_000),
    })
    if (!image.uint8Array.byteLength || image.uint8Array.byteLength > ADS_CREATIVE_MAX_SIZE_BYTES) {
      return NextResponse.json({ error: 'The generated image was empty or exceeded the storage limit.' }, { status: 502 })
    }

    const contentType = image.mediaType
    if (!isAdsCreativeContentType(contentType) || !contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'The image service returned an unsupported file type.' }, { status: 502 })
    }
    const extension = contentType === 'image/jpeg' ? 'jpg' : contentType.slice('image/'.length)
    const filename = `${placement}-${new Date().toISOString().slice(0, 10)}.${extension}`
    pathname = createAdsCreativePath(session.user.id, filename)
    await put(pathname, Buffer.from(image.uint8Array), {
      access: 'private',
      contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
    })

    const now = new Date()
    const [creative] = await db.insert(adsCreatives).values({
      id: crypto.randomUUID(),
      userId: session.user.id,
      pathname,
      filename,
      contentType,
      sizeBytes: image.uint8Array.byteLength,
      source: 'generated',
      prompt: brief,
      createdAt: now,
    }).returning()

    revalidatePath('/dashboard')
    return NextResponse.json({ creative: toAdsCreativeView(creative) }, { status: 201 })
  } catch {
    if (pathname) await del(pathname).catch(() => undefined)
    return NextResponse.json({ error: 'Image generation is temporarily unavailable. Please try again.' }, { status: 502 })
  }
}
