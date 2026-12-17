'use client'

import { FormEvent, useEffect, useState } from 'react'
import { BellRing, CheckCircle2, Globe2, Loader2, Lock, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import type { DomainSslReport } from '@/lib/seo/domain-ssl'

type SavedProject = { id: string; websiteUrl: string }

type WatchedMonitor = {
  id: string
  domain: string
  domainAlarmDays: number
  sslAlarmDays: number
  report: DomainSslReport | null
}

type Props = {
  userId: string
  projects: SavedProject[]
  initialUrl?: string
}

function formatExpiryDate(iso: string | null) {
  if (!iso) return 'Unavailable'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso))
}

function statusBadge(status: 'healthy' | 'alarm' | 'expired' | 'unavailable', days: number | null) {
  if (status === 'expired') {
    return { label: 'EXPIRED', cls: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]' }
  }
  if (status === 'alarm') {
    return { label: `ALARM · ${days}d left`, cls: 'bg-[#fefce8] text-[#854d0e] border-[#fde047]' }
  }
  if (status === 'healthy') {
    return { label: `${days}d remaining`, cls: 'bg-[#f4fae6] text-[#425816] border-[#d8ebaa]' }
  }
  return { label: 'Unavailable', cls: 'bg-[#f4f2ec] text-[#76786f] border-[#deddd5]' }
}

export function DomainSslMonitor({ userId, projects, initialUrl = '' }: Props) {
  const storageKey = `rank-riot-domain-ssl-monitors:${userId}`
  const [domainInput, setDomainInput] = useState(initialUrl)
  const [domainAlarmDays, setDomainAlarmDays] = useState(30)
  const [sslAlarmDays, setSslAlarmDays] = useState(14)
  const [monitors, setMonitors] = useState<WatchedMonitor[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) setMonitors(parsed)
      }
    } catch {
      // ignore invalid storage
    }
  }, [storageKey])

  function persistMonitors(next: WatchedMonitor[]) {
    setMonitors(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // ignore storage quota errors
    }
  }

  async function checkDomainAndSave(targetUrl: string, dAlarm: number, sAlarm: number) {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/domain-ssl', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          websiteUrl: targetUrl.trim(),
          domainAlarmDays: dAlarm,
          sslAlarmDays: sAlarm,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not inspect domain and SSL certificate.')
      const report: DomainSslReport = data.report
      const entry: WatchedMonitor = {
        id: report.hostname,
        domain: report.hostname,
        domainAlarmDays: dAlarm,
        sslAlarmDays: sAlarm,
        report,
      }
      persistMonitors([entry, ...monitors.filter((m) => m.id !== entry.id)])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect domain and SSL certificate.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!domainInput.trim()) return
    await checkDomainAndSave(domainInput, domainAlarmDays, sslAlarmDays)
  }

  function removeMonitor(id: string) {
    persistMonitors(monitors.filter((m) => m.id !== id))
  }

  const triggeredAlarms = monitors.filter(
    (m) => m.report?.domain.alarmTriggered || m.report?.ssl.alarmTriggered
  )

  return (
    <section className="workspace-section" id="domain-ssl-alarms" aria-labelledby="domain-ssl-heading">
      <div className="workspace-section-heading">
        <div>
          <span className="panel-kicker">EXPIRY &amp; CERTIFICATE ALARMS</span>
          <h2 id="domain-ssl-heading">Domain &amp; SSL Certificate Expiry Monitor</h2>
          <p className="text-[12px] text-[#76786f] mt-1">
            Check when your domain registration and SSL certificate expire, and set alarms before expiration so your site never goes offline.
          </p>
        </div>
        <span className={`px-3 py-1 rounded text-[11px] font-black border inline-flex items-center gap-1.5 ${
          triggeredAlarms.length > 0
            ? 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]'
            : 'bg-[#f4fae6] text-[#425816] border-[#d8ebaa]'
        }`}>
          <BellRing size={13} />
          {triggeredAlarms.length} active {triggeredAlarms.length === 1 ? 'alarm' : 'alarms'}
        </span>
      </div>

      {triggeredAlarms.length > 0 && (
        <div className="mt-4 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] space-y-2" role="alert">
          <div className="flex items-center gap-2 text-[12px] font-black text-[#991b1b]">
            <ShieldAlert size={16} /> Expiry Alarm Triggered
          </div>
          {triggeredAlarms.map((item) => (
            <div key={item.id} className="text-[12px] text-[#7f1d1d] space-y-0.5">
              {item.report?.domain.alarmTriggered && (
                <div>
                  <strong>{item.domain}</strong> domain {item.report.domain.status === 'expired' ? 'has expired' : `expires in ${item.report.domain.daysRemaining} days`} ({formatExpiryDate(item.report.domain.expiresAt)}) — within your {item.domainAlarmDays}-day domain alarm.
                </div>
              )}
              {item.report?.ssl.alarmTriggered && (
                <div>
                  <strong>{item.domain}</strong> SSL certificate {item.report.ssl.status === 'expired' ? 'has expired' : `expires in ${item.report.ssl.daysRemaining} days`} ({formatExpiryDate(item.report.ssl.expiresAt)}) — within your {item.sslAlarmDays}-day SSL alarm.
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-[#55574f] block mb-1" htmlFor="expiry-domain-input">
              Website Domain or URL
            </label>
            <div className="relative">
              <Globe2 className="absolute left-3 top-1/2 -translate-y-1/2 text-[#76786f]" size={15} />
              <input
                id="expiry-domain-input"
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="https://example.com"
                className="w-full h-[38px] pl-9 pr-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#55574f] block mb-1" htmlFor="domain-alarm-days">
              Domain Alarm (days before)
            </label>
            <select
              id="domain-alarm-days"
              value={domainAlarmDays}
              onChange={(e) => setDomainAlarmDays(Number(e.target.value))}
              className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white text-[12px] font-bold outline-none"
            >
              <option value={7}>7 days before expiry</option>
              <option value={14}>14 days before expiry</option>
              <option value={30}>30 days before expiry</option>
              <option value={60}>60 days before expiry</option>
              <option value={90}>90 days before expiry</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#55574f] block mb-1" htmlFor="ssl-alarm-days">
              SSL Alarm (days before)
            </label>
            <select
              id="ssl-alarm-days"
              value={sslAlarmDays}
              onChange={(e) => setSslAlarmDays(Number(e.target.value))}
              className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white text-[12px] font-bold outline-none"
            >
              <option value={7}>7 days before expiry</option>
              <option value={14}>14 days before expiry</option>
              <option value={30}>30 days before expiry</option>
              <option value={60}>60 days before expiry</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {projects.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#76786f]">Quick pick:</span>
              {projects.slice(0, 4).map((p) => {
                let label = p.websiteUrl
                try { label = new URL(p.websiteUrl).hostname.replace(/^www\./, '') } catch {}
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDomainInput(p.websiteUrl)}
                    className="px-2 py-0.5 rounded bg-[#f4f2ec] border border-[#deddd5] text-[#171816] font-semibold hover:bg-[#e9e6dc] cursor-pointer"
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          ) : <span />}

          <button
            type="submit"
            disabled={loading}
            className="h-[38px] px-4 bg-[#171816] text-[#c8ff36] rounded text-[12px] font-black hover:bg-[#34352f] transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />}
            <span>{loading ? 'Checking Expiry...' : 'Check & Set Expiry Alarm'}</span>
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-[12px]">
            {error}
          </div>
        )}
      </form>

      {monitors.length > 0 ? (
        <div className="mt-4 space-y-3">
          {monitors.map((item) => {
            const r = item.report
            if (!r) return null
            const domainBadge = statusBadge(r.domain.status, r.domain.daysRemaining)
            const sslBadge = statusBadge(r.ssl.status, r.ssl.daysRemaining)
            return (
              <article key={item.id} className="p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Globe2 size={16} className="text-[#83ab21]" />
                    <strong className="text-[14px] text-[#171816]">{r.hostname}</strong>
                    <span className="text-[11px] text-[#76786f]">(Root: {r.rootDomain})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => checkDomainAndSave(r.hostname, item.domainAlarmDays, item.sslAlarmDays)}
                      disabled={loading}
                      className="px-2.5 py-1 rounded border border-[#deddd5] text-[11px] font-bold hover:bg-[#f4f2ec] cursor-pointer"
                    >
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMonitor(item.id)}
                      className="p-1.5 rounded border border-[#deddd5] text-[#76786f] hover:text-[#991b1b] hover:bg-[#fef2f2] cursor-pointer"
                      aria-label={`Remove ${r.hostname} monitor`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                  {/* Domain Registration Card */}
                  <div className="p-3 rounded bg-[#f8f7f1] border border-[#deddd5] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#171816] flex items-center gap-1.5">
                        <Globe2 size={14} /> Domain Registration
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${domainBadge.cls}`}>
                        {domainBadge.label}
                      </span>
                    </div>
                    <div>Expires: <strong>{formatExpiryDate(r.domain.expiresAt)}</strong></div>
                    <div className="text-[11px] text-[#76786f]">
                      Registrar: {r.domain.registrar || 'RDAP unavailable'} · Alarm: {item.domainAlarmDays} days before
                    </div>
                  </div>

                  {/* SSL Certificate Card */}
                  <div className="p-3 rounded bg-[#f8f7f1] border border-[#deddd5] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#171816] flex items-center gap-1.5">
                        <Lock size={14} /> SSL / TLS Certificate
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${sslBadge.cls}`}>
                        {sslBadge.label}
                      </span>
                    </div>
                    <div>Expires: <strong>{formatExpiryDate(r.ssl.expiresAt)}</strong></div>
                    <div className="text-[11px] text-[#76786f]">
                      Issuer: {r.ssl.issuer || 'Unavailable'} · Alarm: {item.sslAlarmDays} days before
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="mt-4 p-4 rounded-lg bg-[#f8f7f1] border border-[#deddd5] text-[12px] text-[#76786f] flex items-center gap-2">
          <ShieldCheck size={16} className="text-[#83ab21]" />
          <span>No domains monitored yet. Enter a domain above to check its expiration dates and activate alarms.</span>
        </div>
      )}
    </section>
  )
}
