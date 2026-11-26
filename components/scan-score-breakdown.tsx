'use client'

import type { SeoFinding } from '@/lib/db/schema'
import { calculateSeoScoreBreakdown } from '@/lib/seo/scoring'

export function ScanScoreBreakdown({ findings }: { findings: SeoFinding[] }) {
  const breakdown = calculateSeoScoreBreakdown(findings)
  const scoreCards = [
    { label: 'SEO score', value: breakdown.seoScore, detail: 'Technical, on-page, response, and schema signals' },
    { label: 'GEO readiness', value: breakdown.geoScore, detail: 'AI crawler access, answer structure, and entity signals' },
  ]

  return (
    <section className="scan-score-breakdown" aria-label="Score explanation">
      <div className="scan-score-summary">
        {scoreCards.map((card) => (
          <article className="scan-score-card" key={card.label}>
            <span className="panel-kicker">{card.label}</span>
            <strong>{card.value === null ? '—' : card.value}<small>{card.value === null ? '' : '/100'}</small></strong>
            <p>{card.detail}</p>
          </article>
        ))}
      </div>
      <div className="scan-score-dimensions">
        {breakdown.dimensions.filter((dimension) => dimension.score !== null).map((dimension) => (
          <div className="scan-dimension" key={dimension.id}>
            <div className="scan-dimension-heading"><span>{dimension.label}</span><strong>{dimension.score}<small>/100</small></strong></div>
            <div
              className="scan-dimension-meter"
              role="progressbar"
              aria-label={`${dimension.label} score`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={dimension.score ?? 0}
            ><span style={{ width: `${dimension.score ?? 0}%` }} /></div>
            <small>{dimension.findings} {dimension.findings === 1 ? 'issue' : 'issues'}</small>
          </div>
        ))}
      </div>
      <p className="scan-score-caveat">Scores reflect checks on fetched HTML. Response time is not a Core Web Vital; keyword positions, Google Business Profile data, and actual AI citations are not measured by this scan.</p>
    </section>
  )
}
