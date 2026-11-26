'use client'

import { useState } from 'react'
import { ArrowUpRight, BarChart3, ExternalLink, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type Property = { propertyId: string; displayName: string }
type Dimension = 'date' | 'sessionDefaultChannelGroup' | 'landingPagePlusQueryString'
type Row = { key: string; sessions: number; users: number; pageViews: number; conversions: number }
type Props = { authorizationReturned?: boolean }

const views: { value: Dimension; label: string }[] = [
  { value: 'sessionDefaultChannelGroup', label: 'Channels' },
  { value: 'landingPagePlusQueryString', label: 'Landing pages' },
  { value: 'date', label: 'Daily trend' },
]

function formatNumber(value: number) {
  return new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value)
}

export function GoogleAnalyticsCard({ authorizationReturned = false }: Props) {
  const [properties, setProperties] = useState<Property[]>([])
  const [propertyId, setPropertyId] = useState('')
  const [dimension, setDimension] = useState<Dimension>('sessionDefaultChannelGroup')
  const [rows, setRows] = useState<Row[]>([])
  const [reportLoaded, setReportLoaded] = useState(false)
  const [loadedProperties, setLoadedProperties] = useState(false)
  const [authorizationRequired, setAuthorizationRequired] = useState(false)
  const [authorizationUrl, setAuthorizationUrl] = useState('')
  const [pending, setPending] = useState<'connect' | 'properties' | 'report' | null>(null)
  const [error, setError] = useState('')

  async function loadProperties() {
    setPending('properties')
    setError('')
    setRows([])
    setReportLoaded(false)
    try {
      const response = await fetch('/api/google/analytics', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) {
        setAuthorizationRequired(response.status === 409)
        throw new Error(typeof result.error === 'string' ? result.error : 'Could not load Google Analytics properties.')
      }
      const nextProperties = Array.isArray(result.properties) ? result.properties as Property[] : []
      setProperties(nextProperties)
      setPropertyId((current) => nextProperties.some((property) => property.propertyId === current) ? current : nextProperties[0]?.propertyId ?? '')
      setAuthorizationRequired(false)
      setLoadedProperties(true)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Google Analytics properties.')
    } finally {
      setPending(null)
    }
  }

  async function loadReport() {
    if (!propertyId) return
    setPending('report')
    setError('')
    setRows([])
    setReportLoaded(false)
    try {
      const response = await fetch('/api/google/analytics', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ propertyId, dimension }),
      })
      const result = await response.json()
      if (!response.ok) {
        setAuthorizationRequired(response.status === 409)
        throw new Error(typeof result.error === 'string' ? result.error : 'Could not load Google Analytics data.')
      }
      setRows(Array.isArray(result.rows) ? result.rows as Row[] : [])
      setReportLoaded(true)
      setAuthorizationRequired(false)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Google Analytics data.')
    } finally {
      setPending(null)
    }
  }

  async function connectGoogle() {
    setPending('connect')
    setError('')
    setAuthorizationUrl('')
    try {
      const response = await fetch('/api/google/analytics/authorize', { method: 'POST' })
      const result = await response.json()
      if (!response.ok || typeof result.url !== 'string') {
        throw new Error(typeof result.error === 'string' ? result.error : 'Google Analytics authorization could not be started.')
      }
      if (window.self !== window.top) {
        const opened = window.open(result.url, '_blank', 'noopener,noreferrer')
        if (!opened) setAuthorizationUrl(result.url)
      } else {
        window.location.href = result.url
      }
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : 'Google Analytics authorization could not be started.')
    } finally {
      setPending(null)
    }
  }

  const propertyName = properties.find((property) => property.propertyId === propertyId)?.displayName ?? ''
  const totals = rows.reduce((sum, row) => ({
    sessions: sum.sessions + row.sessions,
    users: sum.users + row.users,
    pageViews: sum.pageViews + row.pageViews,
    conversions: sum.conversions + row.conversions,
  }), { sessions: 0, users: 0, pageViews: 0, conversions: 0 })

  return (
    <section className="ga4-card" id="google-analytics" aria-labelledby="ga4-heading">
      <div className="ga4-header">
        <div><span className="panel-kicker">GOOGLE ANALYTICS 4</span><h2 id="ga4-heading">Audience &amp; acquisition</h2><p>Review sessions, users, page views, and conversions from properties you can access.</p></div>
        <span className="ga4-readonly"><ShieldCheck size={14} /> READ ONLY</span>
      </div>
      <div className="ga4-controls">
        <button className="button button-dark" onClick={connectGoogle} disabled={pending !== null}>
          {pending === 'connect' ? <LoaderCircle className="spin" size={15} /> : <ExternalLink size={15} />} Connect Google Analytics
        </button>
        <button className="button ga4-refresh" onClick={loadProperties} disabled={pending !== null}>
          {pending === 'properties' ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />} {loadedProperties ? 'Refresh properties' : 'Load properties'}
        </button>
        <p>Only read-only Analytics access is requested. Reports are private to your account.</p>
      </div>
      {authorizationReturned && <p className="ga4-status" role="status">Google authorization returned. Load your properties to continue.</p>}
      {authorizationUrl && <p className="ga4-status" role="status">Your browser blocked the consent popup. <a href={authorizationUrl} target="_blank" rel="noreferrer">Open Google authorization <ArrowUpRight size={13} /></a></p>}
      {authorizationRequired && <p className="ga4-status" role="status">Connect or reauthorize your Google account to view Analytics data.</p>}
      {error && <p className="workspace-error" role="alert">{error}</p>}
      {loadedProperties && properties.length === 0 && <div className="ga4-empty"><BarChart3 size={18} /><span>No GA4 properties are available for this Google account.</span></div>}
      {properties.length > 0 && <form className="ga4-report-form" onSubmit={(event) => { event.preventDefault(); void loadReport() }}>
        <label htmlFor="ga4-property">Analytics property</label>
        <div className="ga4-property-controls">
          <select id="ga4-property" value={propertyId} onChange={(event) => { setPropertyId(event.target.value); setRows([]); setReportLoaded(false) }} disabled={pending !== null}>
            {properties.map((property) => <option value={property.propertyId} key={property.propertyId}>{property.displayName}</option>)}
          </select>
          <button className="button button-lime" disabled={pending !== null || !propertyId}>
            {pending === 'report' ? <LoaderCircle className="spin" size={15} /> : <BarChart3 size={15} />} Load report
          </button>
        </div>
        <div className="ga4-view-controls" role="group" aria-label="Google Analytics report view">
          {views.map((view) => <button key={view.value} type="button" aria-pressed={dimension === view.value} onClick={() => { setDimension(view.value); setRows([]); setReportLoaded(false) }} disabled={pending !== null}>{view.label}</button>)}
        </div>
      </form>}
      {reportLoaded && <>
        <div className="ga4-metrics" aria-label="Report totals for the last 28 complete days">
          {[['Sessions', totals.sessions], ['Users', totals.users], ['Page views', totals.pageViews], ['Conversions', totals.conversions]].map(([label, value]) => <article key={label}><span>{label}</span><strong>{formatNumber(Number(value))}</strong></article>)}
        </div>
        {rows.length ? <div className="ga4-results">
          <div className="ga4-results-heading"><div><span className="panel-kicker">LAST 28 COMPLETE DAYS</span><b>{propertyName}</b></div><span>{views.find((view) => view.value === dimension)?.label}</span></div>
          <div className="ga4-table-wrap"><table className="ga4-table"><caption className="sr-only">Google Analytics {views.find((view) => view.value === dimension)?.label} report for {propertyName}</caption><thead><tr><th scope="col">{dimension === 'date' ? 'Date' : dimension === 'sessionDefaultChannelGroup' ? 'Channel' : 'Landing page'}</th><th scope="col">Sessions</th><th scope="col">Users</th><th scope="col">Views</th><th scope="col">Conversions</th></tr></thead><tbody>{rows.map((row) => <tr key={`${dimension}-${row.key}`}><th scope="row">{dimension === 'date' && /^\d{8}$/.test(row.key) ? `${row.key.slice(4, 6)}/${row.key.slice(6, 8)}/${row.key.slice(0, 4)}` : row.key}</th><td>{formatNumber(row.sessions)}</td><td>{formatNumber(row.users)}</td><td>{formatNumber(row.pageViews)}</td><td>{formatNumber(row.conversions)}</td></tr>)}</tbody></table></div>
        </div> : <div className="ga4-empty"><BarChart3 size={18} /><span>No finalized report rows were returned for this property and date range.</span></div>}
      </>}
      <a className="ga4-provider-link" href="https://analytics.google.com/analytics/web/" target="_blank" rel="noreferrer">Open Google Analytics <ArrowUpRight size={13} /></a>
    </section>
  )
}
