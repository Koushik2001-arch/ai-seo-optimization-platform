'use client'

import { useState, type FormEvent } from 'react'
import { ArrowUpRight, BarChart3, ExternalLink, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type Site = { siteUrl: string; permissionLevel: string }
type Row = { date: string; clicks: number; impressions: number; ctr: number; position: number }
type Props = { authorizationReturned?: boolean }

function formatSite(siteUrl: string) {
  return siteUrl.replace(/^sc-domain:/, '')
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date)
}

function number(value: number) {
  return new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value)
}

export function GoogleSearchConsoleCard({ authorizationReturned = false }: Props) {
  const [sites, setSites] = useState<Site[]>([])
  const [selectedSite, setSelectedSite] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [authorizationRequired, setAuthorizationRequired] = useState(false)
  const [authorizationUrl, setAuthorizationUrl] = useState('')
  const [pending, setPending] = useState<'connect' | 'sites' | 'report' | null>(null)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  async function loadSites() {
    setPending('sites')
    setError('')
    setRows([])
    try {
      const response = await fetch('/api/google/search-console', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) {
        setAuthorizationRequired(response.status === 409)
        throw new Error(typeof result.error === 'string' ? result.error : 'Could not load Search Console properties.')
      }
      const nextSites = Array.isArray(result.sites) ? result.sites as Site[] : []
      setSites(nextSites)
      setSelectedSite((current) => nextSites.some((site) => site.siteUrl === current) ? current : nextSites[0]?.siteUrl ?? '')
      setAuthorizationRequired(false)
      setLoaded(true)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Search Console properties.')
    } finally {
      setPending(null)
    }
  }

  async function loadReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedSite) return
    setPending('report')
    setError('')
    try {
      const response = await fetch('/api/google/search-console', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteUrl: selectedSite }),
      })
      const result = await response.json()
      if (!response.ok) {
        setAuthorizationRequired(response.status === 409)
        throw new Error(typeof result.error === 'string' ? result.error : 'Could not load search performance data.')
      }
      setRows(Array.isArray(result.rows) ? result.rows as Row[] : [])
      setAuthorizationRequired(false)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load search performance data.')
    } finally {
      setPending(null)
    }
  }

  async function connectGoogle() {
    setPending('connect')
    setError('')
    setAuthorizationUrl('')
    try {
      const response = await fetch('/api/google/search-console/authorize', { method: 'POST' })
      const result = await response.json()
      if (!response.ok || typeof result.url !== 'string') {
        throw new Error(typeof result.error === 'string' ? result.error : 'Google authorization could not be started.')
      }
      const opened = window.open(result.url, '_blank')
      if (opened) opened.opener = null
      else setAuthorizationUrl(result.url)
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : 'Google authorization could not be started.')
    } finally {
      setPending(null)
    }
  }

  return (
    <section className="gsc-card" id="search-console" aria-labelledby="gsc-heading">
      <div className="gsc-header">
        <div className="gsc-heading-copy">
          <span className="panel-kicker">GOOGLE SEARCH PERFORMANCE</span>
          <h2 id="gsc-heading">Search Console</h2>
          <p>Explore clicks, impressions, click-through rate, and average position for properties you can access.</p>
        </div>
        <span className="gsc-readonly"><ShieldCheck size={14} /> READ ONLY</span>
      </div>

      <div className="gsc-controls">
        <div className="gsc-actions">
          <button className="button button-dark" onClick={connectGoogle} disabled={pending !== null}>
            {pending === 'connect' ? <LoaderCircle className="spin" size={15} /> : <ExternalLink size={15} />}
            Connect Google account
          </button>
          <button className="button gsc-refresh" onClick={loadSites} disabled={pending !== null}>
            {pending === 'sites' ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />}
            {loaded ? 'Refresh properties' : 'Load properties'}
          </button>
        </div>
        <p className="gsc-scope-note">Only the Search Console read-only permission is used. Your reports stay private to your account.</p>
      </div>

      {authorizationReturned && <p className="gsc-status" role="status">Google authorization returned. Load your properties to continue.</p>}
      {authorizationUrl && <p className="gsc-status" role="status">Your browser blocked the consent popup. <a href={authorizationUrl} target="_blank" rel="noreferrer">Open Google authorization <ArrowUpRight size={13} /></a></p>}
      {authorizationRequired && <p className="gsc-status" role="status">Connect or reauthorize your Google account to load Search Console data.</p>}
      {error && <p className="workspace-error" role="alert">{error}</p>}

      {loaded && sites.length === 0 && <div className="gsc-empty"><BarChart3 size={18} /><span>No Search Console properties are available for this Google account.</span></div>}

      {sites.length > 0 && <form className="gsc-report-form" onSubmit={loadReport}>
        <label htmlFor="gsc-property">Search Console property</label>
        <div className="gsc-property-controls">
          <select id="gsc-property" value={selectedSite} onChange={(event) => { setSelectedSite(event.target.value); setRows([]) }} disabled={pending !== null}>
            {sites.map((site) => <option value={site.siteUrl} key={site.siteUrl}>{formatSite(site.siteUrl)} · {site.permissionLevel.replaceAll('_', ' ').toLowerCase()}</option>)}
          </select>
          <button className="button button-lime" disabled={pending !== null || !selectedSite}>
            {pending === 'report' ? <LoaderCircle className="spin" size={15} /> : <BarChart3 size={15} />}
            Load 28-day report
          </button>
        </div>
      </form>}

      {rows.length > 0 && <div className="gsc-results">
        <div className="gsc-results-heading"><div><span className="panel-kicker">FINALIZED WEB SEARCH DATA</span><b>{formatSite(selectedSite)}</b></div><span>Daily totals · last 28 complete days</span></div>
        <div className="gsc-table-wrap"><table className="gsc-table"><caption className="sr-only">Google Search Console daily performance for {formatSite(selectedSite)}</caption><thead><tr><th scope="col">Date</th><th scope="col">Clicks</th><th scope="col">Impressions</th><th scope="col">CTR</th><th scope="col">Avg. position</th></tr></thead><tbody>{rows.map((row) => <tr key={row.date}><th scope="row">{formatDate(row.date)}</th><td>{number(row.clicks)}</td><td>{number(row.impressions)}</td><td>{new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 }).format(row.ctr)}</td><td>{new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(row.position)}</td></tr>)}</tbody></table></div>
      </div>}
      {sites.length > 0 && rows.length === 0 && !pending && !error && <div className="gsc-empty"><BarChart3 size={18} /><span>Load a report to see finalized daily Search Console metrics.</span></div>}
      <a className="gsc-provider-link" href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Open Google Search Console <ArrowUpRight size={13} /></a>
    </section>
  )
}
