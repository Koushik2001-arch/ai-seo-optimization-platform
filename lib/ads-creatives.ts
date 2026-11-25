import type { AdsCreative, AdsCreativeView } from '@/lib/db/schema'

export const ADS_CREATIVE_MAX_SIZE_BYTES = 50 * 1024 * 1024
export const ADS_CREATIVE_CONTENT_TYPES = [
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'video/webm',
] as const

export type AdsCreativeContentType = (typeof ADS_CREATIVE_CONTENT_TYPES)[number]

export function isAdsCreativeContentType(value: unknown): value is AdsCreativeContentType {
  return typeof value === 'string' && ADS_CREATIVE_CONTENT_TYPES.includes(value as AdsCreativeContentType)
}

export function sanitizeCreativeFilename(value: string) {
  const lastPathSegment = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[\\/]/).pop() ?? ''
  const safeName = lastPathSegment
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+/, '')
    .slice(0, 120)
  return safeName || 'creative'
}

export function createAdsCreativePath(userId: string, filename: string) {
  return `ads-creatives/${userId}/${crypto.randomUUID()}/${sanitizeCreativeFilename(filename)}`
}

export function isAdsCreativePath(pathname: string, userId: string) {
  const segments = pathname.split('/')
  if (segments.length !== 4 || segments[0] !== 'ads-creatives' || segments[1] !== userId) return false
  const [, , assetId, filename] = segments
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)
    && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(filename)
    && !filename.includes('..')
}

export function toAdsCreativeView(creative: AdsCreative): AdsCreativeView {
  return {
    id: creative.id,
    filename: creative.filename,
    contentType: creative.contentType,
    sizeBytes: creative.sizeBytes,
    source: creative.source,
    prompt: creative.prompt,
    createdAt: creative.createdAt.toISOString(),
  }
}
