'use client'

import { type FormEvent, useState } from 'react'
import { ArrowRight, Check, CircleAlert, CircleCheck, Copy, GitPullRequest, LoaderCircle, Save, Sparkles } from 'lucide-react'
import type { SeoAiReview, SeoContentDraftView, SeoFinding } from '@/lib/db/schema'

type Props = {
  scanId: string
  findings: SeoFinding[]
  initialReview: SeoAiReview | null
  initialContentDrafts: SeoContentDraftView[]
  onReviewChange: (review: SeoAiReview) => void
  onContentDraftsChange: (drafts: SeoContentDraftView[]) => void
}

export function SeoReviewPanel({ scanId, findings, initialReview, initialContentDrafts, onReviewChange, onContentDraftsChange }: Props) {
  const [review, setReview] = useState(initialReview)
  const [contentDrafts, setContentDrafts] = useState(initialContentDrafts)
  const [contentBusyId, setContentBusyId] = useState<string | null>(null)
  const [contentMessage, setContentMessage] = useState('')
  const [pullRequestDraftId, setPullRequestDraftId] = useState<string | null>(null)
  const [repositoryOwner, setRepositoryOwner] = useState('')
  const [repositoryName, setRepositoryName] = useState('')
  const [baseBranch, setBaseBranch] = useState('main')
  const [pullRequestBusyId, setPullRequestBusyId] = useState<string | null>(null)
  const [pullRequestUrl, setPullRequestUrl] = useState('')
  const [pullRequestAuthorizationUrl, setPullRequestAuthorizationUrl] = useState('')
  const [pullRequestError, setPullRequestError] = useState('')
  const [pullRequestConfirmed, setPullRequestConfirmed] = useState(false)
  const [pending, setPending] = useState(false)
  const [savingAction, setSavingAction] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function generateReview() {
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/seo-reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scanId }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The review could not be generated.')
      setReview(result.review)
      onReviewChange(result.review)
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'The review could not be generated.')
    } finally {
      setPending(false)
    }
  }

  async function checkReviewStatus() {
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/seo-reviews?scanId=${encodeURIComponent(scanId)}`)
      const result = await response.json()
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The review status could not be checked.')
      setReview(result.review)
      if (result.review) onReviewChange(result.review)
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'The review status could not be checked.')
    } finally {
      setPending(false)
    }
  }

  function syncContentDrafts(nextDrafts: SeoContentDraftView[]) {
    setContentDrafts(nextDrafts)
    onContentDraftsChange(nextDrafts)
  }

  async function generatePageCopy(finding: SeoFinding) {
    setContentBusyId(finding.id)
    setContentMessage('')
    try {
      const response = await fetch('/api/seo-content', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scanId, findingId: finding.id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The content could not be generated.')
      syncContentDrafts([result.draft, ...contentDrafts.filter((draft) => draft.findingId !== finding.id)])
    } catch (draftError) {
      setContentMessage(draftError instanceof Error ? draftError.message : 'The content could not be generated.')
    } finally {
      setContentBusyId(null)
    }
  }

  function editDraft(id: string, field: 'seoTitle' | 'metaDescription' | 'h1' | 'intro', value: string) {
    setContentDrafts((drafts) => drafts.map((draft) => draft.id === id ? { ...draft, [field]: value, status: 'draft' } : draft))
  }

  async function saveContentDraft(draft: SeoContentDraftView, status?: 'draft' | 'approved') {
    setContentBusyId(draft.id)
    setContentMessage('')
    try {
      const response = await fetch('/api/seo-content', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: draft.id, seoTitle: draft.seoTitle, metaDescription: draft.metaDescription, h1: draft.h1, intro: draft.intro, status: status ?? draft.status }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The content could not be saved.')
      syncContentDrafts(contentDrafts.map((item) => item.id === draft.id ? result.draft : item))
      setContentMessage(status === 'approved' ? 'Content approved in your workspace. It has not been published to the website.' : 'Draft saved.')
    } catch (draftError) {
      setContentMessage(draftError instanceof Error ? draftError.message : 'The content could not be saved.')
    } finally {
      setContentBusyId(null)
    }
  }

  async function copyContent(draft: SeoContentDraftView) {
    try {
      await navigator.clipboard.writeText(`${draft.seoTitle}\n\nMeta description: ${draft.metaDescription}\n\nH1: ${draft.h1}\n\n${draft.intro}`)
      setContentMessage('Content copied.')
    } catch {
      setContentMessage('Clipboard access is unavailable in this browser.')
    }
  }

  async function createPullRequest(event: FormEvent<HTMLFormElement>, draft: SeoContentDraftView) {
    event.preventDefault()
    setPullRequestBusyId(draft.id)
    setPullRequestError('')
    setPullRequestUrl('')
    setPullRequestAuthorizationUrl('')
    try {
      const response = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ draftId: draft.id, repositoryOwner, repositoryName, baseBranch, confirmed: pullRequestConfirmed }),
      })
      const result = await response.json()
      if (typeof result.authorizationUrl === 'string') {
        setPullRequestAuthorizationUrl(result.authorizationUrl)
        setPullRequestError(typeof result.error === 'string' ? result.error : 'Authorize GitHub, then retry the pull request.')
        return
      }
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The pull request could not be created.')
      setPullRequestUrl(result.pullRequest.url)
      setPullRequestDraftId(null)
      setPullRequestConfirmed(false)
    } catch (requestError) {
      setPullRequestError(requestError instanceof Error ? requestError.message : 'The pull request could not be created.')
    } finally {
      setPullRequestBusyId(null)
    }
  }

  async function toggleAction(actionId: string, completed: boolean) {
    if (!review || savingAction) return
    setSavingAction(actionId)
    setError('')
    try {
      const response = await fetch('/api/seo-reviews', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reviewId: review.id, actionId, completed }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The action could not be updated.')
      setReview(result.review)
      onReviewChange(result.review)
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'The action could not be updated.')
    } finally {
      setSavingAction(null)
    }
  }

  const actionCount = review?.stages.reduce((count, stage) => count + stage.actions.length, 0) ?? 0
  const completedCount = review?.stages.reduce((count, stage) => count + stage.actions.filter((action) => action.completed).length, 0) ?? 0

  return (
    <section className="seo-review" aria-labelledby="seo-review-title">
      <div className="seo-review-heading">
        <div>
          <span className="panel-kicker">EVIDENCE-BASED NEXT STEPS</span>
          <h3 id="seo-review-title">AI action plan</h3>
          <p>Four stages grounded in this scan. Review each suggestion before changing your site.</p>
        </div>
        {review?.status === 'completed' && actionCount > 0 && <span className="seo-review-progress">{completedCount} of {actionCount} complete</span>}
      </div>

      {!review || review.status !== 'completed' ? (
        <div className="seo-review-empty">
          <div className="seo-review-empty-copy">
            <Sparkles size={18} aria-hidden="true" />
            <span>{review?.status === 'generating' ? 'Your scan findings are being shaped into a practical plan.' : 'Generate a practical plan from this scan’s real findings.'}</span>
          </div>
          <button className="button button-lime" type="button" onClick={review?.status === 'generating' ? checkReviewStatus : generateReview} disabled={pending}>
            {pending ? <><LoaderCircle className="spin" size={15} /> {review?.status === 'generating' ? 'Checking status' : 'Building plan'}</> : review?.status === 'generating' ? <>Check status <ArrowRight size={15} /></> : review?.status === 'failed' ? <>Try again <ArrowRight size={15} /></> : <>Generate 4-stage plan <ArrowRight size={15} /> </>}
          </button>
        </div>
      ) : (
        <div className="seo-review-stages">
          {review.stages.map((stage, index) => (
            <article className="seo-review-stage" key={stage.id}>
              <div className="seo-review-stage-heading">
                <span className="seo-review-stage-number">0{index + 1}</span>
                <div><h4>{stage.title}</h4><span className={`seo-review-priority priority-${stage.priority}`}>{stage.priority === 'now' ? 'START HERE' : stage.priority.toUpperCase()}</span></div>
              </div>
              <p className="seo-review-summary">{stage.summary}</p>
              <div className="seo-review-actions">
                {stage.actions.map((action) => (
                  <article className={`seo-review-action${action.completed ? ' action-complete' : ''}`} key={action.id}>
                    <button
                      className="seo-review-toggle"
                      type="button"
                      aria-pressed={action.completed}
                      aria-label={`${action.completed ? 'Mark incomplete' : 'Mark complete'}: ${action.title}`}
                      disabled={savingAction !== null}
                      onClick={() => toggleAction(action.id, !action.completed)}
                    >
                      {action.completed ? <Check size={13} /> : <span />}
                    </button>
                    <div className="seo-review-action-copy">
                      <h5>{action.title}</h5>
                      <p>{action.detail}</p>
                      <small><b>Expected outcome</b> {action.expectedOutcome}</small>
                      {action.findingIds.length > 0 && (
                        <div className="seo-review-evidence" aria-label="Linked scan findings">
                          {action.findingIds.map((findingId) => {
                            const finding = findings.find((item) => item.id === findingId)
                            return finding ? <span key={findingId}>{finding.title}</span> : null
                          })}
                        </div>
                      )}
                    </div>
                    {savingAction === action.id && <LoaderCircle className="spin seo-review-saving" size={14} aria-label="Saving progress" />}
                  </article>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
      <div className="seo-content-workbench">
        <div className="seo-content-heading">
          <div><span className="panel-kicker">EDITABLE CONTENT</span><h3>Page content drafts</h3><p>Generate copy from a specific scan finding, then edit and save it here. Approval keeps it in your workspace; it does not change your live site.</p></div>
          <span className="seo-content-count">{contentDrafts.length} saved</span>
        </div>
        <div className="seo-content-finding-list">
          {findings.filter((finding) => finding.category === 'on-page').map((finding) => {
            const draft = contentDrafts.find((item) => item.findingId === finding.id)
            return <article className="seo-content-finding" key={finding.id}>
              <div className="seo-content-finding-copy"><b>{finding.title}</b><span>{finding.url}</span></div>
              {draft ? <div className="seo-content-editor">
                <label>SEO title<textarea rows={2} maxLength={180} value={draft.seoTitle} onChange={(event) => editDraft(draft.id, 'seoTitle', event.target.value)} /></label>
                <label>Meta description<textarea rows={3} maxLength={400} value={draft.metaDescription} onChange={(event) => editDraft(draft.id, 'metaDescription', event.target.value)} /></label>
                <label>Page heading (H1)<textarea rows={2} maxLength={180} value={draft.h1} onChange={(event) => editDraft(draft.id, 'h1', event.target.value)} /></label>
                <label>Introduction<textarea rows={4} maxLength={1500} value={draft.intro} onChange={(event) => editDraft(draft.id, 'intro', event.target.value)} /></label>
                <div className="seo-content-actions">
                  <span className={`seo-content-status status-${draft.status}`}>{draft.status === 'approved' ? 'Approved in workspace' : 'Draft'}</span>
                  <button className="seo-content-secondary" type="button" onClick={() => copyContent(draft)}><Copy size={13} /> Copy</button>
                  <button className="seo-content-secondary" type="button" disabled={contentBusyId !== null} onClick={() => saveContentDraft(draft)}><Save size={13} /> Save edits</button>
                  {draft.status !== 'approved' && <button className="seo-content-approve" type="button" disabled={contentBusyId !== null} onClick={() => saveContentDraft(draft, 'approved')}>{contentBusyId === draft.id ? <LoaderCircle size={13} className="spin" /> : <Check size={13} />} Approve</button>}
                </div>
                {draft.status === 'approved' && <div className="seo-content-pr">
                  <p>Approved drafts can be packaged in a GitHub pull request for review. The PR adds a proposal JSON file only; it does not edit your site source or publish changes.</p>
                  {pullRequestDraftId === draft.id ? <form className="seo-content-pr-form" onSubmit={(event) => createPullRequest(event, draft)}>
                    <label>Repository owner<input value={repositoryOwner} onChange={(event) => setRepositoryOwner(event.target.value)} maxLength={100} pattern="[A-Za-z0-9_.-]+" autoComplete="off" required /></label>
                    <label>Repository name<input value={repositoryName} onChange={(event) => setRepositoryName(event.target.value)} maxLength={100} pattern="[A-Za-z0-9_.-]+" autoComplete="off" required /></label>
                    <label>Base branch<input value={baseBranch} onChange={(event) => setBaseBranch(event.target.value)} maxLength={200} required /></label>
                    <label className="seo-content-pr-confirm"><input type="checkbox" checked={pullRequestConfirmed} onChange={(event) => setPullRequestConfirmed(event.target.checked)} required /> I reviewed this proposal and understand it creates a branch and opens a pull request.</label>
                    <div className="seo-content-actions"><button className="seo-content-secondary" type="button" onClick={() => setPullRequestDraftId(null)}>Cancel</button><button className="seo-content-approve" type="submit" disabled={pullRequestBusyId !== null || !pullRequestConfirmed}>{pullRequestBusyId === draft.id ? <LoaderCircle size={13} className="spin" /> : <GitPullRequest size={13} />} Create pull request</button></div>
                  </form> : <button className="seo-content-secondary" type="button" onClick={() => { setPullRequestDraftId(draft.id); setPullRequestError(''); setPullRequestUrl(''); setPullRequestAuthorizationUrl('') }}><GitPullRequest size={13} /> Create reviewed PR</button>}
                  {pullRequestError && pullRequestDraftId === draft.id && <p className="seo-content-message" role="alert">{pullRequestError}</p>}
                  {pullRequestAuthorizationUrl && pullRequestDraftId === draft.id && <p className="seo-content-message" role="status"><a href={pullRequestAuthorizationUrl} target="_blank" rel="noreferrer">Authorize GitHub in a new tab</a>, then return here and submit again.</p>}
                  {pullRequestUrl && <p className="seo-content-message" role="status"><a href={pullRequestUrl} target="_blank" rel="noreferrer">Open created pull request</a></p>}
                </div>}
              </div> : <button className="seo-content-generate" type="button" disabled={contentBusyId !== null} onClick={() => generatePageCopy(finding)}>{contentBusyId === finding.id ? <LoaderCircle size={14} className="spin" /> : <Sparkles size={14} />} Generate copy</button>}
            </article>
          })}
          {!findings.some((finding) => finding.category === 'on-page') && <p className="seo-content-empty">This scan has no on-page findings to turn into content drafts.</p>}
        </div>
        {contentMessage && <p className="seo-content-message" role="status">{contentMessage}</p>}
      </div>
      {error && <p className="seo-review-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      {review?.status === 'completed' && completedCount === actionCount && actionCount > 0 && <p className="seo-review-finished"><CircleCheck size={15} /> All action items are marked complete. Re-run a live scan to check the changes.</p>}
    </section>
  )
}
