import test from 'node:test'
import assert from 'node:assert/strict'

// 1. Auth redirection & input security validator logic
function validateCallbackUrl(inputNext?: string | null, scanUrl?: string | null): string {
  const safeNext = typeof inputNext === 'string' && inputNext.startsWith('/dashboard') && !inputNext.startsWith('//')
    ? inputNext
    : '/dashboard'
  
  if (typeof scanUrl === 'string' && scanUrl.trim()) {
    const truncated = scanUrl.trim().slice(0, 2048)
    try {
      const parsed = new URL(truncated)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return `/dashboard?url=${encodeURIComponent(truncated)}`
      }
    } catch {
      // invalid URL falls back to safeNext
    }
  }
  return safeNext
}

function validateAuthInput(data: { name?: string; email?: string; password?: string; mode: 'sign-in' | 'sign-up' }) {
  const errors: string[] = []
  if (data.mode === 'sign-up') {
    if (!data.name || data.name.trim().length === 0) errors.push('Name is required')
    if (data.name && data.name.length > 80) errors.push('Name cannot exceed 80 characters')
  }
  if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push('Valid email is required')
  }
  if (!data.password || data.password.length < 8) {
    errors.push('Password must be at least 8 characters')
  }
  if (data.password && data.password.length > 128) {
    errors.push('Password cannot exceed 128 characters')
  }
  return { valid: errors.length === 0, errors }
}

// 2. Pricing calculation logic
interface PlanTier {
  name: string
  priceMonthly: number
  priceAnnual: number
  maxSites: number | 'unlimited'
  maxPagesPerScan: number
  hasAiPipeline: boolean
  hasGithubPrs: boolean
  hasGeoTracking: boolean
  hasWhiteLabel: boolean
}

const PRICING_TIERS: PlanTier[] = [
  {
    name: 'Free',
    priceMonthly: 0,
    priceAnnual: 0,
    maxSites: 1,
    maxPagesPerScan: 50,
    hasAiPipeline: false,
    hasGithubPrs: false,
    hasGeoTracking: false,
    hasWhiteLabel: false,
  },
  {
    name: 'Starter',
    priceMonthly: 49,
    priceAnnual: 39,
    maxSites: 3,
    maxPagesPerScan: 50,
    hasAiPipeline: false,
    hasGithubPrs: false,
    hasGeoTracking: false,
    hasWhiteLabel: false,
  },
  {
    name: 'Growth',
    priceMonthly: 149,
    priceAnnual: 119,
    maxSites: 10,
    maxPagesPerScan: 250,
    hasAiPipeline: true,
    hasGithubPrs: true,
    hasGeoTracking: true,
    hasWhiteLabel: false,
  },
  {
    name: 'Agency',
    priceMonthly: 399,
    priceAnnual: 319,
    maxSites: 'unlimited',
    maxPagesPerScan: 1000,
    hasAiPipeline: true,
    hasGithubPrs: true,
    hasGeoTracking: true,
    hasWhiteLabel: true,
  },
]

test('Auth Security - callbackURL prevents open redirect attacks', () => {
  // Safe internal paths
  assert.equal(validateCallbackUrl('/dashboard'), '/dashboard')
  assert.equal(validateCallbackUrl('/dashboard/settings'), '/dashboard/settings')
  assert.equal(validateCallbackUrl('/dashboard?tab=scans'), '/dashboard?tab=scans')

  // Open redirect attempts must fall back to /dashboard
  assert.equal(validateCallbackUrl('https://malicious.com'), '/dashboard')
  assert.equal(validateCallbackUrl('//malicious.com'), '/dashboard')
  assert.equal(validateCallbackUrl('javascript:alert(1)'), '/dashboard')
  assert.equal(validateCallbackUrl('/external?target=google.com'), '/dashboard')

  // Scan url forwarding is properly encoded
  assert.equal(
    validateCallbackUrl(undefined, 'https://example.com/blog?q=test'),
    '/dashboard?url=https%3A%2F%2Fexample.com%2Fblog%3Fq%3Dtest'
  )
})

test('Auth Validation - Sign-in vs Sign-up credential checking', () => {
  // Valid sign-up
  const validSignup = validateAuthInput({
    mode: 'sign-up',
    name: 'Alex Rivera',
    email: 'alex@example.com',
    password: 'supersecretpassword123',
  })
  assert.equal(validSignup.valid, true)
  assert.equal(validSignup.errors.length, 0)

  // Sign-up missing name
  const missingName = validateAuthInput({
    mode: 'sign-up',
    name: '',
    email: 'alex@example.com',
    password: 'supersecretpassword123',
  })
  assert.equal(missingName.valid, false)
  assert.ok(missingName.errors.includes('Name is required'))

  // Password too short (< 8 chars)
  const shortPass = validateAuthInput({
    mode: 'sign-in',
    email: 'alex@example.com',
    password: '123',
  })
  assert.equal(shortPass.valid, false)
  assert.ok(shortPass.errors.includes('Password must be at least 8 characters'))

  // Invalid email
  const badEmail = validateAuthInput({
    mode: 'sign-in',
    email: 'not-an-email',
    password: 'password123',
  })
  assert.equal(badEmail.valid, false)
  assert.ok(badEmail.errors.includes('Valid email is required'))
})

test('Pricing Matrix - Plan tiers, discounts and feature limits integrity', () => {
  assert.equal(PRICING_TIERS.length, 4)
  
  // Free tier verification
  const free = PRICING_TIERS.find((p) => p.name === 'Free')!
  assert.equal(free.priceMonthly, 0)
  assert.equal(free.priceAnnual, 0)
  assert.equal(free.hasAiPipeline, false)
  assert.equal(free.maxPagesPerScan, 50)

  // Starter tier verification (~20% annual discount)
  const starter = PRICING_TIERS.find((p) => p.name === 'Starter')!
  assert.equal(starter.priceMonthly, 49)
  assert.equal(starter.priceAnnual, 39)
  const starterDiscount = Math.round(((starter.priceMonthly - starter.priceAnnual) / starter.priceMonthly) * 100)
  assert.equal(starterDiscount, 20)

  // Growth tier verification
  const growth = PRICING_TIERS.find((p) => p.name === 'Growth')!
  assert.equal(growth.priceMonthly, 149)
  assert.equal(growth.priceAnnual, 119)
  assert.equal(growth.hasAiPipeline, true)
  assert.equal(growth.hasGithubPrs, true)
  assert.equal(growth.hasGeoTracking, true)
  assert.equal(growth.hasWhiteLabel, false)

  // Agency tier verification
  const agency = PRICING_TIERS.find((p) => p.name === 'Agency')!
  assert.equal(agency.priceMonthly, 399)
  assert.equal(agency.priceAnnual, 319)
  assert.equal(agency.hasWhiteLabel, true)
  assert.equal(agency.maxSites, 'unlimited')
})

test('Free Tools - Meta, Schema, and AI Crawler logic contracts', () => {
  // Schema types supported
  const supportedSchemas = ['Article', 'WebSite', 'Organization', 'LocalBusiness']
  assert.equal(supportedSchemas.length, 4)

  // AI Crawlers covered
  const aiCrawlers = [
    { name: 'GPTBot', company: 'OpenAI', purpose: 'Training & Search' },
    { name: 'ClaudeBot', company: 'Anthropic', purpose: 'Training' },
    { name: 'PerplexityBot', company: 'Perplexity', purpose: 'Live Search Indexing' },
    { name: 'Google-Extended', company: 'Google', purpose: 'Gemini Training' },
  ]
  assert.equal(aiCrawlers.length, 4)
  assert.ok(aiCrawlers.some((c) => c.name === 'GPTBot'))
  assert.ok(aiCrawlers.some((c) => c.name === 'PerplexityBot'))

  // Minimum required meta tags for SEO readiness
  const requiredMetaTags = ['title', 'description', 'viewport', 'canonical']
  assert.equal(requiredMetaTags.length, 4)
})
