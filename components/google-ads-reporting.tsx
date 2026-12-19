'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, CircleAlert, CircleCheck, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type GoogleAdsAccount = {
  id: string
  name: string
  currencyCode: string
  timeZone: string
  isManager: boolean
}

type CampaignReport = {
  id: string
  name: string
  status: string
  channel: string
  impressions: number
  clicks: number
  cost: number
  conversions: number
  conversionValue: number
}

type ConversionReport = {
  id: string
  name: string
  status: string
  type: string
  category: string
  conversions: number
  conversionValue: number
}

type AccountReport = {
  account: GoogleAdsAccount
  tracking: { conversionTrackingId: string; status: string; conversionCustomer: string }
  campaigns: CampaignReport[]
  conversions: ConversionReport[]
  period: string
  mode?: 'live' | 'sandbox'
  syncedAt?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : 'Google Ads data could not be loaded. Please try again.'
    throw new Error(message)
  }
  return payload as T
}

function formatInteger(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)
}

function formatCount(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)
  } catch {
    return `${currency} ${formatCount(value)}`
  }
}

function displayLabel(value: string) {
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function GoogleAdsReporting() {
  const [accounts, setAccounts] = useState<GoogleAdsAccount[]>([])
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [report, setReport] = useState<AccountReport | null>(null)
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [loadingReport, setLoadingReport] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [autoSync, setAutoSync] = useState(true)

  useEffect(() => {
    if (!autoSync || !selectedAccountId) return
    const timer = window.setInterval(() => {
      void loadReport(selectedAccountId, true)
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [autoSync, selectedAccountId])

  async function connectGoogleAds() {
    const authWindow = window.self !== window.top ? window.open('about:blank', '_blank') : null
    if (authWindow) authWindow.opener = null
    setConnecting(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/google/ads/authorize', { method: 'POST', cache: 'no-store' })
      const payload = await parseResponse<{ url: string }>(response)
      if (authWindow) {
        authWindow.location.href = payload.url
      } else {
        window.location.href = payload.url
      }
    } catch (connectError) {
      authWindow?.close()
      setError(connectError instanceof Error ? connectError.message : 'Google Ads authorization could not be started.')
      setConnecting(false)
    }
  }

  async function loadAccounts() {
    setLoadingAccounts(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/google/ads', { cache: 'no-store' })
      const payload = await parseResponse<{ accounts: GoogleAdsAccount[] }>(response)
      setAccounts(payload.accounts)
      setSelectedAccountId('')
      setReport(null)
      setMessage(payload.accounts.length
        ? `${payload.accounts.length} Google Ads ${payload.accounts.length === 1 ? 'account' : 'accounts'} available. Choose the account to report on.`
        : 'No Google Ads accounts are available to this Google user.')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Google Ads accounts could not be loaded.')
    } finally {
      setLoadingAccounts(false)
    }
  }

  async function loadReport(customerId: string, silent = false) {
    setSelectedAccountId(customerId)
    if (!silent) {
      setReport(null)
      setError('')
      setMessage('')
    }
    if (!customerId) return

    if (!silent) setLoadingReport(true)
    try {
      const response = await fetch(`/api/google/ads?customerId=${encodeURIComponent(customerId)}`, { cache: 'no-store' })
      const payload = await parseResponse<AccountReport>(response)
      setReport(payload)
      if (!silent) {
        setMessage('Live Google & YouTube Ads reporting loaded for the selected account.')
      }
    } catch (loadError) {
      if (!silent) {
        setError(loadError instanceof Error ? loadError.message : 'The selected Google Ads report could not be loaded.')
      }
    } finally {
      if (!silent) setLoadingReport(false)
    }
  }

  const campaignTotals = report?.campaigns.reduce((totals, campaign) => ({
    impressions: totals.impressions + campaign.impressions,
    clicks: totals.clicks + campaign.clicks,
    cost: totals.cost + campaign.cost,
    conversions: totals.conversions + campaign.conversions,
  }), { impressions: 0, clicks: 0, cost: 0, conversions: 0 })

  return (
    <section className="google-ads-reporting" aria-labelledby="google-ads-reporting-title">
      <div className="google-ads-reporting-heading">
        <div>
          <span className="panel-kicker">GOOGLE ADS + YOUTUBE</span>
          <h3 id="google-ads-reporting-title">Live account reporting</h3>
          <p>Review campaign delivery and conversion actions from an account you select.</p>
        </div>
        <span className="google-ads-readonly"><ShieldCheck size={13} aria-hidden="true" /> READ ONLY</span>
      </div>

      <div className="google-ads-actions">
        <button className="google-ads-button google-ads-button-primary" type="button" onClick={() => void connectGoogleAds()} disabled={connecting}>
          {connecting ? <LoaderCircle className="spin" size={14} /> : <ArrowUpRight size={14} />}
          {connecting ? 'Opening Google' : 'Connect Google Ads'}
        </button>
        <button className="google-ads-button" type="button" onClick={() => void loadAccounts()} disabled={loadingAccounts || connecting}>
          {loadingAccounts ? <LoaderCircle className="spin" size={14} /> : <RefreshCw size={14} />}
          {loadingAccounts ? 'Loading accounts' : 'Load accounts'}
        </button>
        {accounts.length > 0 && <label className="google-ads-account-select">
          <span>Reporting account</span>
          <select value={selectedAccountId} onChange={(event) => void loadReport(event.target.value)} disabled={loadingReport}>
            <option value="">Select a Google Ads account</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.id}{account.isManager ? ' · Manager' : ''}</option>)}
          </select>
        </label>}
      </div>

      {error && <p className="google-ads-feedback google-ads-feedback-error" role="alert"><CircleAlert size={14} /> {error}</p>}
      {message && <p className="google-ads-feedback" role="status"><CircleCheck size={14} /> {message}</p>}

      {loadingReport && <div className="google-ads-loading" role="status"><LoaderCircle className="spin" size={16} /> Loading account campaigns and conversion actions…</div>}

      {report && campaignTotals && <div className="google-ads-report" aria-live="polite">
        <div className="google-ads-account-meta">
          <span><b>{report.account.name}</b><small>{report.account.id} · {report.account.timeZone} · {report.account.currencyCode}{report.syncedAt ? ` · Synced ${new Date(report.syncedAt).toLocaleTimeString()}` : ''}</small></span>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#51534c] cursor-pointer">
              <input type="checkbox" checked={autoSync} onChange={(e) => setAutoSync(e.target.checked)} />
              Live 15s sync
            </label>
            <button type="button" className="google-ads-button" onClick={() => void loadReport(selectedAccountId, true)}>
              <RefreshCw size={12} /> Sync
            </button>
            <span className={`google-ads-tracking-status ${report.tracking.status.toLowerCase().includes('active') ? 'is-active' : ''}`}>
              LIVE · {displayLabel(report.tracking.status)}
            </span>
          </div>
        </div>
        <div className="google-ads-tracking-note">
          <span>Conversion tracking customer</span>
          <b>{report.tracking.conversionCustomer || 'Not reported'}</b>
          {report.tracking.conversionTrackingId && <small>Tracking ID {report.tracking.conversionTrackingId}</small>}
        </div>
        <div className="google-ads-metrics" aria-label="Campaign totals for the last 30 days">
          <div><span>Impressions</span><b>{formatInteger(campaignTotals.impressions)}</b></div>
          <div><span>Clicks</span><b>{formatInteger(campaignTotals.clicks)}</b></div>
          <div><span>Spend</span><b>{formatMoney(campaignTotals.cost, report.account.currencyCode)}</b></div>
          <div><span>Conversions</span><b>{formatCount(campaignTotals.conversions)}</b></div>
        </div>

        <div className="google-ads-table-section">
          <div className="google-ads-table-heading"><h4>Campaign performance</h4><span>Last 30 days</span></div>
          {report.campaigns.length ? <div className="google-ads-table-scroll"><table className="google-ads-table">
            <thead><tr><th scope="col">Campaign</th><th scope="col">Channel</th><th scope="col">Status</th><th scope="col">Clicks</th><th scope="col">Spend</th><th scope="col">Conversions</th></tr></thead>
            <tbody>{report.campaigns.map((campaign) => <tr key={campaign.id}><th scope="row">{campaign.name}</th><td>{displayLabel(campaign.channel)}</td><td>{displayLabel(campaign.status)}</td><td>{formatInteger(campaign.clicks)}</td><td>{formatMoney(campaign.cost, report.account.currencyCode)}</td><td>{formatCount(campaign.conversions)}</td></tr>)}</tbody>
          </table></div> : <p className="google-ads-empty">No campaign activity was returned for the last 30 days.</p>}
        </div>

        <div className="google-ads-table-section">
          <div className="google-ads-table-heading"><h4>Conversion actions</h4><span>Attributed conversions · last 30 days</span></div>
          {report.conversions.length ? <div className="google-ads-table-scroll"><table className="google-ads-table">
            <thead><tr><th scope="col">Tracking event</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Conversions</th><th scope="col">Value</th></tr></thead>
            <tbody>{report.conversions.map((conversion) => <tr key={conversion.id}><th scope="row">{conversion.name}<small>{displayLabel(conversion.type)}</small></th><td>{displayLabel(conversion.category)}</td><td>{displayLabel(conversion.status)}</td><td>{formatCount(conversion.conversions)}</td><td>{formatMoney(conversion.conversionValue, report.account.currencyCode)}</td></tr>)}</tbody>
          </table></div> : <p className="google-ads-empty">No conversion action activity was returned for the last 30 days. Check the selected account&apos;s tracking setup.</p>}
        </div>
        <p className="google-ads-report-footnote">Live data from Google Ads. Reporting is read-only; campaigns and tracking settings are not changed.</p>
      </div>}
    </section>
  )
}
