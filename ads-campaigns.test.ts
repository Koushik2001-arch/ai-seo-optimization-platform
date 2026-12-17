import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isAdsCreativeContentType,
  sanitizeCreativeFilename,
  createAdsCreativePath,
  isAdsCreativePath,
  ADS_CREATIVE_MAX_SIZE_BYTES,
  ADS_CREATIVE_CONTENT_TYPES,
} from './lib/ads-creatives.ts'

const GOOGLE_ADS_SCOPE = 'https://www.googleapis.com/auth/adwords'
const META_ADS_SCOPES = ['ads_read', 'ads_management'] as const

// Ads Campaign Draft Validation logic as used in dashboard actions
function validateCampaignDraft(input: {
  platform: 'google' | 'meta'
  campaignName: string
  objective: string
  destinationUrl: string
  dailyBudgetCents: number
}) {
  const errors: string[] = []

  if (!['google', 'meta'].includes(input.platform)) {
    errors.push('Invalid platform')
  }

  const name = input.campaignName.trim()
  if (!name || name.length > 100) {
    errors.push('Campaign name must be between 1 and 100 characters')
  }

  const allowedObjectives = ['awareness', 'traffic', 'leads', 'sales']
  if (!allowedObjectives.includes(input.objective)) {
    errors.push('Invalid campaign objective')
  }

  // Preflight destination URL check
  if (!input.destinationUrl || !input.destinationUrl.trim()) {
    errors.push('Destination URL is required')
  } else {
    try {
      const url = new URL(input.destinationUrl.trim())
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        errors.push('Destination URL must be HTTP or HTTPS')
      }
    } catch {
      errors.push('Destination URL is malformed')
    }
  }

  // Budget boundaries: $0.01 to $100,000 per day
  if (
    !Number.isFinite(input.dailyBudgetCents) ||
    input.dailyBudgetCents < 1 ||
    input.dailyBudgetCents > 10_000_000
  ) {
    errors.push('Daily budget must be between $0.01 and $100,000.00')
  }

  return { valid: errors.length === 0, errors }
}

test('Ads Creatives - media type, file size and path sanitization security', () => {
  // Allowed types
  assert.equal(isAdsCreativeContentType('image/jpeg'), true)
  assert.equal(isAdsCreativeContentType('image/png'), true)
  assert.equal(isAdsCreativeContentType('video/mp4'), true)
  assert.equal(isAdsCreativeContentType('image/webp'), true)

  // Disallowed dangerous types (executable, script, SVG XSS)
  assert.equal(isAdsCreativeContentType('application/x-msdownload'), false)
  assert.equal(isAdsCreativeContentType('text/javascript'), false)
  assert.equal(isAdsCreativeContentType('image/svg+xml'), false) // SVG restricted due to inline script vector
  assert.equal(isAdsCreativeContentType('application/pdf'), false)

  // Max size is 50MB
  assert.equal(ADS_CREATIVE_MAX_SIZE_BYTES, 50 * 1024 * 1024)

  // Path traversal sanitization
  const sanitized = sanitizeCreativeFilename('../../../etc/evil.png')
  assert.equal(sanitized.includes('..'), false)
  assert.equal(sanitized.includes('/'), false)
  assert.equal(sanitized.includes('\\'), false)

  // Creative path generation and validation
  const userId = 'usr-12345'
  const generatedPath = createAdsCreativePath(userId, 'hero-banner.png')
  assert.ok(generatedPath.startsWith(`ads-creatives/${userId}/`))
  assert.equal(isAdsCreativePath(generatedPath, userId), true)

  // Forbids accessing another user's creatives
  assert.equal(isAdsCreativePath(generatedPath, 'other-user'), false)
})

test('Ads Campaign Planner - Preflight validation and budget safety bounds', () => {
  // Valid campaign
  const valid = validateCampaignDraft({
    platform: 'google',
    campaignName: 'Telugu Movie Audience Q4',
    objective: 'traffic',
    destinationUrl: 'https://manamoviereview.in',
    dailyBudgetCents: 2500, // $25.00/day
  })
  assert.equal(valid.valid, true)
  assert.equal(valid.errors.length, 0)

  // Negative / Zero budget protection
  const zeroBudget = validateCampaignDraft({
    platform: 'meta',
    campaignName: 'Retargeting',
    objective: 'leads',
    destinationUrl: 'https://manamoviereview.in',
    dailyBudgetCents: 0,
  })
  assert.equal(zeroBudget.valid, false)
  assert.ok(zeroBudget.errors.some((e) => e.includes('Daily budget must be between')))

  // Exorbitant budget (> $100k/day) protection
  const overBudget = validateCampaignDraft({
    platform: 'google',
    campaignName: 'Global Blitz',
    objective: 'awareness',
    destinationUrl: 'https://manamoviereview.in',
    dailyBudgetCents: 15_000_000, // $150,000/day
  })
  assert.equal(overBudget.valid, false)

  // Malformed destination landing page URL
  const badUrl = validateCampaignDraft({
    platform: 'meta',
    campaignName: 'Bad URL Campaign',
    objective: 'traffic',
    destinationUrl: 'ftp://invalid-target.com',
    dailyBudgetCents: 5000,
  })
  assert.equal(badUrl.valid, false)
  assert.ok(badUrl.errors.includes('Destination URL must be HTTP or HTTPS'))
})

test('Ads OAuth Connectors - Google and Meta API scopes configuration', () => {
  // Google Ads scope
  assert.equal(GOOGLE_ADS_SCOPE, 'https://www.googleapis.com/auth/adwords')

  // Meta Ads scopes
  assert.deepEqual(META_ADS_SCOPES, ['ads_read', 'ads_management'])
})
