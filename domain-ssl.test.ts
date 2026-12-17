import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { evaluateExpiryAlarm, extractRootDomain, parseWhoisResponse } from './lib/seo/domain-ssl.ts'

describe('domain and SSL expiry alarms', () => {
  it('extracts root domains including two-level country TLDs', () => {
    assert.equal(extractRootDomain('www.app.rankriot.com'), 'rankriot.com')
    assert.equal(extractRootDomain('shop.example.co.uk'), 'example.co.uk')
    assert.equal(extractRootDomain('portal.example.co.in'), 'example.co.in')
    assert.equal(extractRootDomain('mail.example.org.in'), 'example.org.in')
    assert.equal(extractRootDomain('example.org'), 'example.org')
  })

  it('triggers an alarm when expiration is within the configured lead days', () => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const inTenDays = '2026-12-11T00:00:00.000Z'
    const res = evaluateExpiryAlarm(inTenDays, 14, now)
    assert.equal(res.status, 'alarm')
    assert.equal(res.alarmTriggered, true)
    assert.equal(res.daysRemaining, 10)
  })

  it('stays healthy when expiration is beyond the configured lead days', () => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const inSixtyDays = '2027-01-30T00:00:00.000Z'
    const res = evaluateExpiryAlarm(inSixtyDays, 30, now)
    assert.equal(res.status, 'healthy')
    assert.equal(res.alarmTriggered, false)
    assert.equal(res.daysRemaining, 60)
  })

  it('marks expired certificates or domains as expired with alarm triggered', () => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const yesterday = '2026-11-30T00:00:00.000Z'
    const res = evaluateExpiryAlarm(yesterday, 30, now)
    assert.equal(res.status, 'expired')
    assert.equal(res.alarmTriggered, true)
  })

  it('handles unavailable dates gracefully', () => {
    const res = evaluateExpiryAlarm(null, 30)
    assert.equal(res.status, 'unavailable')
    assert.equal(res.alarmTriggered, false)
    assert.equal(res.daysRemaining, null)
  })

  it('parses WHOIS expiry date and registrar for ccTLDs like .in and indented .com responses', () => {
    const sampleWhois = [
      'Domain Name: awsclfcf02prep.in',
      'Registrar: GoDaddy.com, LLC',
      'Registry Expiry Date: 2027-05-14T10:20:30Z',
    ].join('\n')
    const parsed = parseWhoisResponse(sampleWhois)
    assert.equal(parsed.registrar, 'GoDaddy.com, LLC')
    assert.equal(parsed.expiresAt, '2027-05-14T10:20:30.000Z')

    const verisignIndented = [
      '   Domain Name: LINKEDIN.COM',
      '   Registry Expiry Date: 2027-11-02T15:38:11Z',
      '   Registrar: MarkMonitor Inc.',
    ].join('\r\n')
    const parsedCom = parseWhoisResponse(verisignIndented)
    assert.equal(parsedCom.registrar, 'MarkMonitor Inc.')
    assert.equal(parsedCom.expiresAt, '2027-11-02T15:38:11.000Z')
  })
})
