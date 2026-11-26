'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, LoaderCircle, Trash2 } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export function AccountDeletionPanel({ email }: { email: string }) {
  const router = useRouter()
  const [confirmation, setConfirmation] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (confirmation !== 'DELETE') return

    setPending(true)
    setError('')
    try {
      const result = await authClient.deleteUser({ password: password || undefined })
      if (result.error) {
        setError('Account deletion could not be completed. Enter your current password, or sign in again and retry. If the problem continues, contact support.')
        return
      }
      router.replace('/?accountDeleted=1')
      router.refresh()
    } catch {
      setError('Account deletion could not be completed. Enter your current password, or sign in again and retry. If the problem continues, contact support.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="account-danger-zone" aria-labelledby="account-delete-title">
      <div className="account-danger-heading">
        <div className="account-danger-icon"><AlertTriangle size={18} aria-hidden="true" /></div>
        <div>
          <span className="panel-kicker">PERMANENT ACTION</span>
          <h3 id="account-delete-title">Delete account and workspace data</h3>
        </div>
      </div>
      <p>This permanently removes your saved sites, scans, reports, schedules, alerts, campaign briefs, connected-account tokens, and private creative files for <strong>{email}</strong>.</p>
      <p>GitHub pull requests already created, data held by connected providers, and backups are not removed automatically. This action cannot be undone.</p>
      <form className="account-delete-form" onSubmit={deleteAccount}>
        <label htmlFor="account-delete-confirmation">Type DELETE to confirm</label>
        <input
          id="account-delete-confirmation"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoComplete="off"
          required
          disabled={pending}
        />
        <label htmlFor="account-delete-password">Current password <span>Optional for recently authenticated accounts without a password.</span></label>
        <input
          id="account-delete-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          disabled={pending}
        />
        {error && <p className="account-delete-error" role="alert">{error}</p>}
        <button className="account-delete-button" type="submit" disabled={pending || confirmation !== 'DELETE'}>
          {pending ? <><LoaderCircle className="spin" size={15} /> Deleting account</> : <><Trash2 size={15} /> Permanently delete account</>}
        </button>
      </form>
    </section>
  )
}
