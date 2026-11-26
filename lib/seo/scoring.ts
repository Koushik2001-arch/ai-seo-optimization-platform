import type { SeoFinding, SeoFindingCategory } from '@/lib/db/schema'

export type ScoreDimension = {
  id: SeoFindingCategory
  label: string
  score: number | null
  findings: number
}

export type SeoScoreBreakdown = {
  seoScore: number
  geoScore: number | null
  localScore: number | null
  dimensions: ScoreDimension[]
}

const dimensionLabels: Record<SeoFindingCategory, string> = {
  technical: 'Technical',
  'on-page': 'On-page',
  performance: 'Performance',
  'structured-data': 'Structured data',
  geo: 'AI visibility readiness',
  local: 'Local signals',
}

const scorePenalties = {
  critical: 30,
  high: 20,
  medium: 10,
  low: 4,
  good: 0,
} satisfies Record<SeoFinding['severity'], number>

const seoWeights: Partial<Record<SeoFindingCategory, number>> = {
  technical: 0.3,
  'on-page': 0.35,
  performance: 0.2,
  'structured-data': 0.15,
}

function categoryOf(finding: SeoFinding): SeoFindingCategory {
  if (finding.category) return finding.category
  if (/schema|structured/i.test(finding.id)) return 'structured-data'
  if (/slow|viewport/i.test(finding.id)) return 'performance'
  if (/https|http-status|canonical|noindex|robots|sitemap/i.test(finding.id)) return 'technical'
  return 'on-page'
}

function scoreForCategory(findings: SeoFinding[], category: SeoFindingCategory) {
  const pages = new Map<string, number>()
  for (const finding of findings) {
    if (categoryOf(finding) !== category || finding.severity === 'good') continue
    pages.set(finding.url, (pages.get(finding.url) ?? 0) + scorePenalties[finding.severity])
  }
  if (!pages.size) return { score: null, findings: 0 }
  const pageScores = [...pages.values()].map((penalty) => Math.max(0, 100 - Math.min(100, penalty)))
  return {
    score: Math.round(pageScores.reduce((total, score) => total + score, 0) / pageScores.length),
    findings: findings.filter((finding) => categoryOf(finding) === category && finding.severity !== 'good').length,
  }
}

export function calculateSeoScoreBreakdown(findings: SeoFinding[]): SeoScoreBreakdown {
  const categories: SeoFindingCategory[] = ['technical', 'on-page', 'performance', 'structured-data', 'geo', 'local']
  const dimensions = categories.map((id) => {
    const result = scoreForCategory(findings, id)
    return { id, label: dimensionLabels[id], ...result }
  })
  const dimensionById = new Map(dimensions.map((dimension) => [dimension.id, dimension]))
  const weighted = Object.entries(seoWeights).flatMap(([id, weight]) => {
    const score = dimensionById.get(id as SeoFindingCategory)?.score
    return score === null || score === undefined ? [] : [{ score, weight: weight ?? 0 }]
  })
  const totalWeight = weighted.reduce((total, item) => total + item.weight, 0)
  const seoScore = totalWeight
    ? Math.round(weighted.reduce((total, item) => total + item.score * item.weight, 0) / totalWeight)
    : 0
  return {
    seoScore,
    geoScore: dimensionById.get('geo')?.score ?? null,
    localScore: dimensionById.get('local')?.score ?? null,
    dimensions,
  }
}
