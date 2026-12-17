'use client'

import { useState, type FormEvent } from 'react'
import { ArrowUpRight, BarChart3, ExternalLink, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type Site = { siteUrl: string; permissionLevel: string }
type Dimension = 'date' | 'query' | 'page'
type Row = { key: string; clicks: number; impressions: number; ctr: number; position: number }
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
  const [dimension, setDimension] = useState<Dimension>('query')
  const [loadedDimension, setLoadedDimension] = useState<Dimension | null>(null)
  const [authorizationRequired, setAuthorizationRequired] = useState(false)
  const [authorizationUrl, setAuthorizationUrl] = useState('')
  const [pending, setPending] = useState<'connect' | 'sites' | 'report' | null>(null)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  async function loadSites() {
    setPending('sites')
    setError('')
    setRows([])
    setLoadedDimension(null)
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

  async function loadReport() {
    if (!selectedSite) return
    setPending('report')
    setError('')
    setRows([])
    setLoadedDimension(null)
    try {
      const response = await fetch('/api/google/search-console', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteUrl: selectedSite, dimension }),
      })
      const result = await response.json()
      if (!response.ok) {
        setAuthorizationRequired(response.status === 409)
        throw new Error(typeof result.error === 'string' ? result.error : 'Could not load search performance data.')
      }
      setRows(Array.isArray(result.rows) ? result.rows as Row[] : [])
      setLoadedDimension(dimension)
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
          <span className="panel-kicker">FREE GOOGLE SEARCH DATA</span>
          <h2 id="gsc-heading">Keyword rankings</h2>
          <p>Track real Google queries for your verified sites, including clicks, impressions, and average position. Search Console does not provide competitor rankings.</p>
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

      {sites.length > 0 && <form className="gsc-report-form" onSubmit={(event) => { event.preventDefault(); void loadReport() }}>
        <label htmlFor="gsc-property">Search Console property</label>
        <div className="gsc-property-controls">
          <select id="gsc-property" value={selectedSite} onChange={(event) => { setSelectedSite(event.target.value); setRows([]); setLoadedDimension(null) }} disabled={pending !== null}>
            {sites.map((site) => <option value={site.siteUrl} key={site.siteUrl}>{formatSite(site.siteUrl)} · {site.permissionLevel.replaceAll('_', ' ').toLowerCase()}</option>)}
          </select>
          <button className="button button-lime" disabled={pending !== null || !selectedSite}>
            {pending === 'report' ? <LoaderCircle className="spin" size={15} /> : <BarChart3 size={15} />}
            Load {dimension === 'date' ? 'daily report' : `${dimension} insights`}
          </button>
        </div>
        <div className="gsc-dimension-controls" role="group" aria-label="Search Console report view">
          {(['query', 'page', 'date'] as const).map((view) => <button key={view} type="button" aria-pressed={dimension === view} onClick={() => { setDimension(view); setRows([]); setLoadedDimension(null) }} disabled={pending !== null}>
            {view === 'query' ? 'Keyword rankings' : view === 'page' ? 'Pages' : 'Daily trend'}
          </button>)}
        </div>
      </form>}

      {loadedDimension !== null && rows.length > 0 && <div className="gsc-results">
        <div className="gsc-results-heading"><div><span className="panel-kicker">FINALIZED WEB SEARCH DATA</span><b>{formatSite(selectedSite)}</b></div><span>{loadedDimension === 'date' ? 'Daily totals' : `Top ${rows.length} ${loadedDimension === 'query' ? 'queries' : 'pages'}`} · last 28 complete days</span></div>
        <div className="gsc-table-wrap"><table className="gsc-table"><caption className="sr-only">Google Search Console {loadedDimension} performance for {formatSite(selectedSite)}</caption><thead><tr><th scope="col">{loadedDimension === 'date' ? 'Date' : loadedDimension === 'query' ? 'Search query' : 'Page'}</th><th scope="col">Clicks</th><th scope="col">Impressions</th><th scope="col">CTR</th><th scope="col">Avg. position</th></tr></thead><tbody>{rows.map((row) => <tr key={`${loadedDimension}-${row.key}`}><th scope="row">{loadedDimension === 'date' ? formatDate(row.key) : row.key}</th><td>{number(row.clicks)}</td><td>{number(row.impressions)}</td><td>{new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 }).format(row.ctr)}</td><td>{new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(row.position)}</td></tr>)}</tbody></table></div>
      </div>}
      {loadedDimension !== null && rows.length === 0 && !pending && !error && <div className="gsc-empty"><BarChart3 size={18} /><span>No finalized {loadedDimension === 'date' ? 'daily performance' : loadedDimension === 'query' ? 'query' : 'page'} data was returned for this property.</span></div>}
      {sites.length > 0 && loadedDimension === null && rows.length === 0 && !pending && !error && <div className="gsc-empty"><BarChart3 size={18} /><span>Choose queries, pages, or daily trend to explore the last 28 complete days.</span></div>}
      <a className="gsc-provider-link" href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Open Google Search Console <ArrowUpRight size={13} /></a>
    </section>
  )
}
