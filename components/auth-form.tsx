'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type AuthFormProps = { mode: 'sign-in' | 'sign-up'; callbackURL?: string }

export function AuthForm({ mode, callbackURL = '/dashboard' }: AuthFormProps) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password, callbackURL })
        : await authClient.signIn.email({ email: email.trim(), password, callbackURL })
      if (result.error) throw new Error('We could not verify those details. Check them and try again.')
      router.push(callbackURL)
      router.refresh()
    } catch {
      setError('We could not complete that request. Check your details and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {isSignUp && (
        <label>
          Your name
          <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
        </label>
      )}
      <label>
        Email address
        <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
      </label>
      <label>
        Password
        <input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={128} />
      </label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="button button-dark auth-submit" type="submit" disabled={pending}>
        {pending ? <><LoaderCircle size={16} className="spin" /> {isSignUp ? 'Creating your workspace…' : 'Signing in…'}</> : <>{isSignUp ? 'Create workspace' : 'Sign in'} <ArrowRight size={16} /></>}
      </button>
    </form>
  )
}
