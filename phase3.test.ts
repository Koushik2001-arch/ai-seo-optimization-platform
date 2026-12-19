import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildBeforeAfterProof,
  buildWhatsAppApprovalLink,
  checkBusinessFactsGuard,
  compareRoutesForRedesign,
  compareScanWithBaseline,
  formatLocalizedReportSummary,
  getUpcomingFestivalReminders,
} from './lib/seo/phase3.ts'

describe('Phase 3 drift monitoring, guards, and localized reports', () => {
  it('compares current scan with baseline and identifies new and resolved issues', () => {
    const diff = compareScanWithBaseline(
      {
        score: 70,
        findings: [
          { id: 'title-missing', url: 'https://a.com', title: 'Missing title', severity: 'high', evidence: '', recommendation: '' },
          { id: 'og-missing', url: 'https://a.com', title: 'Missing OG', severity: 'low', evidence: '', recommendation: '' },
        ],
      },
      {
        score: 85,
        findings: [
          { id: 'og-missing', url: 'https://a.com', title: 'Missing OG', severity: 'low', evidence: '', recommendation: '' },
          { id: 'schema-missing', url: 'https://a.com', title: 'Missing schema', severity: 'low', evidence: '', recommendation: '' },
        ],
      }
    )
    assert.equal(diff.scoreDelta, 15)
    assert.equal(diff.status, 'improved')
    assert.equal(diff.resolvedIssues.length, 1)
    assert.equal(diff.newIssues.length, 1)
  })

  it('checks live HTML against confirmed business facts', () => {
    const ok = checkBusinessFactsGuard('<h1>Apex Dental</h1><a href="tel:+919876543210">Call</a>', {
      businessName: 'Apex Dental',
      phone: '+91 98765 43210',
    })
    assert.equal(ok.passed, true)

    const mismatch = checkBusinessFactsGuard('<h1>Wrong Name</h1>', {
      businessName: 'Apex Dental',
      phone: '+91 98765 43210',
    })
    assert.equal(mismatch.passed, false)
    assert.equal(mismatch.mismatches.length, 2)
  })

  it('builds WhatsApp approval links, redesign 301 redirects, and festival reminders', () => {
    const wa = buildWhatsAppApprovalLink('+91 98765 43210', 'Updated title tag', 'https://rankriot.app/approve/1')
    assert.ok(wa.startsWith('https://wa.me/919876543210?text='))

    const redirects = compareRoutesForRedesign(['https://a.com/old-services', 'https://a.com/about'], ['https://a.com/services', 'https://a.com/about'])
    assert.equal(redirects.length, 1)
    assert.equal(redirects[0].from, '/old-services')
    assert.equal(redirects[0].suggestedTo, '/services')

    const reminders = getUpcomingFestivalReminders(new Date('2026-01-05T00:00:00Z'), 21)
    assert.ok(reminders.some((r) => r.id === 'sankranti'))
  })

  it('formats Telugu and Hindi localized reports and before/after proof', () => {
    const te = formatLocalizedReportSummary('te', { websiteUrl: 'https://a.com', score: 88, topIssues: ['Missing alt'] })
    const hi = formatLocalizedReportSummary('hi', { websiteUrl: 'https://a.com', score: 88, topIssues: ['Missing alt'] })
    assert.ok(te.labels.title.length > 0)
    assert.ok(hi.labels.title.length > 0)

    const proof = buildBeforeAfterProof({ beforeScore: 60, afterScore: 88, beforeClicks: 100, afterClicks: 165 })
    assert.equal(proof.scoreDelta, 28)
    assert.equal(proof.clicksDelta, 65)
  })
})
