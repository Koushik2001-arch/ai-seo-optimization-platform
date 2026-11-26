'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type AuthFormProps = { mode: 'sign-in' | 'sign-up'; callbackURL?: string; googleEnabled?: boolean }

export function AuthForm({ mode, callbackURL = '/dashboard', googleEnabled = false }: AuthFormProps) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pendingAction, setPendingAction] = useState<'email' | 'google' | null>(null)
  const isSignUp = mode === 'sign-up'
  const isPending = pendingAction !== null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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
      if (result.error) throw new Error('Authentication failed')
      router.push(callbackURL)
      router.refresh()
    } catch {
      setError('We could not complete that request. Check your details and try again.')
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
      if (result.error) throw new Error('Google authentication failed')
    } catch {
      setError('We could not complete Google sign-in. Please try again.')
      setPendingAction(null)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {googleEnabled && (
        <>
          <button className="auth-google" type="button" onClick={handleGoogleSignIn} disabled={isPending}>
            {pendingAction === 'google' ? <><LoaderCircle size={16} className="spin" /> Connecting to Google…</> : 'Continue with Google'}
          </button>
          <div className="auth-divider" aria-hidden="true">or use email</div>
        </>
      )}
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
        {pendingAction === 'email' ? <><LoaderCircle size={16} className="spin" /> {isSignUp ? 'Creating your workspace…' : 'Signing in…'}</> : <>{isSignUp ? 'Create workspace' : 'Sign in'} <ArrowRight size={16} /></>}
      </button>
    </form>
  )
}
