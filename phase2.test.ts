import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildFixReceipt,
  buildPrioritizedActionPlan,
  checkDoNoHarm,
  classifyFixRisk,
  detectBusinessType,
  evaluateExpiryAlertThreshold,
  testEnquiryPaths,
} from './lib/seo/phase2.ts'

describe('Phase 2 core SEO & protection utilities', () => {
  it('detects business types from page signals', () => {
    assert.equal(
      detectBusinessType('<address>Hyderabad</address><a href="tel:+919999999999">Call</a>', 'https://clinic.in'),
      'local-business'
    )
    assert.equal(
      detectBusinessType('<button>Add to Cart</button>', 'https://shop.example.com/store'),
      'ecommerce'
    )
    assert.equal(
      detectBusinessType('<div>View Pricing and Start Free Trial</div>', 'https://app.example.com'),
      'saas'
    )
  })

  it('tests enquiry paths for phone, WhatsApp, email, and submittable forms', () => {
    const ok = testEnquiryPaths('<a href="tel:+911234567890">Call</a><a href="https://wa.me/911234567890">WA</a><form><button type="submit">Send</button></form>')
    assert.equal(ok.passed, true)
    assert.equal(ok.phoneLinks.length, 1)
    assert.equal(ok.whatsappLinks.length, 1)
    assert.equal(ok.submittableFormsCount, 1)

    const missing = testEnquiryPaths('<p>Welcome to our site</p>')
    assert.equal(missing.passed, false)
    assert.ok(missing.issues.length > 0)
  })

  it('builds a prioritized action plan sorted by severity with effort and verification steps', () => {
    const plan = buildPrioritizedActionPlan([
      { id: 'title-ok', url: 'https://a.com', title: 'OK', severity: 'good', evidence: '', recommendation: '' },
      { id: 'og-missing', url: 'https://a.com', title: 'OG missing', severity: 'low', evidence: '', recommendation: 'Add OG' },
      { id: 'noindex', url: 'https://a.com', title: 'Noindex', severity: 'critical', evidence: '', recommendation: 'Remove noindex' },
    ])
    assert.equal(plan.length, 2)
    assert.equal(plan[0].findingId, 'noindex')
    assert.equal(plan[0].effort, 'low')
    assert.ok(plan[0].howToVerify.length > 10)
  })

  it('classifies fix risk and do-no-harm warnings accurately', () => {
    assert.equal(classifyFixRisk('public/robots.txt').risk, 'low risk')
    assert.equal(classifyFixRisk('app/page.tsx').risk, 'needs developer review')

    const warn = checkDoNoHarm('https://example.com/services/', [{ page: 'https://example.com/services', clicks: 45 }])
    assert.equal(warn.warning, true)
    assert.equal(warn.clicks, 45)
  })

  it('evaluates 30/14/7 day expiry alert thresholds and builds fix receipts', () => {
    assert.equal(evaluateExpiryAlertThreshold(45), null)
    assert.equal(evaluateExpiryAlertThreshold(28), 30)
    assert.equal(evaluateExpiryAlertThreshold(12), 14)
    assert.equal(evaluateExpiryAlertThreshold(5), 7)

    const receipt = buildFixReceipt({
      whatChanged: ['public/robots.txt'],
      why: 'Allow AI search crawlers',
      pullRequestUrl: 'https://github.com/org/repo/pull/12',
      beforeScore: 72,
      afterScore: 88,
    })
    assert.equal(receipt.scoreDelta, 16)
  })
})
