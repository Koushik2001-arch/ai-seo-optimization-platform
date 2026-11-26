'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, BarChart3, Clock3, CircleAlert, CircleCheck, Globe2, ImagePlus, LoaderCircle, LogOut, Megaphone, Search, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { AccountDeletionPanel } from '@/components/account-deletion-panel'
import { consumeScanResponse } from '@/lib/seo/consume-scan-stream'
import { MAX_SCAN_PAGES } from '@/lib/seo/constants'
import { getProjectScanFreshness } from '@/lib/seo/schedules'
import type { ScanProgress } from '@/lib/seo/types'
import { GoogleSearchConsoleCard } from '@/components/google-search-console-card'
import { GoogleAnalyticsCard } from '@/components/google-analytics-card'
import { ScanScoreBreakdown } from '@/components/scan-score-breakdown'
import { SeoReviewPanel } from '@/components/seo-review-panel'
import { AdsCampaignPlanner } from '@/components/ads-campaign-planner'
import { AdsCreativeStudio } from '@/components/ads-creative-studio'
import { CompetitorInsights } from '@/components/competitor-insights'
import { ShareReportControl } from '@/components/share-report-control'
import { ScanSchedulePanel } from '@/components/scan-schedule-panel'
import { WorkspaceSettings } from '@/components/workspace-settings'
import type { AdsCampaignDraftView, AdsCreativeView, SeoAiReview, SeoContentDraftView, SeoFinding, SeoScanAlertType, SeoScanFrequency, SeoScanScheduleStatus } from '@/lib/db/schema'

type Project = { id: string; websiteUrl: string; lastScannedAt: string | null; latestScore: number | null }
type Scan = { id: string; projectId: string; websiteUrl: string; score: number; pagesScanned: number; findings: SeoFinding[]; createdAt: string; review: SeoAiReview | null; contentDrafts: SeoContentDraftView[]; shareExpiresAt?: string | null; partial?: boolean; maxPages?: number }
type Schedule = { id: string; projectId: string; frequency: SeoScanFrequency; nextRunAt: string; lastRunAt: string | null; lastStatus: SeoScanScheduleStatus; consecutiveFailures: number; lastError: string | null }
type Alert = { id: string; projectId: string; alertType: SeoScanAlertType; message: string; isRead: boolean; createdAt: string }
type Props = { name: string; email: string; userId: string; initialProjects: Project[]; initialScans: Scan[]; initialDrafts: AdsCampaignDraftView[]; initialCreatives: AdsCreativeView[]; initialSchedules: Schedule[]; initialAlerts: Alert[]; initialNow: string; initialUrl?: string; invitationToken?: string; authorizationReturned?: boolean; analyticsAuthorizationReturned?: boolean }
type DestinationScanResult = { id: string; projectId: string; scannedUrl: string; score: number; pagesScanned: number; findings: SeoFinding[]; createdAt: string }

function prettyDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value))
}

function hostLabel(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, '') } catch { return value }
}

export function DashboardWorkspace({ name, email, userId, initialProjects, initialScans, initialDrafts, initialCreatives, initialSchedules, initialAlerts, initialNow, initialUrl = '', invitationToken, authorizationReturned = false, analyticsAuthorizationReturned = false }: Props) {
  const router = useRouter()
  const [url, setUrl] = useState(initialUrl)
  const [projects, setProjects] = useState(initialProjects)
  const [scans, setScans] = useState(initialScans)
  const [activeScan, setActiveScan] = useState<Scan | null>(null)
  const [pending, setPending] = useState(false)
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null)
  const [error, setError] = useState('')

  async function runScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setActiveScan(null)
    setScanProgress({ phase: 'robots', pagesScanned: 0, maxPages: MAX_SCAN_PAGES, findingsCount: 0 })
    setPending(true)
    try {
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      })
      const result = await consumeScanResponse(response, setScanProgress)
      const scan: Scan = {
        id: result.id,
        projectId: result.projectId,
        websiteUrl: result.scannedUrl,
        score: result.score,
        pagesScanned: result.pagesScanned,
        findings: result.findings,
        createdAt: result.createdAt,
        review: null,
        contentDrafts: [],
        partial: result.partial,
        maxPages: result.maxPages,
      }
      setActiveScan(scan)
      setScans((current) => [scan, ...current].slice(0, 20))
      setProjects((current) => {
        const existing = current.find((project) => project.id === scan.projectId)
        if (existing) return current.map((project) => project.id === scan.projectId ? { ...project, lastScannedAt: scan.createdAt, latestScore: scan.score } : project)
        return [{ id: scan.projectId, websiteUrl: scan.websiteUrl, lastScannedAt: scan.createdAt, latestScore: scan.score }, ...current]
      })
      setUrl(scan.websiteUrl)
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'The live scan could not be completed.')
    } finally {
      setPending(false)
      setScanProgress(null)
    }
  }

  function syncReview(scanId: string, review: SeoAiReview) {
    setActiveScan((current) => current?.id === scanId ? { ...current, review } : current)
    setScans((current) => current.map((scan) => scan.id === scanId ? { ...scan, review } : scan))
  }

  function syncContentDrafts(scanId: string, contentDrafts: SeoContentDraftView[]) {
    setActiveScan((current) => current?.id === scanId ? { ...current, contentDrafts } : current)
    setScans((current) => current.map((scan) => scan.id === scanId ? { ...scan, contentDrafts } : scan))
  }

  function syncShareExpiry(scanId: string, shareExpiresAt: string | null) {
    setActiveScan((current) => current?.id === scanId ? { ...current, shareExpiresAt } : current)
    setScans((current) => current.map((scan) => scan.id === scanId ? { ...scan, shareExpiresAt } : scan))
  }

  function syncDestinationScan(result: DestinationScanResult) {
    const scan: Scan = { ...result, websiteUrl: result.scannedUrl, review: null, contentDrafts: [] }
    setScans((current) => [scan, ...current.filter((entry) => entry.id !== scan.id)].slice(0, 20))
    setProjects((current) => {
      if (current.some((project) => project.id === scan.projectId)) {
        return current.map((project) => project.id === scan.projectId
          ? { ...project, lastScannedAt: scan.createdAt, latestScore: scan.score }
          : project)
      }
      return [{ id: scan.projectId, websiteUrl: scan.websiteUrl, lastScannedAt: scan.createdAt, latestScore: scan.score }, ...current]
    })
  }

  async function signOut() {
    await authClient.signOut()
    router.replace('/')
    router.refresh()
  }

  const freshnessNow = new Date(initialNow)
  const scheduleByProject = new Map(initialSchedules.map((schedule) => [schedule.projectId, schedule]))
  const criticalCount = activeScan?.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').length ?? 0
  const findingGroups = activeScan ? [
    { title: 'Fix first', detail: 'Critical and high-impact issues that can block visibility.', findings: activeScan.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high') },
    { title: 'Fix next', detail: 'Improvements with a meaningful but less urgent impact.', findings: activeScan.findings.filter((finding) => finding.severity === 'medium') },
    { title: 'Nice to have', detail: 'Lower-priority opportunities and cleanup.', findings: activeScan.findings.filter((finding) => finding.severity === 'low') },
    { title: 'Already passing', detail: 'Positive checks observed in the fetched HTML.', findings: activeScan.findings.filter((finding) => finding.severity === 'good') },
  ].filter((group) => group.findings.length > 0) : []

  return (
    <main className="workspace-shell">
      <aside className="workspace-sidebar">
        <a className="wordmark workspace-brand" href="/" aria-label="Rank Riot home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
        <div className="workspace-owner"><div className="workspace-avatar">{name.slice(0, 1).toUpperCase()}</div><div><b>{name}</b><small>Personal workspace</small></div></div>
        <span className="workspace-nav-label">WORKSPACE</span>
        <nav className="workspace-nav" aria-label="Workspace navigation">
          <a className="workspace-nav-active" href="#overview"><Activity size={17} /> Overview</a>
          <a href="#websites"><Globe2 size={17} /> Websites <span>{projects.length}</span></a>
          <a href="#reports"><Search size={17} /> Scan reports <span>{scans.length}</span></a>
          <a href="#scheduled-scans"><Clock3 size={17} /> Monitoring</a>
          <a href="#search-console"><BarChart3 size={17} /> Keyword rankings</a>
          <a href="#competitor-insights"><Globe2 size={17} /> Competitor insights</a>
          <a href="#google-analytics"><BarChart3 size={17} /> Analytics</a>
          <a href="#ads"><Megaphone size={17} /> Ads planner <span>{initialDrafts.length}</span></a>
          <a href="#ads-creatives"><ImagePlus size={17} /> Creative studio <span>{initialCreatives.length}</span></a>
          <a href="#team"><Users size={17} /> Workspace members</a>
          <a href="/admin"><Sparkles size={17} /> Agency view <ArrowUpRight size={13} /></a>
          <a href="#profile"><ShieldCheck size={17} /> Account &amp; privacy</a>
        </nav>
        <div className="workspace-sidebar-bottom">
          <div className="workspace-security"><ShieldCheck size={16} /><span><b>Your data is private</b><small>Only your account can see these reports.</small></span></div>
          <button className="workspace-logout" onClick={signOut}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>

      <section className="workspace-main" id="overview">
        <header className="workspace-topbar"><div><span className="workspace-breadcrumb">Your workspace</span><span className="workspace-separator">/</span> Overview</div><a className="workspace-profile" href="#profile">{name.slice(0, 1).toUpperCase()}</a></header>
        <div className="workspace-content">
          <div className="workspace-welcome"><div><span className="panel-kicker">LIVE WEBSITE INTELLIGENCE</span><h1>Let&apos;s make your site easier to find.</h1><p>Run a robots-aware crawl of up to 50 public pages, keep every report, and work through evidence-backed fixes.</p></div><span className="workspace-live"><i /> PRIVATE WORKSPACE</span></div>

          <section className="workspace-scan-card" aria-labelledby="scan-heading">
            <div className="workspace-scan-copy"><span className="workspace-step">START WITH A LIVE CRAWL</span><h2 id="scan-heading">What should we scan?</h2><p>Rank Riot respects robots.txt, follows same-site links and sitemaps, and checks up to 50 public HTML pages. Your report is saved to this account.</p></div>
            <form className="workspace-scan-form" onSubmit={runScan}>
              <label className="sr-only" htmlFor="workspace-url">Website address</label>
              <Globe2 size={18} aria-hidden="true" />
              <input id="workspace-url" type="url" inputMode="url" autoComplete="url" placeholder="https://yourwebsite.com" value={url} onChange={(event) => setUrl(event.target.value)} required maxLength={2048} disabled={pending} />
              <button className="button button-lime" disabled={pending}>{pending ? <><LoaderCircle className="spin" size={16} /> Scanning</> : <>Run live scan <ArrowRight size={16} /></>}</button>
            </form>
            {pending && <div className="scan-progress" role="status"><span className="scan-progress-bar" /><span>{scanProgress?.phase === 'crawl' ? `Checking page ${scanProgress.pagesScanned} of ${scanProgress.maxPages} · ${scanProgress.findingsCount} findings so far${scanProgress.currentUrl ? ` · ${hostLabel(scanProgress.currentUrl)}` : ''}…` : 'Checking robots.txt and sitemap before the crawl…'}</span></div>}
            {error && <p className="workspace-error" role="alert"><CircleAlert size={16} /> {error}</p>}
          </section>

          <CompetitorInsights siteUrl={url} onSiteUrlChange={setUrl} />
          <GoogleSearchConsoleCard authorizationReturned={authorizationReturned} />
          <GoogleAnalyticsCard authorizationReturned={analyticsAuthorizationReturned} />
          <AdsCampaignPlanner initialDrafts={initialDrafts} onDestinationChecked={syncDestinationScan} />
          <AdsCreativeStudio userId={userId} initialCreatives={initialCreatives} />

          {activeScan && <section className="live-report" aria-live="polite" aria-labelledby="live-report-title">
            <div className="live-report-head"><div><span className="panel-kicker">COMPLETED {prettyDate(activeScan.createdAt).toUpperCase()}</span><h2 id="live-report-title">Live scan · {hostLabel(activeScan.websiteUrl)}</h2></div><div className="report-header-actions"><a className="report-print-button" href={`/api/seo-fix-pack?scanId=${encodeURIComponent(activeScan.id)}`}><ArrowDownToLine size={15} /> Download fix pack</a><button className="report-print-button" type="button" onClick={() => window.print()}><ArrowDownToLine size={15} /> Print / save PDF</button><div className="live-score"><span>SEO score</span><strong>{activeScan.score}</strong><span>/100</span></div></div></div>
            <ShareReportControl key={activeScan.id} scanId={activeScan.id} initialExpiresAt={activeScan.shareExpiresAt ?? null} onShareChange={(expiresAt) => syncShareExpiry(activeScan.id, expiresAt)} />
            <ScanScoreBreakdown findings={activeScan.findings} />
            <div className="live-report-summary"><span><CircleCheck size={15} /> {activeScan.partial ? `Partial crawl · ${activeScan.pagesScanned} of ${activeScan.maxPages ?? MAX_SCAN_PAGES} pages checked` : `${activeScan.pagesScanned} ${activeScan.pagesScanned === 1 ? 'page' : 'pages'} checked`}</span><span><CircleAlert size={15} /> {criticalCount} high-priority {criticalCount === 1 ? 'issue' : 'issues'}</span></div>
            <div className="finding-groups">{findingGroups.map((group) => <section className="finding-group" key={group.title} aria-label={group.title}><header><div><h3>{group.title}</h3><p>{group.detail}</p></div><span>{group.findings.length}</span></header><div className="finding-list">{group.findings.map((finding) => <article className={`finding-card finding-${finding.severity}`} key={finding.id}><div className="finding-title-row"><span className="finding-indicator" /><h4>{finding.title}</h4><span className="finding-severity">{finding.severity}</span></div><small className="finding-category">{finding.category ?? 'on-page'}{finding.element ? ` · ${finding.element}` : ''}</small><p>{finding.evidence}</p><div className="finding-recommendation"><b>Next step</b><span>{finding.recommendation}</span></div></article>)}</div></section>)}</div>
            <SeoReviewPanel key={activeScan.id} scanId={activeScan.id} findings={activeScan.findings} initialReview={activeScan.review} initialContentDrafts={activeScan.contentDrafts} onReviewChange={(review) => syncReview(activeScan.id, review)} onContentDraftsChange={(drafts) => syncContentDrafts(activeScan.id, drafts)} />
          </section>}

          <section className="workspace-section" id="websites"><div className="workspace-section-heading"><div><span className="panel-kicker">YOUR SITES</span><h2>Websites</h2></div><span className="workspace-count">{projects.length} saved</span></div>
            {projects.length ? <div className="workspace-project-list">{projects.map((project) => {
              const freshness = getProjectScanFreshness(project.lastScannedAt, scheduleByProject.get(project.id), freshnessNow)
              return <article className="workspace-project-row" key={project.id}><div className="project-favicon"><Globe2 size={17} /></div><div className="project-info"><a href={project.websiteUrl} target="_blank" rel="noreferrer">{hostLabel(project.websiteUrl)} <ArrowUpRight size={12} /></a><small>Last scan {project.lastScannedAt ? prettyDate(project.lastScannedAt) : 'Not scanned yet'}</small><span className={`schedule-status schedule-status-${freshness.tone}`} aria-label={`Scan freshness: ${freshness.label}`}>{freshness.label}</span></div><div className="project-score"><b>{project.latestScore ?? '—'}</b>{project.latestScore !== null && <span>/100</span>}</div><button className="project-rescan" onClick={() => { setUrl(project.websiteUrl); document.getElementById('workspace-url')?.focus() }}>Scan again</button></article>
            })}</div> : <div className="workspace-empty"><Globe2 size={22} /><p>Your saved sites will appear here after the first scan.</p></div>}
          </section>

          <ScanSchedulePanel projects={projects} schedules={initialSchedules} alerts={initialAlerts} />
          <WorkspaceSettings inviteToken={invitationToken} />

          <section className="workspace-section" id="reports"><div className="workspace-section-heading"><div><span className="panel-kicker">REAL CRAWL HISTORY</span><h2>Recent reports</h2></div><span className="workspace-count">{scans.length} saved</span></div>
            <nav className="report-export-actions" aria-label="Download scan summaries"><a className="report-print-button" href="/api/seo-reports?period=weekly"><ArrowDownToLine size={14} /> Weekly · 7 days CSV</a><a className="report-print-button" href="/api/seo-reports?period=monthly"><ArrowDownToLine size={14} /> Monthly · 30 days CSV</a></nav>
            {scans.length ? <div className="workspace-report-list">{scans.map((scan) => <button className="workspace-report-row" key={scan.id} onClick={() => { setActiveScan(scan); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><span className="report-score">{scan.score}</span><span className="report-summary"><b>{hostLabel(scan.websiteUrl)}</b><small>{scan.pagesScanned} pages · {scan.findings.length} findings</small></span><time>{prettyDate(scan.createdAt)}</time><ArrowRight size={15} /></button>)}</div> : <div className="workspace-empty"><Search size={22} /><p>Your live scan reports will be saved here. Nothing here is sample data.</p></div>}
          </section>

          <section className="workspace-section" id="profile" aria-labelledby="account-settings-title">
            <div className="workspace-section-heading"><div><span className="panel-kicker">ACCOUNT AND PRIVACY</span><h2 id="account-settings-title">Account settings</h2></div></div>
            <p className="account-settings-email">Signed in as <strong>{email}</strong></p>
            <AccountDeletionPanel email={email} />
          </section>

          <footer className="workspace-footer"><span><ShieldCheck size={14} /> Scan results are technical checks of public pages, not a promise of search ranking.</span><a href="/">Back to Rank Riot <ArrowUpRight size={12} /></a></footer>
        </div>
      </section>
    </main>
  )
}
