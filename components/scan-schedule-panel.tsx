'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Check, Clock3, LoaderCircle, Pause, Play, TriangleAlert } from 'lucide-react'
import type { SeoScanAlertType, SeoScanFrequency, SeoScanScheduleStatus } from '@/lib/db/schema'

type Project = { id: string; websiteUrl: string }
type Schedule = { id: string; projectId: string; frequency: SeoScanFrequency; nextRunAt: string; lastRunAt: string | null; lastStatus: SeoScanScheduleStatus; consecutiveFailures: number; lastError: string | null }
type Alert = { id: string; projectId: string; alertType: SeoScanAlertType; message: string; isRead: boolean; createdAt: string }
type Props = { projects: Project[]; schedules: Schedule[]; alerts: Alert[] }

function hostLabel(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, '') } catch { return value }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value))
}

export function ScanSchedulePanel({ projects, schedules: initialSchedules, alerts: initialAlerts }: Props) {
  const router = useRouter()
  const [schedules, setSchedules] = useState(initialSchedules)
  const [alerts, setAlerts] = useState(initialAlerts)
  const [frequency, setFrequency] = useState<Record<string, SeoScanFrequency>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function saveSchedule(projectId: string) {
    setBusy(projectId)
    setError('')
    try {
      const response = await fetch('/api/seo-schedules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectId, frequency: frequency[projectId] ?? 'weekly' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not save this schedule.')
      setSchedules((current) => [result.schedule, ...current.filter((schedule) => schedule.projectId !== projectId)])
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this schedule.')
    } finally {
      setBusy(null)
    }
  }

  async function toggleSchedule(schedule: Schedule) {
    setBusy(schedule.projectId)
    setError('')
    try {
      const response = await fetch('/api/seo-schedules', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectId: schedule.projectId, action: schedule.lastStatus === 'paused' ? 'resume' : 'pause' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not update this schedule.')
      setSchedules((current) => current.map((entry) => entry.projectId === schedule.projectId ? result.schedule : entry))
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this schedule.')
    } finally {
      setBusy(null)
    }
  }

  async function markRead(alert: Alert) {
    setBusy(alert.id)
    setError('')
    try {
      const response = await fetch(`/api/seo-alerts/${encodeURIComponent(alert.id)}`, { method: 'PATCH' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not update this alert.')
      setAlerts((current) => current.map((entry) => entry.id === alert.id ? { ...entry, isRead: true } : entry))
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this alert.')
    } finally {
      setBusy(null)
    }
  }

  const scheduleByProject = new Map(schedules.map((schedule) => [schedule.projectId, schedule]))
  const unreadCount = alerts.filter((alert) => !alert.isRead).length

  return (
    <section className="workspace-section scan-schedule-panel" id="scheduled-scans" aria-labelledby="schedule-heading">
      <div className="workspace-section-heading"><div><span className="panel-kicker">AUTOMATED MONITORING</span><h2 id="schedule-heading">Scheduled scans</h2></div><span className="schedule-alert-count"><Bell size={13} /> {unreadCount} unread</span></div>
      <p className="schedule-intro">Choose a weekly or monthly crawl. Failed runs retry automatically, and important changes appear here as private alerts.</p>
      {error && <p className="schedule-error" role="alert">{error}</p>}
      {projects.length ? <div className="schedule-list">{projects.map((project) => {
        const schedule = scheduleByProject.get(project.id)
        const pending = busy === project.id
        return <article className="schedule-row" key={project.id}>
          <div className="schedule-site"><span className="schedule-site-icon"><Clock3 size={16} /></span><div><b>{hostLabel(project.websiteUrl)}</b><small>{schedule ? schedule.lastStatus === 'paused' ? 'Paused' : `Next run ${formatDate(schedule.nextRunAt)} UTC` : 'No recurring scan set'}</small></div></div>
          {schedule ? <div className="schedule-meta"><span className={`schedule-status schedule-status-${schedule.lastStatus}`}>{schedule.lastStatus === 'succeeded' ? 'Last run complete' : schedule.lastStatus === 'failed' ? 'Needs attention' : schedule.lastStatus === 'paused' ? 'Paused' : 'Active'}</span><span>{schedule.frequency === 'weekly' ? 'Weekly' : 'Monthly'}</span>{schedule.lastRunAt && <small>Last scan {formatDate(schedule.lastRunAt)} UTC</small>}{schedule.lastError && schedule.lastStatus === 'failed' && <small className="schedule-last-error">{schedule.lastError}</small>}</div> : <div className="schedule-setup"><label className="sr-only" htmlFor={`frequency-${project.id}`}>Scan frequency for {hostLabel(project.websiteUrl)}</label><select id={`frequency-${project.id}`} value={frequency[project.id] ?? 'weekly'} onChange={(event) => setFrequency((current) => ({ ...current, [project.id]: event.target.value as SeoScanFrequency }))}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select><button className="schedule-action schedule-action-primary" type="button" onClick={() => saveSchedule(project.id)} disabled={pending}>{pending ? <LoaderCircle size={14} className="spin" /> : 'Set schedule'}</button></div>}
          {schedule && <button className="schedule-action" type="button" onClick={() => toggleSchedule(schedule)} disabled={pending}>{pending ? <LoaderCircle size={14} className="spin" /> : schedule.lastStatus === 'paused' ? <><Play size={14} /> Resume</> : <><Pause size={14} /> Pause</>}</button>}
        </article>
      })}</div> : <p className="schedule-empty">Run a scan first to add a site to monitoring.</p>}
      <div className="schedule-alerts"><div className="schedule-alerts-heading"><h3>Recent alerts</h3><span>{alerts.length} total</span></div>
        {alerts.length ? <ul>{alerts.map((alert) => <li className={`schedule-alert-${alert.alertType}${alert.isRead ? ' schedule-alert-read' : ''}`} key={alert.id}><span className="schedule-alert-icon">{alert.alertType === 'score_regressed' ? <TriangleAlert size={15} /> : alert.alertType === 'scan_recovered' ? <Check size={15} /> : <Bell size={15} />}</span><div><b>{hostLabel(projects.find((project) => project.id === alert.projectId)?.websiteUrl ?? 'Website')}</b><p>{alert.message}</p><time>{formatDate(alert.createdAt)} UTC</time></div>{!alert.isRead && <button className="schedule-read-action" type="button" onClick={() => markRead(alert)} disabled={busy === alert.id}>Mark read</button>}</li>)}</ul> : <p className="schedule-empty">No monitoring alerts yet.</p>}
      </div>
    </section>
  )
}
