'use client'

import { useState } from 'react'
import { Check, Crown, Loader2, MailCheck, ShieldAlert, Sparkles, X, Zap } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { PLAN_LIST, USER_PLANS, type PlanTier } from '@/lib/plans'

type Props = {
  email: string
  emailVerified: boolean
  currentPlan: PlanTier
  onPlanChanged: (planTier: PlanTier) => void
}

export function PlanBillingPanel({ email, emailVerified: initialVerified, currentPlan, onPlanChanged }: Props) {
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>(currentPlan)
  const [busyPlan, setBusyPlan] = useState<PlanTier | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Inline email OTP verification for password-registered users
  const [verified, setVerified] = useState(initialVerified)
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [localOtpHint, setLocalOtpHint] = useState<string | null>(null)
  const [otpBusy, setOtpBusy] = useState(false)

  async function handleSelectPlan(tier: PlanTier) {
    if (tier === selectedPlan || busyPlan) return
    setBusyPlan(tier)
    setError('')
    setMessage('')
    try {
      const res = await fetch('/api/plans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ planTier: tier }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not update profile plan.')
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
        return
      }
      setSelectedPlan(tier)
      onPlanChanged(tier)
      setMessage(`Switched active workspace profile to ${USER_PLANS[tier].name} (${USER_PLANS[tier].priceLabel}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile plan.')
    } finally {
      setBusyPlan(null)
    }
  }

  async function handleSendVerificationOtp() {
    setOtpBusy(true)
    setError('')
    setLocalOtpHint(null)
    try {
      const res = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: 'email-verification',
      })
      if (res.error) throw new Error(res.error.message || 'Could not send verification OTP.')
      setOtpSent(true)
      const previewRes = await fetch(`/api/auth/local-otp?email=${encodeURIComponent(email)}`).catch(() => null)
      if (previewRes?.ok) {
        const previewData = await previewRes.json().catch(() => null)
        if (previewData?.available && typeof previewData.otp === 'string') {
          setLocalOtpHint(previewData.otp)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send verification OTP.')
    } finally {
      setOtpBusy(false)
    }
  }

  async function handleVerifyEmailOtp() {
    if (otpCode.trim().length < 6) return
    setOtpBusy(true)
    setError('')
    try {
      const res = await authClient.emailOtp.verifyEmail({
        email,
        otp: otpCode.trim(),
      })
      if (res.error) throw new Error(res.error.message || 'Invalid OTP code.')
      setVerified(true)
      setOtpSent(false)
      setOtpCode('')
      setLocalOtpHint(null)
      setMessage('Email address verified via OTP!')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP code.')
    } finally {
      setOtpBusy(false)
    }
  }

  const activeDef = USER_PLANS[selectedPlan]

  return (
    <section className="workspace-section" id="plan-billing" aria-labelledby="plan-billing-heading">
      <div className="workspace-section-heading">
        <div>
          <span className="panel-kicker">PROFILE TIERS &amp; SUBSCRIPTION</span>
          <h2 id="plan-billing-heading">User Profile &amp; Plans</h2>
          <p className="text-[12px] text-[#76786f] mt-1">
            Choose between Free, Pro (₹259/month), and Pro Max (₹499/month) for your workspace profile.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-3 py-1 rounded-full text-[11px] font-black bg-[#edf5d8] text-[#2f4210] border border-[#c6da96]">
            Active: {activeDef.name} ({activeDef.priceLabel})
          </span>
          <span className={`px-3 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${
            verified
              ? 'bg-[#f4fae6] text-[#425816] border-[#d8ebaa]'
              : 'bg-[#fefce8] text-[#854d0e] border-[#fde047]'
          }`}>
            {verified ? <MailCheck size={13} /> : <ShieldAlert size={13} />}
            {verified ? 'Email Verified' : 'Email Unverified'}
          </span>
        </div>
      </div>

      {!verified && (
        <div className="mt-3 p-4 rounded-lg bg-[#fefce8] border border-[#fde047] space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-[12px] text-[#713f12]">
              <strong>Verify your email ({email}):</strong> Send a 6-digit OTP to verify your account locally or via mail.
            </div>
            {!otpSent && (
              <button
                type="button"
                disabled={otpBusy}
                onClick={handleSendVerificationOtp}
                className="px-3 py-1.5 rounded bg-[#171816] text-[#c8ff36] text-[11px] font-black cursor-pointer shrink-0 disabled:opacity-50"
              >
                {otpBusy ? 'Sending OTP...' : 'Send Verification OTP'}
              </button>
            )}
          </div>

          {otpSent && (
            <div className="space-y-2 pt-1">
              {localOtpHint && (
                <div className="p-2 rounded bg-[#171816] text-white text-[11px] flex items-center justify-between gap-2">
                  <span>Local Dev Mail OTP: <strong className="text-[#c8ff36] font-mono tracking-widest">{localOtpHint}</strong></span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(localOtpHint)}
                    className="px-2 py-0.5 rounded bg-[#c8ff36] text-[#171816] font-bold text-[10px] cursor-pointer"
                  >
                    Auto-fill
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter 6-digit OTP"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="h-[36px] px-3 rounded border border-[#deddd5] bg-white text-[12px] font-mono w-44"
                />
                <button
                  type="button"
                  disabled={otpBusy || otpCode.length < 6}
                  onClick={handleVerifyEmailOtp}
                  className="h-[36px] px-4 rounded bg-[#171816] text-[#c8ff36] text-[11px] font-black cursor-pointer disabled:opacity-50"
                >
                  {otpBusy ? 'Verifying...' : 'Verify Email'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {message && (
        <div className="mt-3 p-3 rounded bg-[#f4fae6] border border-[#d8ebaa] text-[#425816] text-[12px] font-bold">
          {message}
        </div>
      )}
      {error && (
        <div className="mt-3 p-3 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-[12px]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        {PLAN_LIST.map((plan) => {
          const isCurrent = selectedPlan === plan.id
          const isBusy = busyPlan === plan.id
          const Icon = plan.id === 'pro_max' ? Crown : plan.id === 'pro' ? Zap : Sparkles

          return (
            <article
              key={plan.id}
              className={`p-5 rounded-xl border flex flex-col justify-between transition-all ${
                isCurrent
                  ? 'bg-[#fbfdf5] border-[#83ab21] ring-2 ring-[#c8ff36]/60'
                  : plan.highlight
                    ? 'bg-white border-[#c6da96]'
                    : 'bg-white border-[#e5e5dd]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-black text-[#171816]">
                    <Icon size={15} className="text-[#83ab21]" />
                    {plan.name}
                  </span>
                  {isCurrent ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#83ab21] text-white">
                      Current Plan
                    </span>
                  ) : plan.highlight ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#edf5d8] text-[#2f4210]">
                      Popular
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 flex items-baseline gap-1">
                  <strong className="text-[28px] font-black text-[#171816] tracking-tight">
                    ₹{plan.priceInr}
                  </strong>
                  <span className="text-[12px] text-[#76786f] font-semibold">/ month</span>
                </div>
                <p className="text-[11.5px] text-[#76786f] mt-1">{plan.tagline}</p>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded bg-[#f4f2ec] text-[#34352f]">{plan.limits.websites} site{plan.limits.websites === 1 ? '' : 's'}</span>
                  <span className="px-2 py-0.5 rounded bg-[#f4f2ec] text-[#34352f]">{plan.limits.dailyKeywords.toLocaleString()} keywords/day</span>
                  <span className="px-2 py-0.5 rounded bg-[#f4f2ec] text-[#34352f]">{plan.limits.dailyPrompts} AI prompts/day</span>
                </div>

                <ul className="mt-4 space-y-1.5 text-[11.5px] text-[#34352f]">
                  {plan.seoFeatures.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check size={14} className="text-[#16a34a] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                  {plan.aiVisibilityFeatures.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Sparkles size={13} className="text-[#7c3aed] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                  {plan.notIncluded.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-[#9ca3af]">
                      <X size={13} className="text-[#dc2626]/70 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || busyPlan !== null}
                onClick={() => handleSelectPlan(plan.id)}
                className={`mt-5 w-full h-[38px] rounded-lg text-[12px] font-black transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default ${
                  isCurrent
                    ? 'bg-[#edf5d8] text-[#2f4210] border border-[#c6da96]'
                    : 'bg-[#171816] text-[#c8ff36] hover:bg-[#34352f]'
                }`}
              >
                {isBusy ? (
                  <><Loader2 size={14} className="animate-spin" /> Activating…</>
                ) : isCurrent ? (
                  'Active Profile'
                ) : plan.priceInr === 0 ? (
                  'Switch to Free'
                ) : (
                  `Upgrade to ${plan.badge} (₹${plan.priceInr}/mo)`
                )}
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}
