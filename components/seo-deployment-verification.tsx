'use client'

import { type FormEvent, useState } from 'react'
import { GitPullRequest, LoaderCircle, RotateCcw } from 'lucide-react'
import type { SeoContentDraftView } from '@/lib/db/schema'

type PullRequestView = {
  id: string
  url: string
  number: number
  branch: string
  filePath: string
  repositoryOwner: string
  repositoryName: string
  baseBranch: string
}

type VerificationView = {
  id: string
  deploymentUrl: string
  baselineScore: number
  score: number
  scoreDelta: number
  pagesScanned: number
  status: 'improved' | 'unchanged' | 'regressed'
  rollbackAt: string | null
  rollbackReason: string | null
  rollbackReference: string | null
  createdAt: string
  partial?: boolean
}

function getDefaultDeploymentUrl(value: string) {
  try {
    return new URL(value).origin
  } catch {
    return ''
  }
}

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  const payload: unknown = await response.json().catch(() => null)
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload) ? payload as Record<string, unknown> : {}
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function SeoDeploymentVerification({ draft }: { draft: SeoContentDraftView }) {
  const [pullRequest, setPullRequest] = useState<PullRequestView | null>(null)
  const [verifications, setVerifications] = useState<VerificationView[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadBusy, setLoadBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [repositoryOwner, setRepositoryOwner] = useState('')
  const [repositoryName, setRepositoryName] = useState('')
  const [baseBranch, setBaseBranch] = useState('main')
  const [confirmed, setConfirmed] = useState(false)
  const [createBusy, setCreateBusy] = useState(false)
  const [error, setError] = useState('')
  const [authorizationUrl, setAuthorizationUrl] = useState('')
  const [deploymentUrl, setDeploymentUrl] = useState(() => getDefaultDeploymentUrl(draft.url))
  const [verificationBusy, setVerificationBusy] = useState(false)
  const [verificationError, setVerificationError] = useState('')
  const [verificationAuthorizationUrl, setVerificationAuthorizationUrl] = useState('')
  const [rollbackId, setRollbackId] = useState<string | null>(null)
  const [rollbackReason, setRollbackReason] = useState('')
  const [rollbackReference, setRollbackReference] = useState('')
  const [rollbackConfirmed, setRollbackConfirmed] = useState(false)
  const [rollbackBusy, setRollbackBusy] = useState(false)
  const [rollbackMessage, setRollbackMessage] = useState('')

  async function loadPullRequest() {
    setLoadBusy(true)
    setError('')
    setAuthorizationUrl('')
    try {
      const response = await fetch(`/api/github/pull-requests?draftId=${encodeURIComponent(draft.id)}`)
      const result = await readResponse(response)
      if (response.status === 404) {
        setPullRequest(null)
        setVerifications([])
        setLoaded(true)
        return
      }
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Pull request history could not be loaded.')
      if (typeof result.pullRequest !== 'object' || result.pullRequest === null || !Array.isArray(result.verifications)) {
        throw new Error('The saved pull request response was incomplete.')
      }
      setPullRequest(result.pullRequest as PullRequestView)
      setVerifications(result.verifications as VerificationView[])
      setLoaded(true)
      setError('')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Pull request history could not be loaded.')
    } finally {
      setLoadBusy(false)
    }
  }

  async function createPullRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreateBusy(true)
    setError('')
    setAuthorizationUrl('')
    try {
      const response = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ draftId: draft.id, repositoryOwner, repositoryName, baseBranch, confirmed }),
      })
      const result = await readResponse(response)
      if (typeof result.authorizationUrl === 'string') {
        setAuthorizationUrl(result.authorizationUrl)
        throw new Error(typeof result.error === 'string' ? result.error : 'Authorize GitHub, then retry the pull request.')
      }
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The pull request could not be created.')
      if (typeof result.pullRequest !== 'object' || result.pullRequest === null) throw new Error('GitHub returned incomplete pull request details.')
      setPullRequest(result.pullRequest as PullRequestView)
      setVerifications([])
      setLoaded(true)
      setCreateOpen(false)
      setConfirmed(false)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'The pull request could not be created.')
    } finally {
      setCreateBusy(false)
    }
  }

  async function verifyDeployment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pullRequest) return
    setVerificationBusy(true)
    setVerificationError('')
    setVerificationAuthorizationUrl('')
    try {
      const response = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'verify-deployment', pullRequestId: pullRequest.id, deploymentUrl }),
      })
      const result = await readResponse(response)
      if (typeof result.authorizationUrl === 'string') setVerificationAuthorizationUrl(result.authorizationUrl)
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The deployed site could not be verified.')
      if (typeof result.verification !== 'object' || result.verification === null) throw new Error('The scan completed without a verification record.')
      setVerifications((items) => [result.verification as VerificationView, ...items])
    } catch (verifyError) {
      setVerificationError(verifyError instanceof Error ? verifyError.message : 'The deployed site could not be verified.')
    } finally {
      setVerificationBusy(false)
    }
  }

  async function recordRollback(event: FormEvent<HTMLFormElement>, verificationId: string) {
    event.preventDefault()
    setRollbackBusy(true)
    setRollbackMessage('')
    try {
      const response = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'record-rollback', verificationId, reason: rollbackReason, rollbackReference, confirmed: rollbackConfirmed }),
      })
      const result = await readResponse(response)
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The rollback record could not be saved.')
      if (typeof result.verification !== 'object' || result.verification === null) throw new Error('The rollback record response was incomplete.')
      const updated = result.verification as VerificationView
      setVerifications((items) => items.map((item) => item.id === updated.id ? updated : item))
      setRollbackId(null)
      setRollbackReason('')
      setRollbackReference('')
      setRollbackConfirmed(false)
      setRollbackMessage('Manual rollback recorded. No site changes were made by Rank Riot.')
    } catch (rollbackError) {
      setRollbackMessage(rollbackError instanceof Error ? rollbackError.message : 'The rollback record could not be saved.')
    } finally {
      setRollbackBusy(false)
    }
  }

  return (
    <section className="seo-deployment-panel" aria-label="Reviewed pull request and deployment verification">
      <div className="seo-deployment-intro">
        <p>Package this approved proposal for review. After the PR is merged and deployed, rescan the same hostname to compare its score with the original scan.</p>
        <p className="seo-deployment-safety">Rank Riot does not merge, deploy, publish, or roll back your site. Rollback records document an action you already completed manually.</p>
      </div>

      {!pullRequest ? (
        <div className="seo-deployment-controls">
          <button className="seo-content-secondary" type="button" onClick={loadPullRequest} disabled={loadBusy || createBusy}>
            {loadBusy ? <LoaderCircle size={13} className="spin" /> : <GitPullRequest size={13} />}
            {loadBusy ? 'Loading saved PR' : 'Load saved PR'}
          </button>
          <button className="seo-content-approve" type="button" onClick={() => { setCreateOpen((open) => !open); setError(''); setAuthorizationUrl('') }} disabled={loadBusy || createBusy}>
            <GitPullRequest size={13} /> {createOpen ? 'Close PR form' : 'Create reviewed PR'}
          </button>
          {loaded && <span className="seo-deployment-hint">No saved PR found for this draft yet.</span>}
        </div>
      ) : (
        <div className="seo-deployment-pr">
          <div className="seo-deployment-pr-copy">
            <b>Pull request #{pullRequest.number}</b>
            <span>{pullRequest.repositoryOwner}/{pullRequest.repositoryName} · {pullRequest.baseBranch} ← {pullRequest.branch}</span>
          </div>
          <a className="seo-deployment-link" href={pullRequest.url} target="_blank" rel="noreferrer">Open PR</a>
        </div>
      )}

      {!pullRequest && createOpen && <form className="seo-content-pr-form" onSubmit={createPullRequest}>
        <label>Repository owner<input value={repositoryOwner} onChange={(event) => setRepositoryOwner(event.target.value)} maxLength={100} pattern="[A-Za-z0-9_.-]+" autoComplete="off" required /></label>
        <label>Repository name<input value={repositoryName} onChange={(event) => setRepositoryName(event.target.value)} maxLength={100} pattern="[A-Za-z0-9_.-]+" autoComplete="off" required /></label>
        <label>Base branch<input value={baseBranch} onChange={(event) => setBaseBranch(event.target.value)} maxLength={200} required /></label>
        <label className="seo-content-pr-confirm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required /> I reviewed this proposal and understand it creates a branch and opens a pull request.</label>
        <div className="seo-content-actions"><button className="seo-content-approve" type="submit" disabled={createBusy || !confirmed}>{createBusy ? <LoaderCircle size={13} className="spin" /> : <GitPullRequest size={13} />} Create pull request</button></div>
      </form>}

      {error && <p className="seo-content-message" role="alert">{error}</p>}
      {authorizationUrl && <p className="seo-content-message" role="status"><a href={authorizationUrl} target="_blank" rel="noreferrer">Authorize GitHub in a new tab</a>, then return and retry.</p>}

      {pullRequest && <>
        <form className="seo-deployment-scan-form" onSubmit={verifyDeployment}>
          <label>Live deployment URL<input type="url" value={deploymentUrl} onChange={(event) => setDeploymentUrl(event.target.value)} maxLength={2048} autoComplete="url" placeholder="https://example.com" required /></label>
          <button className="seo-content-approve" type="submit" disabled={verificationBusy}>{verificationBusy ? <><LoaderCircle size={13} className="spin" /> Scanning deployed site</> : 'Run post-deploy scan'}</button>
        </form>
        <p className="seo-deployment-hint">The URL must use HTTPS and the exact hostname from the original scan. Scans respect robots.txt and the existing per-user rate limit.</p>
        {verificationError && <p className="seo-content-message" role="alert">{verificationError}</p>}
        {verificationAuthorizationUrl && <p className="seo-content-message" role="status"><a href={verificationAuthorizationUrl} target="_blank" rel="noreferrer">Authorize GitHub in a new tab</a>, then return and retry.</p>}
        {verifications.length > 0 && <div className="seo-deployment-history" aria-label="Post-deployment verification history">
          <h4>Deployment verification history <span>{verifications.length}</span></h4>
          {verifications.map((verification) => (
            <article className={`seo-deployment-result result-${verification.status}`} key={verification.id}>
              <div className="seo-deployment-result-heading">
                <div><span className={`seo-deployment-status status-${verification.status}`}>{verification.status}</span><time dateTime={verification.createdAt}>{formatDate(verification.createdAt)}</time></div>
                <strong>{verification.scoreDelta > 0 ? '+' : ''}{verification.scoreDelta} points</strong>
              </div>
              <p>Score {verification.baselineScore} → {verification.score} · {verification.pagesScanned} pages scanned</p>
              {verification.partial && <p className="seo-deployment-partial">Partial scan: interpret the score against the pages scanned, not as a complete site audit.</p>}
              {verification.rollbackAt ? (
                <div className="seo-deployment-rollback-record">
                  <b><RotateCcw size={12} /> Manual rollback recorded</b>
                  <span>{verification.rollbackReason}</span>
                  {verification.rollbackReference && <a href={verification.rollbackReference} target="_blank" rel="noreferrer">Open rollback reference</a>}
                  <time dateTime={verification.rollbackAt}>{formatDate(verification.rollbackAt)}</time>
                </div>
              ) : (
                <div className="seo-deployment-rollback-actions">
                  <button className="seo-content-secondary" type="button" onClick={() => { setRollbackId(rollbackId === verification.id ? null : verification.id); setRollbackMessage(''); setRollbackConfirmed(false) }}>Record completed rollback</button>
                  {rollbackId === verification.id && <form className="seo-deployment-rollback-form" onSubmit={(event) => recordRollback(event, verification.id)}>
                    <label>Reason for rollback<textarea value={rollbackReason} onChange={(event) => setRollbackReason(event.target.value)} minLength={5} maxLength={1000} rows={2} required /></label>
                    <label>Rollback reference (optional)<input type="url" value={rollbackReference} onChange={(event) => setRollbackReference(event.target.value)} maxLength={2048} placeholder="https://…" /></label>
                    <label className="seo-content-pr-confirm"><input type="checkbox" checked={rollbackConfirmed} onChange={(event) => setRollbackConfirmed(event.target.checked)} required /> I have already rolled back this deployment manually.</label>
                    <div className="seo-content-actions"><button className="seo-content-secondary" type="button" onClick={() => setRollbackId(null)}>Cancel</button><button className="seo-content-approve" type="submit" disabled={rollbackBusy || !rollbackConfirmed}>{rollbackBusy ? <LoaderCircle size={13} className="spin" /> : <RotateCcw size={13} />} Save rollback record</button></div>
                  </form>}
                </div>
              )}
            </article>
          ))}
        </div>}
      </>}
      {rollbackMessage && <p className="seo-content-message" role="status">{rollbackMessage}</p>}
    </section>
  )
}
