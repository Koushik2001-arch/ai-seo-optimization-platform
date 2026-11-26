'use client'

import { useState } from 'react'
import { Check, Copy, Link2, LoaderCircle, RefreshCw, Trash2 } from 'lucide-react'

type Props = { scanId: string; initialExpiresAt: string | null; onShareChange: (expiresAt: string | null) => void }

function readableDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
}

export function ShareReportControl({ scanId, initialExpiresAt, onShareChange }: Props) {
  const [expiresAt, setExpiresAt] = useState(initialExpiresAt)
  const [shareUrl, setShareUrl] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function createShareLink() {
    setPending(true)
    setNotice('')
    setError('')
    try {
      const response = await fetch(`/api/seo-scans/${encodeURIComponent(scanId)}/share`, { method: 'POST' })
      const result = await response.json() as { path?: string; expiresAt?: string; error?: string }
      if (!response.ok || !result.path || !result.expiresAt) throw new Error(result.error || 'A share link could not be created.')
      const nextUrl = new URL(result.path, window.location.origin).toString()
      setShareUrl(nextUrl)
      setExpiresAt(result.expiresAt)
      onShareChange(result.expiresAt)
      try {
        await navigator.clipboard.writeText(nextUrl)
        setNotice('Link created and copied. Anyone with it can view this report until it expires.')
      } catch {
        setNotice('Link created. Copy it from the field below; anyone with it can view this report until it expires.')
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'A share link could not be created.')
    } finally {
      setPending(false)
    }
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setNotice('Link copied to clipboard.')
      setError('')
    } catch {
      setError('Clipboard access is unavailable. Select and copy the link from the field.')
    }
  }

  async function revokeShareLink() {
    setPending(true)
    setNotice('')
    setError('')
    try {
      const response = await fetch(`/api/seo-scans/${encodeURIComponent(scanId)}/share`, { method: 'DELETE' })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'The share link could not be revoked.')
      setExpiresAt(null)
      setShareUrl('')
      onShareChange(null)
      setNotice('The share link has been revoked.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The share link could not be revoked.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="share-report-control">
      {expiresAt && <p className="share-report-status"><span><Check aria-hidden="true" /> Active until {readableDate(expiresAt)}</span>{!shareUrl && <span>Creating a new link replaces this one.</span>}</p>}
      {shareUrl ? (
        <div className="share-report-link-row">
          <label className="sr-only" htmlFor={`share-url-${scanId}`}>Shareable report link</label>
          <input id={`share-url-${scanId}`} className="share-report-link-input" type="url" value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
          <button className="report-print-button" type="button" onClick={copyShareLink} disabled={pending}><Copy aria-hidden="true" /> Copy link</button>
          <button className="report-print-button share-report-danger" type="button" onClick={revokeShareLink} disabled={pending}>{pending ? <LoaderCircle className="share-report-spinner" aria-hidden="true" /> : <Trash2 aria-hidden="true" />} Revoke</button>
        </div>
      ) : (
        <div className="share-report-actions">
          <button className="report-print-button" type="button" onClick={createShareLink} disabled={pending}>
            {pending ? <LoaderCircle className="share-report-spinner" aria-hidden="true" /> : expiresAt ? <RefreshCw aria-hidden="true" /> : <Link2 aria-hidden="true" />}
            {pending ? 'Working…' : expiresAt ? 'Replace link' : 'Share report'}
          </button>
          {expiresAt && <button className="report-print-button share-report-danger" type="button" onClick={revokeShareLink} disabled={pending}><Trash2 aria-hidden="true" /> Revoke link</button>}
        </div>
      )}
      {notice && <p className="share-report-feedback" role="status">{notice}</p>}
      {error && <p className="share-report-feedback share-report-error" role="alert">{error}</p>}
    </div>
  )
}
