'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, KeyRound, LoaderCircle, Mail, ShieldCheck } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type AuthFormProps = { mode: 'sign-in' | 'sign-up'; callbackURL?: string; googleEnabled?: boolean }

export function AuthForm({ mode, callbackURL = '/dashboard', googleEnabled = false }: AuthFormProps) {
  const router = useRouter()
  const [authMethod, setAuthMethod] = useState<'otp' | 'password'>('otp')
  const [otpSent, setOtpSent] = useState(false)
  const [otpEmail, setOtpEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [localOtpHint, setLocalOtpHint] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState('')
  const [error, setError] = useState('')
  const [pendingAction, setPendingAction] = useState<'email' | 'otp-send' | 'otp-verify' | 'google' | null>(null)
  const isSignUp = mode === 'sign-up'
  const isPending = pendingAction !== null

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return
    const targetEmail = otpEmail.trim().toLowerCase()
    if (!targetEmail) return
    setError('')
    setInfoMessage('')
    setLocalOtpHint(null)
    setPendingAction('otp-send')

    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: targetEmail,
        type: 'sign-in',
      })
      if (result.error) {
        throw new Error(result.error.message || 'Could not send OTP code.')
      }

      setOtpSent(true)
      setInfoMessage(`We sent a 6-digit verification code to ${targetEmail}.`)

      // In local development without external SMTP/Resend, fetch the local OTP preview
      const previewRes = await fetch(`/api/auth/local-otp?email=${encodeURIComponent(targetEmail)}`).catch(() => null)
      if (previewRes?.ok) {
        const previewData = await previewRes.json().catch(() => null)
        if (previewData?.available && typeof previewData.otp === 'string') {
          setLocalOtpHint(previewData.otp)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP code. Please try again.')
    } finally {
      setPendingAction(null)
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return
    const targetEmail = otpEmail.trim().toLowerCase()
    const code = otpCode.trim()
    if (!targetEmail || code.length < 6) {
      setError('Enter the 6-digit OTP sent to your email.')
      return
    }
    setError('')
    setPendingAction('otp-verify')

    try {
      const result = await authClient.signIn.emailOtp({
        email: targetEmail,
        otp: code,
      })
      if (result.error) {
        throw new Error(result.error.message || 'Invalid or expired OTP code.')
      }
      router.push(callbackURL)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP code.')
    } finally {
      setPendingAction(null)
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return
    const formData = new FormData(event.currentTarget)
    const name = String(formData.get('name') ?? '').trim()
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    setError('')
    setPendingAction('email')
    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name, email, password, callbackURL })
        : await authClient.signIn.email({ email, password, callbackURL })
      if (result.error) {
        throw new Error(result.error.message || 'Authentication failed')
      }
      router.push(callbackURL)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error && err.message && err.message !== 'Authentication failed'
        ? err.message
        : 'We could not complete that request. Check your details and try again.')
    } finally {
      setPendingAction(null)
    }
  }

  async function handleGoogleSignIn() {
    if (isPending) return
    setError('')
    setPendingAction('google')
    try {
      const result = await authClient.signIn.social({ provider: 'google', callbackURL })
      if (result.error) throw new Error(result.error.message || 'Google authentication failed')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not complete Google sign-in. Please try again.')
      setPendingAction(null)
    }
  }

  return (
    <div className="auth-form">
      {googleEnabled && (
        <>
          <button className="auth-google" type="button" onClick={handleGoogleSignIn} disabled={isPending}>
            {pendingAction === 'google' ? (
              <><LoaderCircle size={16} className="spin" /> Connecting to Google…</>
            ) : (
              'Continue with Google'
            )}
          </button>
          <div className="auth-divider" aria-hidden="true">or continue with email</div>
        </>
      )}

      {/* Auth Method Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#f3f2eb] border border-[#e2e1d7] text-[11px] font-bold">
        <button
          type="button"
          onClick={() => { setAuthMethod('otp'); setError('') }}
          className={`py-1.5 rounded flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            authMethod === 'otp' ? 'bg-white text-[#171816] shadow-xs' : 'text-[#73746d] hover:text-[#171816]'
          }`}
        >
          <Mail size={13} />
          <span>Email OTP</span>
        </button>
        <button
          type="button"
          onClick={() => { setAuthMethod('password'); setError('') }}
          className={`py-1.5 rounded flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            authMethod === 'password' ? 'bg-white text-[#171816] shadow-xs' : 'text-[#73746d] hover:text-[#171816]'
          }`}
        >
          <KeyRound size={13} />
          <span>Password</span>
        </button>
      </div>

      {authMethod === 'otp' ? (
        !otpSent ? (
          <form key="otp-send" className="auth-form" onSubmit={handleSendOtp}>
            <label>
              Email address
              <input
                name="otpEmail"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                required
                maxLength={254}
              />
            </label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="button button-dark auth-submit" type="submit" disabled={isPending}>
              {pendingAction === 'otp-send' ? (
                <><LoaderCircle size={16} className="spin" /> Sending OTP…</>
              ) : (
                <>Send 6-digit OTP <ArrowRight size={16} /></>
              )}
            </button>
          </form>
        ) : (
          <form key="otp-verify" className="auth-form" onSubmit={handleVerifyOtp}>
            {infoMessage && (
              <div className="p-2.5 rounded bg-[#f4fae6] border border-[#d8ebaa] text-[#425816] text-[11px] flex items-center gap-2">
                <ShieldCheck size={15} className="shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}
            {localOtpHint && (
              <div className="p-2.5 rounded bg-[#171816] text-white text-[11px] flex items-center justify-between gap-2">
                <span>Local Dev Mail OTP: <strong className="text-[#c8ff36] font-mono text-[13px] tracking-widest">{localOtpHint}</strong></span>
                <button
                  type="button"
                  onClick={() => setOtpCode(localOtpHint)}
                  className="px-2 py-0.5 rounded bg-[#c8ff36] text-[#171816] font-bold text-[10px] cursor-pointer"
                >
                  Auto-fill
                </button>
              </div>
            )}
            <label>
              Enter 6-digit OTP
              <input
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                minLength={6}
                maxLength={6}
              />
            </label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="button button-dark auth-submit" type="submit" disabled={isPending}>
              {pendingAction === 'otp-verify' ? (
                <><LoaderCircle size={16} className="spin" /> Verifying OTP…</>
              ) : (
                <>Verify &amp; {isSignUp ? 'Create workspace' : 'Sign in'} <ArrowRight size={16} /></>
              )}
            </button>
            <div className="flex items-center justify-between text-[11px] text-[#73746d]">
              <button
                type="button"
                onClick={() => { setOtpSent(false); setOtpCode(''); setLocalOtpHint(null); setError('') }}
                className="underline hover:text-[#171816] cursor-pointer"
              >
                Change email
              </button>
              <button
                type="button"
                onClick={(e) => handleSendOtp(e as unknown as FormEvent<HTMLFormElement>)}
                disabled={isPending}
                className="underline hover:text-[#171816] cursor-pointer"
              >
                Resend OTP
              </button>
            </div>
          </form>
        )
      ) : (
        <form key="password" className="auth-form" onSubmit={handlePasswordSubmit}>
          {isSignUp && (
            <label>
              Your name
              <input name="name" autoComplete="name" required maxLength={80} />
            </label>
          )}
          <label>
            Email address
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} required minLength={8} maxLength={128} />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit" type="submit" disabled={isPending}>
            {pendingAction === 'email' ? (
              <><LoaderCircle size={16} className="spin" /> {isSignUp ? 'Creating your workspace…' : 'Signing in…'}</>
            ) : (
              <>{isSignUp ? 'Create workspace' : 'Sign in'} <ArrowRight size={16} /></>
            )}
          </button>
        </form>
      )}
    </div>
  )
}
