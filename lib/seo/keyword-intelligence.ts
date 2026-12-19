export type SearchConsoleQueryPageRow = {
  query: string
  page: string
  clicks: number
  impressions: number
  position: number
}

export type CannibalizationUrlEntry = {
  page: string
  clicks: number
  impressions: number
  position: number
  impressionSharePct: number
}

export type CannibalizationIssue = {
  query: string
  severity: 'high' | 'medium'
  totalClicks: number
  totalImpressions: number
  primaryUrl: string
  competingUrls: CannibalizationUrlEntry[]
  recommendation: string
}

export type ShareOfVoiceEntry = {
  domain: string
  impressions: number
  clicks: number
  avgPosition: number
  trackedKeywords: number
  visibilityScore: number
  sharePct: number
  isTarget: boolean
}

export type ShareOfVoiceReport = {
  targetDomain: string
  targetSharePct: number
  totalMarketVisibility: number
  entries: ShareOfVoiceEntry[]
}

/**
 * Detects queries where 2+ distinct URLs on the same site compete for impressions.
 */
export function analyzeKeywordCannibalization(
  rows: SearchConsoleQueryPageRow[],
  options: { minTotalImpressions?: number } = {},
): CannibalizationIssue[] {
  const minTotalImpressions = options.minTotalImpressions ?? 10
  const byQuery = new Map<string, Map<string, { clicks: number; impressions: number; weightedPos: number }>>()

  for (const row of rows) {
    const query = row.query.trim().toLowerCase()
    const page = row.page.trim()
    if (!query || !page) continue

    let pagesMap = byQuery.get(query)
    if (!pagesMap) {
      pagesMap = new Map()
      byQuery.set(query, pagesMap)
    }
    const existing = pagesMap.get(page) ?? { clicks: 0, impressions: 0, weightedPos: 0 }
    const impressions = Math.max(0, row.impressions)
    existing.clicks += Math.max(0, row.clicks)
    existing.impressions += impressions
    existing.weightedPos += Math.max(1, row.position) * Math.max(1, impressions)
    pagesMap.set(page, existing)
  }

  const issues: CannibalizationIssue[] = []
  for (const [query, pagesMap] of byQuery.entries()) {
    if (pagesMap.size < 2) continue

    let totalClicks = 0
    let totalImpressions = 0
    for (const stats of pagesMap.values()) {
      totalClicks += stats.clicks
      totalImpressions += stats.impressions
    }
    if (totalImpressions < minTotalImpressions) continue

    const competingUrls: CannibalizationUrlEntry[] = [...pagesMap.entries()]
      .map(([page, stats]) => ({
        page,
        clicks: stats.clicks,
        impressions: stats.impressions,
        position: Number((stats.weightedPos / Math.max(1, stats.impressions)).toFixed(1)),
        impressionSharePct: Math.round((stats.impressions / totalImpressions) * 100),
      }))
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks)

    const top = competingUrls[0]
    const second = competingUrls[1]
    const isCloseSplit = second.impressionSharePct >= 25 || (top.position <= 20 && second.position <= 20)
    const severity: CannibalizationIssue['severity'] = isCloseSplit ? 'high' : 'medium'

    issues.push({
      query,
      severity,
      totalClicks,
      totalImpressions,
      primaryUrl: top.page,
      competingUrls,
      recommendation:
        `Consolidate intent onto ${top.page} (${top.impressionSharePct}% impressions, avg pos ${top.position}) and differentiate or canonicalize ${second.page} (${second.impressionSharePct}% impressions, avg pos ${second.position}).`,
    })
  }

  return issues.sort((a, b) => b.totalImpressions - a.totalImpressions)
}

/**
 * Estimates organic Share of Voice across target domain and competitors using
 * impressions weighted by an approximate rank-position CTR curve.
 */
export function calculateSeoShareOfVoice(
  entries: Array<{
    domain: string
    impressions: number
    clicks: number
    avgPosition: number
    trackedKeywords: number
  }>,
  targetDomain: string,
): ShareOfVoiceReport {
  const cleanTarget = targetDomain.replace(/^www\./i, '').toLowerCase()

  const scored = entries.map((entry) => {
    const pos = Math.max(1, entry.avgPosition || 20)
    const ctrFactor = Math.min(0.35, 0.45 / Math.pow(pos, 0.65))
    const visibilityScore = Math.round(Math.max(0, entry.impressions) * ctrFactor + Math.max(0, entry.clicks))
    const cleanDomain = entry.domain.replace(/^www\./i, '').toLowerCase()
    return {
      domain: cleanDomain,
      impressions: Math.max(0, entry.impressions),
      clicks: Math.max(0, entry.clicks),
      avgPosition: Number(pos.toFixed(1)),
      trackedKeywords: Math.max(0, entry.trackedKeywords),
      visibilityScore,
      isTarget: cleanDomain === cleanTarget,
    }
  })

  const totalMarketVisibility = scored.reduce((sum, item) => sum + item.visibilityScore, 0)
  const normalized: ShareOfVoiceEntry[] = scored
    .map((item) => ({
      ...item,
      sharePct: totalMarketVisibility > 0
        ? Number(((item.visibilityScore / totalMarketVisibility) * 100).toFixed(1))
        : 0,
    }))
    .sort((a, b) => b.sharePct - a.sharePct)

  const targetEntry = normalized.find((item) => item.isTarget)
  return {
    targetDomain: cleanTarget,
    targetSharePct: targetEntry?.sharePct ?? 0,
    totalMarketVisibility,
    entries: normalized,
  }
}
