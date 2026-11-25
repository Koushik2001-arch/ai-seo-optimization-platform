'use client'

import { useState } from 'react'
import { ArrowRight, Check, CircleAlert, CircleCheck, LoaderCircle, Sparkles } from 'lucide-react'
import type { SeoAiReview, SeoFinding } from '@/lib/db/schema'

type Props = {
  scanId: string
  findings: SeoFinding[]
  initialReview: SeoAiReview | null
  onReviewChange: (review: SeoAiReview) => void
}

export function SeoReviewPanel({ scanId, findings, initialReview, onReviewChange }: Props) {
  const [review, setReview] = useState(initialReview)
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
      {error && <p className="seo-review-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      {review?.status === 'completed' && completedCount === actionCount && actionCount > 0 && <p className="seo-review-finished"><CircleCheck size={15} /> All action items are marked complete. Re-run a live scan to check the changes.</p>}
    </section>
  )
}
