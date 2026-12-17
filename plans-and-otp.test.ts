import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { hasPlanAccess, isValidPlanTier, PLAN_LIST, TAB_REQUIRED_PLAN, USER_PLANS } from './lib/plans.ts'
import { getLocalOtpPreview, sendOtpEmail } from './lib/mailer.ts'

describe('user profile plans and local email OTP', () => {
  it('defines Free (₹0), Pro (₹259), and Pro Max (₹499) plans', () => {
    assert.equal(PLAN_LIST.length, 3)
    assert.equal(USER_PLANS.free.priceInr, 0)
    assert.equal(USER_PLANS.pro.priceInr, 259)
    assert.equal(USER_PLANS.pro_max.priceInr, 499)
    assert.equal(isValidPlanTier('free'), true)
    assert.equal(isValidPlanTier('pro'), true)
    assert.equal(isValidPlanTier('pro_max'), true)
    assert.equal(isValidPlanTier('enterprise'), false)
  })

  it('stores and retrieves local OTP codes in development when external mail is unset', async () => {
    await sendOtpEmail({
      email: 'TestUser@Example.com',
      otp: '482910',
      type: 'sign-in',
    })
    const preview = getLocalOtpPreview('testuser@example.com')
    assert.ok(preview)
    assert.equal(preview.otp, '482910')
    assert.equal(preview.type, 'sign-in')
  })

  it('enforces plan-based feature access across Free, Pro, and Pro Max', () => {
    assert.equal(hasPlanAccess('free', TAB_REQUIRED_PLAN.overview), true)
    assert.equal(hasPlanAccess('free', TAB_REQUIRED_PLAN['ai-visibility']), false)
    assert.equal(hasPlanAccess('free', TAB_REQUIRED_PLAN.monitoring), false)
    assert.equal(hasPlanAccess('free', TAB_REQUIRED_PLAN.agent), false)

    assert.equal(hasPlanAccess('pro', TAB_REQUIRED_PLAN['ai-visibility']), true)
    assert.equal(hasPlanAccess('pro', TAB_REQUIRED_PLAN.monitoring), true)
    assert.equal(hasPlanAccess('pro', TAB_REQUIRED_PLAN.agent), false)
    assert.equal(hasPlanAccess('pro', TAB_REQUIRED_PLAN.ads), false)

    assert.equal(hasPlanAccess('pro_max', TAB_REQUIRED_PLAN.agent), true)
    assert.equal(hasPlanAccess('pro_max', TAB_REQUIRED_PLAN.ads), true)
    assert.equal(hasPlanAccess('pro_max', TAB_REQUIRED_PLAN.team), true)
  })
})
