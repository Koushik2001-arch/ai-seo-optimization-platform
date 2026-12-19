import type { SeoFinding } from '@/lib/db/schema'

export type DriftComparison = {
  baselineScore: number
  currentScore: number
  scoreDelta: number
  newIssues: SeoFinding[]
  resolvedIssues: SeoFinding[]
  status: 'improved' | 'regressed' | 'unchanged'
}

export function compareScanWithBaseline(
  baseline: { score: number; findings: SeoFinding[] },
  current: { score: number; findings: SeoFinding[] }
): DriftComparison {
  const baselineIssues = baseline.findings.filter((f) => f.severity !== 'good')
  const currentIssues = current.findings.filter((f) => f.severity !== 'good')
  const keyOf = (f: SeoFinding) => `${f.id}::${f.url}`
  const baselineKeys = new Set(baselineIssues.map(keyOf))
  const currentKeys = new Set(currentIssues.map(keyOf))

  const newIssues = currentIssues.filter((f) => !baselineKeys.has(keyOf(f)))
  const resolvedIssues = baselineIssues.filter((f) => !currentKeys.has(keyOf(f)))
  const scoreDelta = current.score - baseline.score
  const status = scoreDelta > 0 ? 'improved' : scoreDelta < 0 ? 'regressed' : 'unchanged'

  return {
    baselineScore: baseline.score,
    currentScore: current.score,
    scoreDelta,
    newIssues,
    resolvedIssues,
    status,
  }
}

export type BusinessFactsGuardResult = {
  passed: boolean
  mismatches: Array<{ field: string; expected: string; detail: string }>
}

export function checkBusinessFactsGuard(
  html: string,
  facts: { businessName?: string; phone?: string; address?: string; hours?: string }
): BusinessFactsGuardResult {
  const mismatches: BusinessFactsGuardResult['mismatches'] = []
  const normalizedHtml = html.replace(/\s+/g, ' ').toLowerCase()

  if (facts.phone?.trim()) {
    const digits = facts.phone.replace(/\D/g, '')
    const htmlDigits = html.replace(/\D/g, '')
    if (digits.length >= 7 && !htmlDigits.includes(digits.slice(-10))) {
      mismatches.push({
        field: 'phone',
        expected: facts.phone,
        detail: `Confirmed phone number (${facts.phone}) was not found on the page.`,
      })
    }
  }
  if (facts.businessName?.trim() && !normalizedHtml.includes(facts.businessName.trim().toLowerCase())) {
    mismatches.push({
      field: 'businessName',
      expected: facts.businessName,
      detail: `Confirmed business name "${facts.businessName}" was not found on the page.`,
    })
  }
  if (facts.hours?.trim() && !normalizedHtml.includes(facts.hours.trim().toLowerCase())) {
    mismatches.push({
      field: 'hours',
      expected: facts.hours,
      detail: `Confirmed opening hours "${facts.hours}" were not detected on the page.`,
    })
  }

  return { passed: mismatches.length === 0, mismatches }
}

export function buildWhatsAppApprovalLink(
  whatsappNumber: string,
  summary: string,
  approvalUrl: string
): string {
  const digits = whatsappNumber.replace(/\D/g, '')
  const text = `Rank Riot Fix Summary:\n${summary.slice(0, 400)}\n\nReview & approve here: ${approvalUrl}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export function compareRoutesForRedesign(
  oldUrls: string[],
  newUrls: string[]
): Array<{ from: string; suggestedTo: string; status: 301 }> {
  const toPath = (raw: string) => {
    try {
      return new URL(raw).pathname.replace(/\/+$/, '') || '/'
    } catch {
      return raw.trim().replace(/\/+$/, '') || '/'
    }
  }
  const newPaths = new Set(newUrls.map(toPath))
  const redirects: Array<{ from: string; suggestedTo: string; status: 301 }> = []

  for (const oldRaw of oldUrls) {
    const oldPath = toPath(oldRaw)
    if (newPaths.has(oldPath)) continue
    const lastSeg = oldPath.split('/').filter(Boolean).pop() ?? ''
    const tokens = lastSeg.toLowerCase().split(/[-_]+/).filter((t) => t.length >= 3 && t !== 'old' && t !== 'new')
    const bestMatch = [...newPaths].find((p) => {
      const lp = p.toLowerCase()
      return (lastSeg && lp.includes(lastSeg.toLowerCase())) || tokens.some((t) => lp.includes(t))
    })
    redirects.push({
      from: oldPath,
      suggestedTo: bestMatch ?? '/',
      status: 301,
    })
  }
  return redirects
}

export type FestivalReminder = {
  id: string
  name: string
  month: number
  day: number
  daysUntil: number
  prompt: string
}

const FESTIVALS: Array<{ id: string; name: string; month: number; day: number }> = [
  { id: 'sankranti', name: 'Makar Sankranti / Pongal', month: 1, day: 14 },
  { id: 'ugadi', name: 'Ugadi', month: 3, day: 29 },
  { id: 'independence-day', name: 'Independence Day', month: 8, day: 15 },
  { id: 'ganesh-chaturthi', name: 'Ganesh Chaturthi', month: 9, day: 6 },
  { id: 'dasara', name: 'Dussehra / Dasara', month: 10, day: 12 },
  { id: 'diwali', name: 'Diwali', month: 11, day: 1 },
  { id: 'christmas', name: 'Christmas & New Year', month: 12, day: 25 },
]

export function getUpcomingFestivalReminders(now: Date = new Date(), windowDays = 21): FestivalReminder[] {
  const year = now.getUTCFullYear()
  const reminders: FestivalReminder[] = []

  for (const fest of FESTIVALS) {
    let target = new Date(Date.UTC(year, fest.month - 1, fest.day))
    if (target.getTime() < now.getTime() - 86_400_000) {
      target = new Date(Date.UTC(year + 1, fest.month - 1, fest.day))
    }
    const daysUntil = Math.ceil((target.getTime() - now.getTime()) / 86_400_000)
    if (daysUntil >= 0 && daysUntil <= windowDays) {
      reminders.push({
        ...fest,
        daysUntil,
        prompt: `${fest.name} is in ${daysUntil} day(s). Update your website holiday hours and festival offers.`,
      })
    }
  }
  return reminders.sort((a, b) => a.daysUntil - b.daysUntil)
}

export type ReportLanguage = 'en' | 'te' | 'hi'

const REPORT_LABELS: Record<ReportLanguage, { title: string; scoreLabel: string; topIssuesLabel: string; nextStepLabel: string }> = {
  en: {
    title: 'Website SEO & Protection Report',
    scoreLabel: 'Overall SEO Score',
    topIssuesLabel: 'Top Issues Found',
    nextStepLabel: 'Recommended Next Step',
  },
  te: {
    title: 'వెబ్‌సైట్ SEO మరియు రక్షణ నివేదిక',
    scoreLabel: 'మొత్తం SEO స్కోర్',
    topIssuesLabel: 'గుర్తించిన ముఖ్యమైన సమస్యలు',
    nextStepLabel: 'సూచించిన తదుపరి చర్య',
  },
  hi: {
    title: 'वेबसाइट SEO और सुरक्षा रिपोर्ट',
    scoreLabel: 'कुल SEO स्कोर',
    topIssuesLabel: 'प्रमुख समस्याएँ',
    nextStepLabel: 'अगला सुझाया गया कदम',
  },
}

export function formatLocalizedReportSummary(
  language: ReportLanguage,
  input: { websiteUrl: string; score: number; topIssues: string[] }
) {
  const labels = REPORT_LABELS[language]
  return {
    language,
    labels,
    websiteUrl: input.websiteUrl,
    score: input.score,
    topIssues: input.topIssues.slice(0, 3),
  }
}

export type BeforeAfterProof = {
  beforeScore: number
  afterScore: number
  scoreDelta: number
  beforeClicks: number
  afterClicks: number
  clicksDelta: number
  beforeImpressions: number
  afterImpressions: number
  impressionsDelta: number
}

export function buildBeforeAfterProof(input: {
  beforeScore: number
  afterScore: number
  beforeClicks?: number
  afterClicks?: number
  beforeImpressions?: number
  afterImpressions?: number
}): BeforeAfterProof {
  const beforeClicks = input.beforeClicks ?? 0
  const afterClicks = input.afterClicks ?? 0
  const beforeImpressions = input.beforeImpressions ?? 0
  const afterImpressions = input.afterImpressions ?? 0
  return {
    beforeScore: input.beforeScore,
    afterScore: input.afterScore,
    scoreDelta: input.afterScore - input.beforeScore,
    beforeClicks,
    afterClicks,
    clicksDelta: afterClicks - beforeClicks,
    beforeImpressions,
    afterImpressions,
    impressionsDelta: afterImpressions - beforeImpressions,
  }
}

export type EeatCitabilityJudgement = {
  isJudgement: true
  modelUsed: string
  eeatNotes: string[]
  citabilityNotes: string[]
}

export function buildEeatCitabilityJudgementPrompt(input: { websiteUrl: string; htmlSnippet: string }) {
  return {
    isJudgement: true as const,
    systemPrompt: [
      'You are an SEO & GEO editorial reviewer. Label your response clearly as subjective judgement, not a guaranteed ranking signal.',
      'Evaluate E-E-A-T (author/business identity, contact clarity, evidence) and AI citability (concise direct answers).',
    ].join(' '),
    userPrompt: `Website: ${input.websiteUrl}\nContent excerpt:\n${input.htmlSnippet.slice(0, 3000)}`,
  }
}
