'use client'

import { FormEvent, useState } from 'react'
import { ArrowUpRight, CircleAlert, CircleCheck, ExternalLink, LoaderCircle, Megaphone, Plus, Trash2 } from 'lucide-react'
import { createAdsCampaignDraft, deleteAdsCampaignDraft } from '@/app/dashboard/actions'
import type { AdsCampaignDraftView, AdsCampaignObjective, AdsCampaignPlatform } from '@/lib/db/schema'

const objectiveLabels: Record<AdsCampaignObjective, string> = {
  awareness: 'Brand awareness',
  traffic: 'Website traffic',
  leads: 'Lead generation',
  sales: 'Sales',
}

function formatBudget(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}

function formatCreatedAt(value: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value))
}

export function AdsCampaignPlanner({ initialDrafts }: { initialDrafts: AdsCampaignDraftView[] }) {
  const [drafts, setDrafts] = useState(initialDrafts)
  const [platform, setPlatform] = useState<AdsCampaignPlatform>('meta')
  const [campaignName, setCampaignName] = useState('')
  const [objective, setObjective] = useState<AdsCampaignObjective>('traffic')
  const [destinationUrl, setDestinationUrl] = useState('')
  const [dailyBudget, setDailyBudget] = useState('')
  const [pending, setPending] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setStatusMessage('')
    setPending(true)
    const budget = Number(dailyBudget)
    if (!Number.isFinite(budget) || budget <= 0 || budget > 100_000) {
      setError('Set a daily planning budget between $0.01 and $100,000.')
      setPending(false)
      return
    }

    try {
      const result = await createAdsCampaignDraft({
        platform,
        campaignName,
        objective,
        destinationUrl,
        dailyBudgetCents: Math.round(budget * 100),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDrafts((current) => [result.draft, ...current])
      setCampaignName('')
      setObjective('traffic')
      setDestinationUrl('')
      setDailyBudget('')
      setStatusMessage('Draft saved. It has not been sent to an ad platform.')
    } catch {
      setError('The draft could not be saved. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function removeDraft(id: string) {
    setDeletingId(id)
    setError('')
    setStatusMessage('')
    try {
      const result = await deleteAdsCampaignDraft(id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDrafts((current) => current.filter((draft) => draft.id !== id))
      setStatusMessage('Draft deleted.')
    } catch {
      setError('The draft could not be deleted. Please try again.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="ads-planner" id="ads" aria-labelledby="ads-planner-title">
      <header className="ads-planner-header">
        <div className="ads-planner-title-wrap">
          <span className="panel-kicker">CAMPAIGN WORKSPACE</span>
          <h2 id="ads-planner-title">Ads planner</h2>
          <p>Prepare Meta and Google campaign briefs while provider setup is on hold.</p>
        </div>
        <span className="ads-connection-status"><i aria-hidden="true" /> PROVIDERS NOT CONNECTED</span>
      </header>

      <div className="ads-draft-notice" role="note">
        <CircleAlert size={16} aria-hidden="true" />
        <p><strong>Draft-only mode.</strong> Budgets are planning estimates. Nothing is sent, published, or charged until provider setup is completed later.</p>
      </div>

      <form className="ads-draft-form" onSubmit={saveDraft}>
        <div className="ads-form-heading"><div><Megaphone size={17} /><h3>New campaign brief</h3></div><span>PRIVATE TO YOUR WORKSPACE</span></div>
        <div className="ads-form-grid">
          <label>Platform
            <select value={platform} onChange={(event) => setPlatform(event.target.value as AdsCampaignPlatform)} disabled={pending}>
              <option value="meta">Meta Ads</option>
              <option value="google">Google Ads</option>
            </select>
          </label>
          <label>Campaign name
            <input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} placeholder="e.g. Spring search launch" maxLength={100} required disabled={pending} />
          </label>
          <label>Objective
            <select value={objective} onChange={(event) => setObjective(event.target.value as AdsCampaignObjective)} disabled={pending}>
              {Object.entries(objectiveLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Destination URL
            <input type="url" inputMode="url" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} placeholder="https://yourwebsite.com/offer" maxLength={2048} pattern="https://.*" title="Use an HTTPS destination URL." required disabled={pending} />
          </label>
          <label>Daily budget estimate (USD)
            <span className="ads-budget-input"><span aria-hidden="true">$</span><input type="number" min="0.01" max="100000" step="0.01" value={dailyBudget} onChange={(event) => setDailyBudget(event.target.value)} placeholder="50.00" required disabled={pending} /></span>
          </label>
        </div>
        <div className="ads-form-footer"><span>Planning range: $0.01–$100,000 per day</span><button className="button button-lime" disabled={pending}>{pending ? <><LoaderCircle className="spin" size={15} /> Saving</> : <><Plus size={15} /> Save draft</>}</button></div>
      </form>

      {error && <p className="workspace-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      {statusMessage && <p className="ads-status-message" role="status"><CircleCheck size={15} /> {statusMessage}</p>}

      <div className="ads-draft-list" aria-live="polite">
        <div className="ads-draft-list-heading"><div><span className="panel-kicker">SAVED CAMPAIGNS</span><h3>Your drafts</h3></div><span className="workspace-count">{drafts.length} saved</span></div>
        {drafts.length ? drafts.map((draft) => (
          <article className="ads-draft-card" key={draft.id}>
            <div className="ads-draft-icon"><Megaphone size={17} /></div>
            <div className="ads-draft-main">
              <div className="ads-draft-title"><h4>{draft.campaignName}</h4><span className="ads-draft-badge">DRAFT</span></div>
              <p>{draft.platform === 'meta' ? 'Meta Ads' : 'Google Ads'} <span>·</span> {objectiveLabels[draft.objective]} <span>·</span> {formatCreatedAt(draft.createdAt)} UTC</p>
              <a href={draft.destinationUrl} target="_blank" rel="noreferrer">{draft.destinationUrl} <ArrowUpRight size={12} /></a>
            </div>
            <div className="ads-draft-budget"><b>{formatBudget(draft.dailyBudgetCents)}</b><small>per day · estimate</small></div>
            <button className="ads-delete-draft" type="button" aria-label={`Delete ${draft.campaignName} draft`} onClick={() => void removeDraft(draft.id)} disabled={deletingId !== null}>
              {deletingId === draft.id ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={15} />}
            </button>
          </article>
        )) : <div className="ads-empty-state"><ExternalLink size={20} /><p>No campaign briefs yet. Save a draft to start planning.</p></div>}
      </div>
    </section>
  )
}
