export type SeoReportPeriod = 'weekly' | 'monthly'

export type SeoReportScan = {
  websiteUrl: string
  score: number
  pagesScanned: number
  findings: unknown
  createdAt: Date
}

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

export function getSeoReportWindow(period: SeoReportPeriod, now = new Date()) {
  const days = period === 'weekly' ? 7 : 30
  return {
    start: new Date(now.getTime() - days * DAY_IN_MILLISECONDS),
    end: new Date(now),
  }
}

function escapeCsvCell(value: string | number) {
  let text = String(value)
  if (typeof value === 'string' && /^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function buildSeoReportCsv(period: SeoReportPeriod, start: Date, end: Date, scans: SeoReportScan[]) {
  const rows = new Map<string, SeoReportScan[]>()
  for (const scan of scans) {
    const projectScans = rows.get(scan.websiteUrl) ?? []
    projectScans.push(scan)
    rows.set(scan.websiteUrl, projectScans)
  }

  const header = ['period', 'period_start_utc', 'period_end_utc', 'website', 'scans', 'first_score', 'latest_score', 'score_delta', 'average_score', 'pages_scanned', 'findings']
  const output = [header.map(escapeCsvCell).join(',')]
  for (const [websiteUrl, projectScans] of rows) {
    const firstScore = projectScans[0].score
    const latestScore = projectScans[projectScans.length - 1].score
    const averageScore = Math.round(projectScans.reduce((total, scan) => total + scan.score, 0) / projectScans.length)
    const pagesScanned = projectScans.reduce((total, scan) => total + scan.pagesScanned, 0)
    const findings = projectScans.reduce((total, scan) => total + (Array.isArray(scan.findings) ? scan.findings.length : 0), 0)
    const values = [period, start.toISOString(), end.toISOString(), websiteUrl, projectScans.length, firstScore, latestScore, latestScore - firstScore, averageScore, pagesScanned, findings]
    output.push(values.map(escapeCsvCell).join(','))
  }

  return output.join('\r\n') + '\r\n'
}
