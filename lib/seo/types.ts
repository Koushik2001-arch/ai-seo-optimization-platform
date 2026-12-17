export type ScanProgress = {
  phase: 'robots' | 'crawl'
  pagesScanned: number
  maxPages: number
  findingsCount: number
  currentUrl?: string
}

export type ScanStreamResult = {
  id: string
  projectId: string
  scannedUrl: string
  score: number
  geoScore: number | null
  pagesScanned: number
  maxPages: number
  partial: boolean
  findings: Array<{
    id: string
    url: string
    title: string
    severity: 'critical' | 'high' | 'medium' | 'low' | 'good'
    evidence: string
    recommendation: string
    category?: 'technical' | 'on-page' | 'performance' | 'structured-data' | 'geo' | 'local'
    element?: string
  }>
  createdAt: string
}
