'use client'

import { FormEvent, useState } from 'react'
import { ArrowUpRight, CircleAlert, CircleCheck, ExternalLink, LoaderCircle, Megaphone, Plus, Search, Trash2 } from 'lucide-react'
import { createAdsCampaignDraft, deleteAdsCampaignDraft } from '@/app/dashboard/actions'
import { GoogleAdsReporting } from '@/components/google-ads-reporting'
import { MetaAdsReporting } from '@/components/meta-ads-reporting'
import { consumeScanResponse } from '@/lib/seo/consume-scan-stream'
import type { AdsCampaignDraftView, AdsCampaignObjective, AdsCampaignPlatform, SeoFinding } from '@/lib/db/schema'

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

type DestinationScan = {
  id: string
  projectId: string
  scannedUrl: string
  score: number
  pagesScanned: number
  findings: SeoFinding[]
  createdAt: string
}

export function AdsCampaignPlanner({ initialDrafts, onDestinationChecked }: { initialDrafts: AdsCampaignDraftView[]; onDestinationChecked?: (result: DestinationScan) => void }) {
  const [drafts, setDrafts] = useState(initialDrafts)
  const [platform, setPlatform] = useState<AdsCampaignPlatform>('google')
  const [campaignName, setCampaignName] = useState('')
  const [objective, setObjective] = useState<AdsCampaignObjective>('traffic')
  const [destinationUrl, setDestinationUrl] = useState('')
  const [dailyBudget, setDailyBudget] = useState('')
  const [pending, setPending] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [checkingDestination, setCheckingDestination] = useState(false)
  const [destinationCheck, setDestinationCheck] = useState<DestinationScan | null>(null)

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
      setDestinationCheck(null)
      setDailyBudget('')
      setStatusMessage('Draft saved. It has not been sent to an ad platform.')
    } catch {
      setError('The draft could not be saved. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function checkDestination() {
    if (!destinationUrl.trim()) {
      setError('Enter the campaign destination URL before checking it.')
      return
    }
    setCheckingDestination(true)
    setError('')
    setStatusMessage('')
    try {
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: destinationUrl.trim() }),
      })
      const result = await consumeScanResponse(response)
      const scan: DestinationScan = {
        id: result.id,
        projectId: result.projectId,
        scannedUrl: result.scannedUrl,
        score: result.score,
        pagesScanned: result.pagesScanned,
        findings: result.findings,
        createdAt: result.createdAt,
      }
      setDestinationCheck(scan)
      onDestinationChecked?.(scan)
      setStatusMessage('Destination preflight saved to your scan history. This checks SEO signals, not ad-policy approval.')
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'The destination page could not be checked.')
    } finally {
      setCheckingDestination(false)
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
          <p>Plan campaigns, review live performance, and manage selected Meta campaigns with confirmation.</p>
        </div>
        <span className="ads-connection-status"><i aria-hidden="true" /> GOOGLE + META ADS SUPPORTED</span>
      </header>

      {platform === 'meta' ? <MetaAdsReporting drafts={drafts.filter((draft) => draft.platform === 'meta')} /> : <GoogleAdsReporting />}

      <div className="ads-draft-notice" role="note">
        <CircleAlert size={16} aria-hidden="true" />
        <p><strong>Campaign drafts are not published.</strong> Meta can create a paused campaign shell or pause a reported campaign after confirmation; no ad set, budget, creative, or activation is sent, so creation cannot spend.</p>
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
          <div className="ads-destination-field">
            <label htmlFor="ads-destination-url">Destination URL</label>
            <div className="ads-destination-control">
              <input id="ads-destination-url" type="url" inputMode="url" value={destinationUrl} onChange={(event) => { setDestinationUrl(event.target.value); setDestinationCheck(null) }} placeholder="https://yourwebsite.com/offer" maxLength={2048} pattern="https://.*" title="Use an HTTPS destination URL." required disabled={pending || checkingDestination} />
              <button className="ads-destination-check" type="button" onClick={() => void checkDestination()} disabled={pending || checkingDestination || !destinationUrl.trim()} aria-label="Check campaign destination page">
                {checkingDestination ? <LoaderCircle className="spin" size={14} /> : <Search size={14} />}
                {checkingDestination ? 'Checking' : 'Check page'}
              </button>
            </div>
            <small>SEO preflight · up to 50 robots-permitted pages</small>
          </div>
          <label>Daily budget estimate (USD)
            <span className="ads-budget-input"><span aria-hidden="true">$</span><input type="number" min="0.01" max="100000" step="0.01" value={dailyBudget} onChange={(event) => setDailyBudget(event.target.value)} placeholder="50.00" required disabled={pending} /></span>
          </label>
        </div>
        <div className="ads-form-footer"><span>Planning range: $0.01–$100,000 per day</span><button className="button button-lime" disabled={pending}>{pending ? <><LoaderCircle className="spin" size={15} /> Saving</> : <><Plus size={15} /> Save draft</>}</button></div>
      </form>

      {error && <p className="workspace-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      {statusMessage && <p className="ads-status-message" role="status"><CircleCheck size={15} /> {statusMessage}</p>}
      {destinationCheck && <section className="ads-destination-report" aria-label="Destination SEO preflight results">
        <div className="ads-destination-score"><span className="panel-kicker">SEO PREFLIGHT</span><strong>{destinationCheck.score}<small>/100</small></strong><span>{destinationCheck.pagesScanned} {destinationCheck.pagesScanned === 1 ? 'page' : 'pages'} checked</span></div>
        <div className="ads-destination-findings"><b>High-priority findings</b>{destinationCheck.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').slice(0, 3).length ? <ul>{destinationCheck.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').slice(0, 3).map((finding) => <li key={finding.id}>{finding.title}</li>)}</ul> : <p>No high-priority SEO findings on the checked pages.</p>}<small>This is a technical SEO check, not an ad-platform policy review.</small></div>
      </section>}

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
