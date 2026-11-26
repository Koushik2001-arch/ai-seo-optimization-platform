import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSeoReportCsv, getSeoReportWindow } from './lib/seo/reports.ts'

describe('SEO report exports', () => {
  it('uses trailing seven-day and thirty-day UTC windows', () => {
    const now = new Date('2026-11-26T12:00:00.000Z')
    assert.equal(getSeoReportWindow('weekly', now).start.toISOString(), '2026-11-19T12:00:00.000Z')
    assert.equal(getSeoReportWindow('monthly', now).start.toISOString(), '2026-10-27T12:00:00.000Z')
    assert.equal(getSeoReportWindow('monthly', now).end.toISOString(), now.toISOString())
  })

  it('aggregates real scans by site with score movement and totals', () => {
    const start = new Date('2026-11-19T12:00:00.000Z')
    const end = new Date('2026-11-26T12:00:00.000Z')
    const csv = buildSeoReportCsv('weekly', start, end, [
      { websiteUrl: 'https://example.com', score: 71, pagesScanned: 5, findings: [{}, {}], createdAt: new Date('2026-11-20T12:00:00.000Z') },
      { websiteUrl: 'https://example.com', score: 79, pagesScanned: 4, findings: [{}], createdAt: new Date('2026-11-25T12:00:00.000Z') },
      { websiteUrl: 'https://other.example', score: 90, pagesScanned: 2, findings: [], createdAt: new Date('2026-11-23T12:00:00.000Z') },
    ])

    assert.match(csv, /"https:\/\/example\.com","2","71","79","8","75","9","3"/)
    assert.match(csv, /"https:\/\/other\.example","1","90","90","0","90","2","0"/)
  })

  it('quotes CSV cells and neutralizes spreadsheet formulas in text fields', () => {
    const start = new Date('2026-11-19T12:00:00.000Z')
    const end = new Date('2026-11-26T12:00:00.000Z')
    const csv = buildSeoReportCsv('weekly', start, end, [
      { websiteUrl: '=HYPERLINK("https://bad.example")', score: 10, pagesScanned: 1, findings: null, createdAt: start },
    ])
    assert.match(csv, /"'=HYPERLINK\(""https:\/\/bad\.example""\)"/)
    assert.match(csv, /"1","10","10","0","10","1","0"/)
  })
})
