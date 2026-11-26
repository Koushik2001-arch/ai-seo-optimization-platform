'use client'

import { useState } from 'react'
import { ArrowUpRight, CircleAlert, CircleCheck, LoaderCircle, Pause, RefreshCw, ShieldCheck } from 'lucide-react'
import type { AdsCampaignDraftView } from '@/lib/db/schema'

type MetaAdsAccount = {
  id: string
  name: string
  currency: string
  timeZone: string
  status: string
}

type MetaCampaign = {
  id: string
  name: string
  impressions: number
  clicks: number
  spend: number
  reach: number
  ctr: number
  cpc: number
  cpm: number
  purchases: number
  leads: number
}

type MetaReport = {
  account: MetaAdsAccount
  campaigns: MetaCampaign[]
  period: 'last_30d'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : 'Meta Ads data could not be loaded. Please try again.'
    throw new Error(message)
  }
  return payload as T
}

function formatInteger(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)
}

function formatCurrency(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)
  } catch {
    return `${currency} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)}`
  }
}

function totalsFor(campaigns: MetaCampaign[]) {
  return campaigns.reduce((totals, campaign) => ({
    impressions: totals.impressions + campaign.impressions,
    clicks: totals.clicks + campaign.clicks,
    spend: totals.spend + campaign.spend,
    reach: totals.reach + campaign.reach,
    purchases: totals.purchases + campaign.purchases,
    leads: totals.leads + campaign.leads,
  }), { impressions: 0, clicks: 0, spend: 0, reach: 0, purchases: 0, leads: 0 })
}

export function MetaAdsReporting({ drafts }: { drafts: AdsCampaignDraftView[] }) {
  const [accounts, setAccounts] = useState<MetaAdsAccount[]>([])
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [report, setReport] = useState<MetaReport | null>(null)
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [loadingReport, setLoadingReport] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selectedDraftId, setSelectedDraftId] = useState('')
  const [campaignActionId, setCampaignActionId] = useState('')
  const [pausedCampaignIds, setPausedCampaignIds] = useState<string[]>([])

  async function connectMetaAds() {
    const authWindow = window.self !== window.top ? window.open('about:blank', '_blank') : null
    if (authWindow) authWindow.opener = null
    setConnecting(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/meta/ads/authorize', { method: 'POST', cache: 'no-store' })
      const payload = await parseResponse<{ url: string }>(response)
      if (authWindow) {
        authWindow.location.href = payload.url
      } else {
        window.location.href = payload.url
      }
    } catch (connectError) {
      authWindow?.close()
      setError(connectError instanceof Error ? connectError.message : 'Meta Ads authorization could not be started.')
      setConnecting(false)
    }
  }

  async function loadAccounts() {
    setLoadingAccounts(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/meta/ads', { cache: 'no-store' })
      const payload = await parseResponse<{ accounts: MetaAdsAccount[] }>(response)
      setAccounts(payload.accounts)
      setSelectedAccountId('')
      setReport(null)
      setMessage(payload.accounts.length
        ? `${payload.accounts.length} Meta ad ${payload.accounts.length === 1 ? 'account' : 'accounts'} available. Choose the account to report on.`
        : 'No Meta ad accounts are available to this Facebook user.')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Meta ad accounts could not be loaded.')
    } finally {
      setLoadingAccounts(false)
    }
  }

  async function loadReport(accountId: string) {
    setSelectedAccountId(accountId)
    setReport(null)
    setError('')
    setMessage('')
    if (!accountId) return

    setLoadingReport(true)
    try {
      const response = await fetch('/api/meta/ads', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accountId }),
      })
      const payload = await parseResponse<MetaReport>(response)
      setReport(payload)
      setMessage('Live Meta Ads reporting loaded for the selected account.')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The selected Meta Ads report could not be loaded.')
    } finally {
      setLoadingReport(false)
    }
  }

  async function createPausedCampaign() {
    const draft = drafts.find((candidate) => candidate.id === selectedDraftId)
    if (!draft || !selectedAccountId) {
      setError('Select a Meta account and a saved Meta campaign brief first.')
      return
    }
    const confirmed = window.confirm(`Create “${draft.campaignName}” in Meta as a PAUSED campaign shell? No ad set, budget, or creative will be sent, and it cannot spend.`)
    if (!confirmed) return

    setCampaignActionId(draft.id)
    setError('')
    setMessage('')
    try {
      const result = await parseResponse<{ campaign: { id: string; name: string; status: string }; note: string }>(await fetch('/api/meta/ads', {
        method: 'PUT',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accountId: selectedAccountId, draftId: draft.id, confirmed: true }),
      }))
      setMessage(`${result.note} Meta campaign ID: ${result.campaign.id}.`)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The paused campaign could not be created.')
    } finally {
      setCampaignActionId('')
    }
  }

  async function pauseCampaign(campaign: MetaCampaign) {
    if (!selectedAccountId) return
    const confirmed = window.confirm(`Pause “${campaign.name}” (${campaign.id}) in the selected Meta ad account?`)
    if (!confirmed) return

    setCampaignActionId(campaign.id)
    setError('')
    setMessage('')
    try {
      await parseResponse<{ paused: true; campaignId: string }>(await fetch('/api/meta/ads', {
        method: 'PATCH',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'pause', accountId: selectedAccountId, campaignId: campaign.id, confirmed: true }),
      }))
      setPausedCampaignIds((current) => current.includes(campaign.id) ? current : [...current, campaign.id])
      setMessage(`Campaign ${campaign.id} was set to PAUSED.`)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The campaign could not be paused.')
    } finally {
      setCampaignActionId('')
    }
  }

  const totals = report ? totalsFor(report.campaigns) : null

  return (
    <section className="meta-ads-reporting" aria-labelledby="meta-ads-reporting-title">
      <div className="meta-ads-reporting-heading">
        <div>
          <span className="panel-kicker">META ADS</span>
          <h3 id="meta-ads-reporting-title">Live account reporting</h3>
          <p>Review performance, create paused campaign shells, or pause reported campaigns after a separate confirmation.</p>
        </div>
        <span className="meta-ads-readonly"><ShieldCheck size={13} aria-hidden="true" /> GUARDED ACTIONS</span>
      </div>

      <div className="meta-ads-actions">
        <button className="meta-ads-button meta-ads-button-primary" type="button" onClick={() => void connectMetaAds()} disabled={connecting}>
          {connecting ? <LoaderCircle className="spin" size={14} /> : <ArrowUpRight size={14} />}
          {connecting ? 'Opening Meta' : 'Connect Meta Ads'}
        </button>
        <button className="meta-ads-button" type="button" onClick={() => void loadAccounts()} disabled={loadingAccounts || connecting}>
          {loadingAccounts ? <LoaderCircle className="spin" size={14} /> : <RefreshCw size={14} />}
          {loadingAccounts ? 'Loading accounts' : 'Load accounts'}
        </button>
        {accounts.length > 0 && <label className="meta-ads-account-select">
          <span>Reporting account</span>
          <select value={selectedAccountId} onChange={(event) => void loadReport(event.target.value)} disabled={loadingReport}>
            <option value="">Select a Meta ad account</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.id}</option>)}
          </select>
        </label>}
      </div>

      {accounts.length > 0 && drafts.length > 0 && <div className="meta-ads-write-controls">
        <label className="meta-ads-account-select" htmlFor="meta-campaign-draft"><span>Saved Meta brief</span><select id="meta-campaign-draft" value={selectedDraftId} onChange={(event) => setSelectedDraftId(event.target.value)}><option value="">Select a saved brief</option>{drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.campaignName} · {draft.objective}</option>)}</select></label>
        <button className="meta-ads-button meta-ads-button-primary" type="button" onClick={() => void createPausedCampaign()} disabled={!selectedAccountId || !selectedDraftId || Boolean(campaignActionId) || connecting}>
          {campaignActionId && drafts.some((draft) => draft.id === campaignActionId) ? <LoaderCircle className="spin" size={14} /> : <ShieldCheck size={14} />}
          {campaignActionId && drafts.some((draft) => draft.id === campaignActionId) ? 'Creating paused shell' : 'Create paused campaign'}
        </button>
        <p>Creates only a paused campaign shell. The planning budget, destination, ad set, and creative are not sent to Meta.</p>
      </div>}

      {error && <p className="meta-ads-feedback meta-ads-feedback-error" role="alert"><CircleAlert size={14} /> {error}</p>}
      {message && <p className="meta-ads-feedback" role="status"><CircleCheck size={14} /> {message}</p>}
      {loadingReport && <div className="meta-ads-loading" role="status"><LoaderCircle className="spin" size={16} /> Loading campaign performance…</div>}

      {report && totals && <div className="meta-ads-report" aria-live="polite">
        <div className="meta-ads-account-meta">
          <span><b>{report.account.name}</b><small>{report.account.id} · {report.account.timeZone} · {report.account.currency}</small></span>
          <span className="meta-ads-period">Last 30 days</span>
        </div>
        <div className="meta-ads-metrics">
          <article><span>Spend</span><strong>{formatCurrency(totals.spend, report.account.currency)}</strong></article>
          <article><span>Impressions</span><strong>{formatInteger(totals.impressions)}</strong></article>
          <article><span>Reach</span><strong>{formatInteger(totals.reach)}</strong></article>
          <article><span>Clicks</span><strong>{formatInteger(totals.clicks)}</strong></article>
          <article><span>Purchases</span><strong>{formatInteger(totals.purchases)}</strong></article>
          <article><span>Leads</span><strong>{formatInteger(totals.leads)}</strong></article>
        </div>
        <div className="meta-ads-table-wrap" role="region" aria-label="Meta Ads campaign results" tabIndex={0}>
          <table className="meta-ads-table">
            <thead><tr><th scope="col">Campaign</th><th scope="col">Spend</th><th scope="col">Impressions</th><th scope="col">Clicks</th><th scope="col">CTR</th><th scope="col">Purchases</th><th scope="col">Leads</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {report.campaigns.map((campaign) => <tr key={campaign.id}>
                <th scope="row"><span>{campaign.name}</span><small>{campaign.id}</small></th>
                <td>{formatCurrency(campaign.spend, report.account.currency)}</td>
                <td>{formatInteger(campaign.impressions)}</td>
                <td>{formatInteger(campaign.clicks)}</td>
                <td>{campaign.ctr.toFixed(2)}%</td>
                <td>{formatInteger(campaign.purchases)}</td>
                <td>{formatInteger(campaign.leads)}</td>
                <td><button className="meta-ads-pause" type="button" disabled={Boolean(campaignActionId) || pausedCampaignIds.includes(campaign.id)} onClick={() => void pauseCampaign(campaign)} aria-label={pausedCampaignIds.includes(campaign.id) ? `${campaign.name} is paused` : `Pause ${campaign.name}`}>
                  {campaignActionId === campaign.id ? <LoaderCircle className="spin" size={12} /> : <Pause size={12} />} {campaignActionId === campaign.id ? 'Pausing' : pausedCampaignIds.includes(campaign.id) ? 'Paused' : 'Pause'}
                </button></td>
              </tr>)}
              {!report.campaigns.length && <tr><td className="meta-ads-empty" colSpan={8}>No campaign insights were returned for the last 30 days.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>}
    </section>
  )
}
