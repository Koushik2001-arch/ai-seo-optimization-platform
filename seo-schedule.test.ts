import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { nextScheduleAt, retryAt } from './lib/seo/schedules.ts'

describe('scheduled scan cadence', () => {
  it('adds one week without changing the UTC run time', () => {
    const from = new Date('2026-11-26T09:30:00.000Z')
    assert.equal(nextScheduleAt('weekly', from).toISOString(), '2026-12-03T09:30:00.000Z')
  })

  it('clamps end-of-month dates for monthly schedules', () => {
    const from = new Date('2026-01-31T09:30:00.000Z')
    assert.equal(nextScheduleAt('monthly', from).toISOString(), '2026-02-28T09:30:00.000Z')
  })

  it('uses bounded retry delays and stops retrying after the third failure', () => {
    const from = new Date('2026-11-26T09:30:00.000Z')
    assert.equal(retryAt(1, from)?.toISOString(), '2026-11-26T10:30:00.000Z')
    assert.equal(retryAt(2, from)?.toISOString(), '2026-11-26T15:30:00.000Z')
    assert.equal(retryAt(3, from), null)
  })
})
