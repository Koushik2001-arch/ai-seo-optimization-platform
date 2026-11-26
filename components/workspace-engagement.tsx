'use client'

import { useState, type FormEvent } from 'react'
import { Check, MessageSquare, Paintbrush, Plus, Send } from 'lucide-react'

type Role = 'owner' | 'admin' | 'editor' | 'viewer'
type ApprovalRequest = {
  id: string
  title: string
  description: string
  status: 'pending' | 'approved' | 'changes_requested'
  decisionNote: string | null
  createdAt: string
  createdByName: string | null
}
type WorkspaceComment = { id: string; requestId: string; body: string; createdAt: string; authorName: string | null }
type Branding = { brandName: string; logoUrl: string | null; brandColor: string; updatedAt: string | null }
type Props = {
  workspaceId: string
  role: Role
  requests: ApprovalRequest[]
  comments: WorkspaceComment[]
  branding: Branding
  pending: boolean
  onAction: (action: string, values: Record<string, unknown>) => Promise<boolean>
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function statusLabel(status: ApprovalRequest['status']) {
  if (status === 'changes_requested') return 'Changes requested'
  return status[0].toUpperCase() + status.slice(1)
}

export function WorkspaceEngagement({ workspaceId, role, requests, comments, branding, pending, onAction }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [brandName, setBrandName] = useState(branding.brandName)
  const [logoUrl, setLogoUrl] = useState(branding.logoUrl ?? '')
  const [brandColor, setBrandColor] = useState(branding.brandColor)
  const canManage = role === 'owner' || role === 'admin'
  const canSubmit = role !== 'viewer'

  async function createRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saved = await onAction('create-request', { workspaceId, title, description })
    if (saved) {
      setTitle('')
      setDescription('')
    }
  }

  async function addComment(event: FormEvent<HTMLFormElement>, requestId: string) {
    event.preventDefault()
    const body = commentDrafts[requestId] ?? ''
    if (!body.trim()) return
    const saved = await onAction('add-comment', { workspaceId, requestId, body })
    if (saved) setCommentDrafts((drafts) => ({ ...drafts, [requestId]: '' }))
  }

  async function saveBranding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onAction('save-branding', { workspaceId, brandName, logoUrl, brandColor })
  }

  return (
    <>
      <section className="workspace-review-section" id="team-reviews" aria-labelledby="team-reviews-title">
        <div className="team-audit-heading">
          <div><span className="panel-kicker">CLIENT APPROVALS</span><h3 id="team-reviews-title">Review requests</h3></div>
          <span className="workspace-count">{requests.length} requests</span>
        </div>
        <p className="workspace-review-intro">Collect feedback and decisions in one shared place. Owners and admins can approve work or request changes.</p>

        {canSubmit && <form className="workspace-review-form" onSubmit={createRequest}>
          <label className="team-field" htmlFor="approval-title"><span>What needs review?</span><input id="approval-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} minLength={2} required placeholder="e.g. Homepage SEO recommendations" /></label>
          <label className="team-field" htmlFor="approval-description"><span>Context <small>(optional)</small></span><textarea id="approval-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} placeholder="Add details or a link to the work." /></label>
          <button className="button button-dark" type="submit" disabled={pending || title.trim().length < 2}><Plus size={15} /> Submit for review</button>
        </form>}

        <div className="workspace-review-list">
          {requests.length === 0 && <div className="team-empty">No review requests yet. Submit work above to start a shared approval thread.</div>}
          {requests.map((request) => {
            const thread = comments.filter((comment) => comment.requestId === request.id)
            return <article className="workspace-review-card" key={request.id}>
              <div className="workspace-review-card-heading">
                <div><h4>{request.title}</h4><small>Submitted by {request.createdByName ?? 'a former member'} · {formatDate(request.createdAt)}</small></div>
                <span className={`workspace-review-status workspace-review-status-${request.status}`}>{statusLabel(request.status)}</span>
              </div>
              {request.description && <p className="workspace-review-description">{request.description}</p>}
              {request.decisionNote && <p className="workspace-decision-note"><strong>Decision note</strong>{request.decisionNote}</p>}

              <div className="workspace-comment-list" aria-label={`Comments on ${request.title}`}>
                {thread.map((comment) => <div className="workspace-comment" key={comment.id}><span className="workspace-comment-avatar" aria-hidden="true">{comment.authorName?.slice(0, 1).toUpperCase() ?? '?'}</span><div><strong>{comment.authorName ?? 'A former member'}</strong><p>{comment.body}</p><small>{formatDate(comment.createdAt)}</small></div></div>)}
              </div>

              <div className="workspace-review-actions">
                {request.status === 'pending' && canManage && <div className="workspace-decision-controls"><label className="sr-only" htmlFor={`decision-note-${request.id}`}>Decision note for {request.title}</label><input id={`decision-note-${request.id}`} value={decisionNotes[request.id] ?? ''} onChange={(event) => setDecisionNotes((notes) => ({ ...notes, [request.id]: event.target.value }))} maxLength={1000} placeholder="Optional note for the client" /><button className="button button-lime" type="button" disabled={pending} onClick={async () => { const saved = await onAction('decide-request', { workspaceId, requestId: request.id, status: 'approved', decisionNote: decisionNotes[request.id] ?? '' }); if (saved) setDecisionNotes((notes) => ({ ...notes, [request.id]: '' })) }}><Check size={14} /> Approve</button><button className="button button-outline" type="button" disabled={pending} onClick={async () => { const saved = await onAction('decide-request', { workspaceId, requestId: request.id, status: 'changes_requested', decisionNote: decisionNotes[request.id] ?? '' }); if (saved) setDecisionNotes((notes) => ({ ...notes, [request.id]: '' })) }}>Request changes</button></div>}
                <form className="workspace-comment-form" onSubmit={(event) => void addComment(event, request.id)}>
                  <label className="sr-only" htmlFor={`comment-${request.id}`}>Add a comment to {request.title}</label><input id={`comment-${request.id}`} value={commentDrafts[request.id] ?? ''} onChange={(event) => setCommentDrafts((drafts) => ({ ...drafts, [request.id]: event.target.value }))} maxLength={2000} placeholder="Write a comment" />
                  <button type="submit" className="button button-dark" disabled={pending || !(commentDrafts[request.id] ?? '').trim()}><Send size={14} /> Comment</button>
                </form>
              </div>
            </article>
          })}
        </div>
      </section>

      <section className="workspace-branding-section" id="agency-branding" aria-labelledby="agency-branding-title">
        <div className="team-audit-heading"><div><span className="panel-kicker">AGENCY IDENTITY</span><h3 id="agency-branding-title">Workspace branding</h3></div><Paintbrush size={17} aria-hidden="true" /></div>
        <p className="workspace-review-intro">Set the name, logo, and accent color your team uses for client-facing workspace reviews.</p>
        <form className="workspace-branding-form" onSubmit={saveBranding}>
          <label className="team-field" htmlFor="brand-name"><span>Agency or brand name</span><input id="brand-name" value={brandName} onChange={(event) => setBrandName(event.target.value)} maxLength={80} disabled={!canManage} placeholder="Your agency" /></label>
          <label className="team-field" htmlFor="brand-logo"><span>Logo URL <small>(HTTPS)</small></span><input id="brand-logo" type="url" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} maxLength={2048} disabled={!canManage} placeholder="https://example.com/logo.png" /></label>
          <label className="team-field workspace-color-field" htmlFor="brand-color"><span>Brand color</span><span className="workspace-color-control"><input id="brand-color" type="color" value={/^#[0-9A-Fa-f]{6}$/.test(brandColor) ? brandColor : '#C8FF36'} onChange={(event) => setBrandColor(event.target.value)} disabled={!canManage} /><code>{brandColor}</code></span></label>
          {canManage && <button className="button button-dark" type="submit" disabled={pending}><Paintbrush size={15} /> Save branding</button>}
        </form>
        <div className="workspace-brand-preview" style={{ borderColor: brandColor }}>
          {logoUrl && <img src={logoUrl} alt={`${brandName || 'Agency'} logo preview`} />}
          <div><small>CLIENT REVIEW PREVIEW</small><strong>{brandName || 'Your agency'}</strong><span style={{ backgroundColor: brandColor }} /></div>
        </div>
        {!canManage && <p className="workspace-review-intro">Only workspace owners and admins can edit branding.</p>}
        <p className="workspace-branding-help"><MessageSquare size={14} /> Review decisions and comments are saved to this workspace.</p>
      </section>
    </>
  )
}
