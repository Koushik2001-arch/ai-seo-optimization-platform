import Link from 'next/link'
import { desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, Globe2, Search, ShieldCheck } from 'lucide-react'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoProjects, seoScans } from '@/lib/db/schema'

export default async function AdminPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')

  const [projects, scans] = await Promise.all([
    db.select({ id: seoProjects.id, websiteUrl: seoProjects.websiteUrl, updatedAt: seoProjects.updatedAt })
      .from(seoProjects).where(eq(seoProjects.userId, session.user.id)).orderBy(desc(seoProjects.updatedAt)).limit(100),
    db.select({ score: seoScans.score, createdAt: seoScans.createdAt })
      .from(seoScans).where(eq(seoScans.userId, session.user.id)).orderBy(desc(seoScans.createdAt)).limit(100),
  ])
  const averageScore = scans.length ? Math.round(scans.reduce((sum, scan) => sum + scan.score, 0) / scans.length) : null

  return (
    <main className="agency-page">
      <header className="agency-topbar"><Link className="wordmark" href="/"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></Link><Link className="agency-back" href="/dashboard"><ArrowLeft size={15} /> Client workspace</Link></header>
      <section className="agency-content">
        <div className="agency-intro"><div><span className="panel-kicker">ACCOUNT OVERVIEW · LIVE DATABASE</span><h1>Your growth desk.</h1><p>Only sites and scans owned by {session.user.name || session.user.email} are shown. Figures are computed from saved reports.</p></div><Link className="button button-lime" href="/dashboard">Run a scan <ArrowUpRight size={15} /></Link></div>
        <div className="agency-metrics"><article><span><Globe2 size={17} /> SAVED WEBSITES</span><strong>{projects.length}</strong><small>Owned by your account</small></article><article><span><Search size={17} /> COMPLETED SCANS</span><strong>{scans.length}</strong><small>Saved report history</small></article><article><span><ShieldCheck size={17} /> MEAN SCAN SCORE</span><strong>{averageScore === null ? '—' : `${averageScore}/100`}</strong><small>{averageScore === null ? 'Run your first live scan' : 'Average of saved crawls'}</small></article></div>
        <section className="agency-card"><div className="workspace-section-heading"><div><span className="panel-kicker">CLIENTS / SITES</span><h2>Your websites</h2></div><Link className="agency-small-link" href="/dashboard#workspace-url">Add or scan a site <ArrowUpRight size={13} /></Link></div>
          {projects.length ? <div className="agency-site-list">{projects.map((project) => <article className="agency-site-row" key={project.id}><div className="project-favicon"><Globe2 size={17} /></div><div><b>{project.websiteUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</b><small>Updated {new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(project.updatedAt)}</small></div><Link href={`/dashboard?url=${encodeURIComponent(project.websiteUrl)}`}>Open reports <ArrowUpRight size={13} /></Link></article>)}</div> : <div className="workspace-empty"><Globe2 size={22} /><p>No websites yet. Run a live scan to create your first real report.</p></div>}
        </section>
        <section className="agency-card"><div className="workspace-section-heading"><div><span className="panel-kicker">REAL HISTORY</span><h2>Recent scan activity</h2></div><span className="workspace-count">Last {scans.length} scans</span></div>
          {scans.length ? <div className="agency-activity-list">{scans.slice(0, 10).map((scan, index) => <div className="agency-activity-row" key={`${scan.createdAt.toISOString()}-${index}`}><span className="activity-dot" /><div><b>Website scan completed</b><small>{new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(scan.createdAt)}</small></div><strong>{scan.score}/100</strong></div>)}</div> : <div className="workspace-empty"><Search size={22} /><p>Activity will appear after the first live scan.</p></div>}
        </section>
        <p className="agency-truth-note">Ad spend, customer billing, and search-engine ranking data are not included until their provider accounts are connected. No demo figures are shown.</p>
      </section>
    </main>
  )
}
