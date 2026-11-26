import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { calculateSeoScoreBreakdown } from './lib/seo/scoring.ts'
import type { SeoFinding } from './lib/db/schema.ts'

function finding(overrides: Partial<SeoFinding> = {}): SeoFinding {
  return {
    id: 'finding',
    url: 'https://example.com/',
    title: 'Example finding',
    severity: 'low',
    evidence: 'Observed on the fetched page.',
    recommendation: 'Review the page.',
    ...overrides,
  }
}

describe('calculateSeoScoreBreakdown', () => {
  it('returns a zero overall score and unavailable category scores when no evidence exists', () => {
    const result = calculateSeoScoreBreakdown([])

    assert.equal(result.seoScore, 0)
    assert.equal(result.geoScore, null)
    assert.equal(result.localScore, null)
    assert.ok(result.dimensions.every((dimension) => dimension.score === null && dimension.findings === 0))
  })

  it('keeps GEO and local signal scores separate from the core SEO score', () => {
    const result = calculateSeoScoreBreakdown([
      finding({ id: 'tech-high', category: 'technical', severity: 'high' }),
      finding({ id: 'geo-critical', category: 'geo', severity: 'critical' }),
      finding({ id: 'local-critical', category: 'local', severity: 'critical' }),
    ])

    assert.equal(result.seoScore, 80)
    assert.equal(result.geoScore, 70)
    assert.equal(result.localScore, 70)
  })

  it('averages page scores and excludes passing findings from issue counts', () => {
    const result = calculateSeoScoreBreakdown([
      finding({ id: 'first-high', url: 'https://example.com/one', category: 'on-page', severity: 'high' }),
      finding({ id: 'first-medium', url: 'https://example.com/one', category: 'on-page', severity: 'medium' }),
      finding({ id: 'second-low', url: 'https://example.com/two', category: 'on-page', severity: 'low' }),
      finding({ id: 'third-good', url: 'https://example.com/three', category: 'on-page', severity: 'good' }),
    ])

    const onPage = result.dimensions.find((dimension) => dimension.id === 'on-page')
    assert.equal(onPage?.score, 83)
    assert.equal(onPage?.findings, 3)
  })

  it('classifies legacy findings without an explicit category', () => {
    const result = calculateSeoScoreBreakdown([
      finding({ id: 'missing-canonical', severity: 'medium' }),
      finding({ id: 'schema-jsonld', url: 'https://example.com/schema', severity: 'low' }),
      finding({ id: 'slow-response', url: 'https://example.com/performance', severity: 'low' }),
    ])

    assert.equal(result.dimensions.find((dimension) => dimension.id === 'technical')?.findings, 1)
    assert.equal(result.dimensions.find((dimension) => dimension.id === 'structured-data')?.findings, 1)
    assert.equal(result.dimensions.find((dimension) => dimension.id === 'performance')?.findings, 1)
  })
})
