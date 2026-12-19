import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyWhiteLabelBranding,
  buildByokVisibilityNote,
  computeCompetitorTopicGaps,
  draftSiteFromBusinessProfile,
  inspectPhase4Signals,
  testAiAgentReadiness,
} from './lib/seo/phase4.ts'

describe('Phase 4 growth, white-label, and agent readiness utilities', () => {
  it('inspects hreflang, ecommerce schema, and internal topic clusters', () => {
    const html = `
      <link rel="alternate" hreflang="en-in" href="https://example.in/en" />
      <script type="application/ld+json">{"@type":"Product"}</script>
      <a href="/services/seo">SEO</a>
      <a href="/pricing">Pricing</a>
    `
    const signals = inspectPhase4Signals(html, 'https://example.in')
    assert.equal(signals.hreflangTags.length, 1)
    assert.equal(signals.hasEcommerceOfferSchema, true)
    assert.ok(signals.internalLinkTopics.includes('services'))
    assert.ok(signals.internalLinkTopics.includes('pricing'))
  })

  it('applies white-label branding and computes competitor topic gaps', () => {
    const branded = applyWhiteLabelBranding({ score: 90 }, { brandName: 'Hyderabad SEO Agency', accentColor: '#2563eb' })
    assert.equal(branded.whiteLabel.brandName, 'Hyderabad SEO Agency')

    const gaps = computeCompetitorTopicGaps(['seo', 'pricing'], ['SEO', 'local-seo', 'google-ads'])
    assert.deepEqual(gaps, ['local-seo', 'google-ads'])
  })

  it('tests AI agent readiness and drafts starter site from confirmed business profile', () => {
    const ready = testAiAgentReadiness('<main><h1>Dental Clinic</h1><p>Our services and pricing</p><a href="tel:+919999999999">Call</a></main>')
    assert.equal(ready.ready, true)

    const site = draftSiteFromBusinessProfile({
      businessName: 'Sri Sai Dental',
      tagline: 'Family dental care in Hyderabad',
      phone: '+919999999999',
      services: ['Root Canal', 'Teeth Cleaning'],
    })
    assert.ok(site.html.includes('<h1>Sri Sai Dental</h1>'))
    assert.ok(site.html.includes('tel:+919999999999'))

    const note = buildByokVisibilityNote('gemini')
    assert.equal(note.requiresUserKey, true)
    assert.ok(note.sourceLabel.includes('API answers'))
  })
})
