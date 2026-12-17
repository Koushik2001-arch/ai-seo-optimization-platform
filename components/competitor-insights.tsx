'use client'

import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BarChart3, CircleAlert, Globe2, LoaderCircle, Search, ShieldCheck } from 'lucide-react'
import type { SeoFinding } from '@/lib/db/schema'
import type { SeoScoreBreakdown } from '@/lib/seo/scoring'

type ComparisonSite = {
  websiteUrl: string
  score: number
  pagesScanned: number
  partial: boolean
  scoreBreakdown: SeoScoreBreakdown
  findings: SeoFinding[]
}

type ComparisonResult = { sites: ComparisonSite[] }
type Props = { siteUrl: string; onSiteUrlChange: (value: string) => void }

function hostLabel(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, '') } catch { return value }
}

function scoreTone(score: number) {
  if (score >= 80) return 'competitor-score-high'
  if (score >= 55) return 'competitor-score-mid'
  return 'competitor-score-low'
}

export function CompetitorInsights({ siteUrl, onSiteUrlChange }: Props) {
  const [competitors, setCompetitors] = useState(['', ''])
  const [result, setResult] = useState<ComparisonResult | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function compareSites(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setResult(null)
    setPending(true)
    try {
      const response = await fetch('/api/seo-competitors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteUrl: siteUrl.trim(), competitorDomains: competitors.map((value) => value.trim()).filter(Boolean) }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'The comparison could not be completed.')
      setResult(payload as ComparisonResult)
    } catch (compareError) {
      setError(compareError instanceof Error ? compareError.message : 'The comparison could not be completed.')
    } finally {
      setPending(false)
    }
  }

  const primary = result?.sites[0]
  const rivals = result?.sites.slice(1) ?? []
  const dimensions = primary?.scoreBreakdown.dimensions.filter((dimension) => dimension.score !== null && rivals.some((site) => site.scoreBreakdown.dimensions.find((item) => item.id === dimension.id)?.score !== null)) ?? []
  const bestOpportunity = dimensions
    .map((dimension) => {
      const rivalScores = rivals.flatMap((site) => {
        const score = site.scoreBreakdown.dimensions.find((item) => item.id === dimension.id)?.score
        return score === null || score === undefined ? [] : [score]
      })
      const rivalAverage = rivalScores.length ? Math.round(rivalScores.reduce((total, score) => total + score, 0) / rivalScores.length) : null
      return { ...dimension, rivalAverage, gap: rivalAverage === null || dimension.score === null ? 0 : rivalAverage - dimension.score }
    })
    .filter((dimension) => dimension.gap > 0)
    .sort((left, right) => right.gap - left.gap)[0]

  return (
    <section className="competitor-card" id="competitor-insights" aria-labelledby="competitor-heading">
      <div className="competitor-header">
        <div>
          <span className="panel-kicker">PUBLIC-PAGE BENCHMARK</span>
          <h2 id="competitor-heading">Competitor insights</h2>
          <p>Compare your homepage&apos;s technical SEO signals with up to two competitors. We only scan public pages and respect each site&apos;s robots.txt.</p>
        </div>
        <span className="competitor-readonly"><ShieldCheck size={14} /> ON-DEMAND</span>
      </div>

      <form className="competitor-form" onSubmit={compareSites}>
        <div className="competitor-fields">
          <label htmlFor="competitor-own-site">Your website
            <span className="competitor-input-wrap"><Globe2 size={15} aria-hidden="true" /><input id="competitor-own-site" type="text" inputMode="url" autoComplete="url" placeholder="https://yourwebsite.com" value={siteUrl} onChange={(event) => onSiteUrlChange(event.target.value)} maxLength={2048} required disabled={pending} /></span>
          </label>
          {competitors.map((value, index) => <label htmlFor={`competitor-domain-${index}`} key={index}>{index === 0 ? 'Competitor website' : 'Second competitor (optional)'}
            <span className="competitor-input-wrap"><Globe2 size={15} aria-hidden="true" /><input id={`competitor-domain-${index}`} type="text" inputMode="url" autoComplete="url" placeholder={index === 0 ? 'https://competitor.com' : 'https://another-competitor.com'} value={value} onChange={(event) => setCompetitors((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} maxLength={2048} required={index === 0} disabled={pending} /></span>
          </label>)}
        </div>
        <div className="competitor-submit-row"><button className="button button-lime" type="submit" disabled={pending || !siteUrl.trim() || !competitors[0].trim()}>{pending ? <><LoaderCircle size={15} className="spin" /> Comparing sites</> : <><Search size={15} /> Compare websites</>}</button><span>Homepage-only scan · up to 3 sites · no keyword ranking estimates</span></div>
      </form>

      {error && <p className="competitor-error" role="alert"><CircleAlert size={15} /> {error}</p>}

      {result && primary && <div className="competitor-results" aria-live="polite">
        <div className="competitor-results-head"><div><span className="panel-kicker">TECHNICAL SEO SNAPSHOT</span><h3>How the sites compare</h3></div><span>Live scan · results aren&apos;t saved</span></div>
        <div className="competitor-score-grid">
          {result.sites.map((site, index) => <article className={`competitor-score-card ${index === 0 ? 'competitor-score-card-primary' : ''}`} key={site.websiteUrl}>
            <div className="competitor-site-label"><span className="competitor-site-icon"><Globe2 size={15} /></span><span><b>{index === 0 ? 'Your site' : `Competitor ${index}`}</b><small>{hostLabel(site.websiteUrl)}</small></span></div>
            <div className="competitor-score-line"><strong className={scoreTone(site.score)}>{site.score}</strong><span>/100</span><span className="competitor-pages">{site.pagesScanned} homepage checked</span></div>
            <div className="competitor-score-track" role="img" aria-label={`${hostLabel(site.websiteUrl)} technical SEO score ${site.score} out of 100`}><span style={{ width: `${site.score}%` }} /></div>
            <div className="competitor-findings"><BarChart3 size={13} /> {site.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').length} high-priority technical checks</div>
            {site.partial && <small className="competitor-partial">Some checks were incomplete.</small>}
          </article>)}
        </div>

        {bestOpportunity && <div className="competitor-opportunity" role="status"><span className="competitor-opportunity-icon"><ArrowUp size={15} /></span><p><b>Largest gap: {bestOpportunity.label}</b><span>Your score is {bestOpportunity.gap} points below the competitor average on this homepage check. Review your own scan findings for specific fixes.</span></p></div>}

        <div className="competitor-dimensions-wrap"><table className="competitor-dimensions"><caption className="sr-only">Technical SEO category score comparison for scanned websites</caption><thead><tr><th scope="col">Audit dimension</th>{result.sites.map((site, index) => <th scope="col" key={site.websiteUrl}>{index === 0 ? 'Your site' : `Competitor ${index}`}</th>)}</tr></thead><tbody>{dimensions.map((dimension) => <tr key={dimension.id}><th scope="row">{dimension.label}</th>{result.sites.map((site) => {
          const score = site.scoreBreakdown.dimensions.find((item) => item.id === dimension.id)?.score
          return <td key={site.websiteUrl}>{score === null || score === undefined ? '—' : <span className={scoreTone(score)}>{score}</span>}</td>
        })}</tr>)}</tbody></table></div>
        <p className="competitor-disclaimer"><ArrowDown size={13} /> These are technical homepage checks—not Google rankings, traffic, backlinks, or keyword data. Scores are directional and reflect pages visible to the scanner.</p>
      </div>}
    </section>
  )
}
