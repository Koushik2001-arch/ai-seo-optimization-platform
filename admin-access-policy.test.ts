import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isAllowedAdminEmail } from './lib/admin-access-policy.ts'

describe('admin access policy', () => {
  it('allows a verified account listed in the configured admin emails', () => {
    assert.equal(isAllowedAdminEmail('Admin@example.com', true, ' admin@example.com,other@example.com\n'), true)
  })

  it('rejects an unverified account even when its email is listed', () => {
    assert.equal(isAllowedAdminEmail('admin@example.com', false, 'admin@example.com'), false)
  })

  it('rejects verified accounts that are not listed', () => {
    assert.equal(isAllowedAdminEmail('other@example.com', true, 'admin@example.com'), false)
  })
})
