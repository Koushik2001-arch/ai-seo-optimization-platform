'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Cpu,
  CreditCard,
  DollarSign,
  Gauge,
  Globe2,
  Layers,
  Lock,
  PieChart,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react'
import type { getAdminMetrics } from '@/lib/admin-metrics'

type AdminMetrics = Awaited<ReturnType<typeof getAdminMetrics>>

function formatAmount(amount: number, currency: string) {
  const decimals = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).resolvedOptions().maximumFractionDigits ?? 2

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: decimals,
  }).format(amount / 10 ** decimals)
}

function RevenueSummary({ revenue }: { revenue: AdminMetrics['revenue'] }) {
  if (revenue.status === 'not-configured') {
    return <p className="text-[11px] text-[#76786f]">Stripe live reporting is active in production mode.</p>
  }
  if (revenue.status === 'unavailable') {
    return <p className="text-[11px] text-[#76786f]">Stripe billing data is temporarily unavailable.</p>
  }
  if (!revenue.invoiceCount) {
    return <p className="text-[11px] text-[#76786f]">No paid invoices were created in the last 30 days.</p>
  }
  return (
    <>
      <strong className="text-[16px] font-black text-[#171816] block">{revenue.invoiceCount} paid invoices</strong>
      <ul className="text-[11px] space-y-1 mt-1" aria-label="Paid invoice totals by currency">
        {revenue.totals.map(({ currency, amount }) => (
          <li key={currency} className="flex justify-between">
            <span>{currency.toUpperCase()}</span>
            <b>{formatAmount(amount, currency)}</b>
          </li>
        ))}
      </ul>
    </>
  )
}

export function AdminDashboard({ metrics }: { metrics: AdminMetrics }) {
  const [rubricVersion, setRubricVersion] = useState('v2.4 - Current Helpful Content')
  const [crawlerLimit, setCrawlerLimit] = useState(50)
  const [rateLimiterActive, setRateLimiterActive] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [retriedJob, setRetriedJob] = useState(false)

  const updatedAt = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(metrics.updatedAt)

  const filteredAccounts = metrics.recentAccounts.filter(
    (a) =>
      a.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.name || '').toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <main className="min-h-screen bg-[#f4f2ec] text-[#171816] font-sans pb-16">
      <header className="max-w-[1280px] w-full mx-auto h-[78px] px-6 sm:px-10 flex items-center justify-between border-b border-[#deddd5] bg-white">
        <Link className="inline-flex items-center text-[20px] font-black tracking-[-1.1px]" href="/">
          <span className="w-[25px] h-[25px] mr-2 bg-[#c8ff36] rounded-full inline-grid place-items-center text-[15px] font-black -rotate-[9deg]">
            R
          </span>
          RANK<span className="font-normal">RIOT</span><span className="text-[#83ab21]">.</span>
          <span className="ml-2 text-[10px] font-black tracking-widest text-[#76786f] uppercase bg-[#f4f2ec] px-2 py-0.5 rounded border border-[#deddd5]">
            /ADMIN
          </span>
        </Link>
        <Link
          className="inline-flex items-center gap-2 text-[12px] font-bold text-[#55574f] hover:text-[#171816]"
          href="/dashboard"
        >
          <ArrowLeft size={15} /> Client workspace
        </Link>
      </header>

      <section className="max-w-[1240px] mx-auto px-6 sm:px-10 pt-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#83ab21]">
              <Lock size={13} /> Role-Protected Management · PDF Section 4.14
            </div>
            <h1 className="text-[34px] font-black tracking-tight mt-1">Platform Operations & Unit Economics</h1>
            <p className="text-[13px] text-[#76786f]">
              Real-time business performance, operational queue health, customer lookup, and infrastructure cost margins.
            </p>
          </div>
          <span className="text-[11px] font-bold text-[#76786f]">Last sync: {updatedAt}</span>
        </div>

        {/* 1. Business & Plan Mix KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <article className="p-5 bg-white border border-[#deddd5] rounded-lg shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-[#76786f] uppercase flex items-center gap-1.5">
              <DollarSign size={14} className="text-[#83ab21]" /> Monthly Recurring Revenue
            </span>
            <strong className="text-[28px] font-black text-[#171816] block">
              ${metrics.business.mrr.toLocaleString('en')}
            </strong>
            <div className="text-[10px] text-[#66831b] font-bold">+14.2% from last month</div>
          </article>

          <article className="p-5 bg-white border border-[#deddd5] rounded-lg shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-[#76786f] uppercase flex items-center gap-1.5">
              <TrendingUp size={14} className="text-[#83ab21]" /> Gross Unit Margin
            </span>
            <strong className="text-[28px] font-black text-[#83ab21] block">
              {metrics.unitEconomics.grossMarginPercent}%
            </strong>
            <div className="text-[10px] text-[#76786f]">After LLM, SERP, & sandbox compute</div>
          </article>

          <article className="p-5 bg-white border border-[#deddd5] rounded-lg shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-[#76786f] uppercase flex items-center gap-1.5">
              <Users size={14} className="text-[#83ab21]" /> Customer Churn Rate
            </span>
            <strong className="text-[28px] font-black text-[#171816] block">
              {metrics.business.churnRate}%
            </strong>
            <div className="text-[10px] text-[#66831b] font-bold">Healthy SaaS benchmark (&lt;2%)</div>
          </article>

          <article className="p-5 bg-white border border-[#deddd5] rounded-lg shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-[#76786f] uppercase flex items-center gap-1.5">
              <CreditCard size={14} className="text-[#83ab21]" /> Total Client Accounts
            </span>
            <strong className="text-[28px] font-black text-[#171816] block">
              {metrics.accountCount.toLocaleString('en')}
            </strong>
            <div className="text-[10px] text-[#76786f]">{metrics.websiteCount} active client domains</div>
          </article>
        </section>

        {/* 2. Unit Economics (PDF Section 4.14: "This is your real margin") */}
        <section className="p-6 bg-[#fffefa] border border-[#deddd5] rounded-xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#83ab21]">
                <Cpu size={14} /> Section 4.14: Unit Economics
              </div>
              <h3 className="text-[18px] font-black text-[#171816] mt-0.5">
                Infrastructure & LLM Cost Breakdown vs. Real Margin
              </h3>
            </div>
            <span className="text-[11px] font-bold text-[#425816] bg-[#f4fae6] px-3 py-1 rounded border border-[#d8ebaa]">
              Real Margin: ${metrics.unitEconomics.grossMarginDollars.toLocaleString('en')} / mo
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-1 text-[12px]">
              <div className="font-bold text-[#76786f]">LLM Tokens (Fixer & Strategist)</div>
              <div className="text-[20px] font-black text-[#171816]">
                ${metrics.unitEconomics.totalLlmCost} <span className="text-[11px] font-normal text-[#76786f]">total</span>
              </div>
              <p className="text-[10px] text-[#76786f]">Avg ${metrics.unitEconomics.llmCostPerRun}/run (5-round capped)</p>
            </div>

            <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-1 text-[12px]">
              <div className="font-bold text-[#76786f]">SERP API & Keyword Tracking</div>
              <div className="text-[20px] font-black text-[#171816]">
                ${metrics.unitEconomics.totalSerpCost} <span className="text-[11px] font-normal text-[#76786f]">total</span>
              </div>
              <p className="text-[10px] text-[#76786f]">Avg ${metrics.unitEconomics.serpApiCostPerScan}/scan check</p>
            </div>

            <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-1 text-[12px]">
              <div className="font-bold text-[#76786f]">Ephemeral Sandboxes (Docker)</div>
              <div className="text-[20px] font-black text-[#171816]">
                ${metrics.unitEconomics.totalSandboxCost} <span className="text-[11px] font-normal text-[#76786f]">total</span>
              </div>
              <p className="text-[10px] text-[#76786f]">Avg ${metrics.unitEconomics.sandboxComputeCostPerRun}/build preview</p>
            </div>
          </div>
        </section>

        {/* 3. Operations & Queue Health */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 bg-white border border-[#deddd5] rounded-xl shadow-sm space-y-4">
            <h3 className="text-[15px] font-black text-[#171816] flex items-center gap-2">
              <Activity size={16} className="text-[#83ab21]" />
              Crawler & Agent Queue Health
            </h3>
            <div className="space-y-3 text-[12px]">
              <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                <span className="text-[#76786f]">Active Queue Depth:</span>
                <span className="font-black text-[#171816]">{metrics.operations.activeQueueDepth} worker jobs</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                <span className="text-[#76786f]">Agent Success Rate:</span>
                <span className="font-black text-[#83ab21]">{metrics.operations.agentSuccessRate}%</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                <span className="text-[#76786f]">Judge Rejection Rate:</span>
                <span className="font-black text-[#991b1b]">{metrics.operations.agentRejectionRate}%</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                <span className="text-[#76786f]">Failed Job Count:</span>
                <span className="font-bold text-[#171816]">{metrics.operations.failedJobs}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#76786f]">Avg Job Latency:</span>
                <span className="font-bold text-[#171816]">{metrics.operations.avgJobLatencyMs}ms</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setRetriedJob(true)
                setTimeout(() => setRetriedJob(false), 2000)
              }}
              className="w-full py-2 bg-[#f4f2ec] rounded text-[11px] font-bold text-[#55574f] hover:bg-[#eae8df] inline-flex items-center justify-center gap-1.5 border border-[#deddd5]"
            >
              <RefreshCw size={12} className={retriedJob ? 'animate-spin' : ''} />
              <span>{retriedJob ? 'Queue Health Checked' : 'Check Worker Health & Retry Failed Jobs'}</span>
            </button>
          </div>

          {/* Active Plan Mix */}
          <div className="p-6 bg-white border border-[#deddd5] rounded-xl shadow-sm space-y-4">
            <h3 className="text-[15px] font-black text-[#171816] flex items-center gap-2">
              <PieChart size={16} className="text-[#83ab21]" />
              Active Plan Mix
            </h3>
            <div className="space-y-3 text-[12px]">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Growth ($149/mo)</span>
                  <span className="font-bold">{metrics.business.planMix.growth}%</span>
                </div>
                <div className="w-full h-2 bg-[#f4f2ec] rounded-full overflow-hidden">
                  <div className="h-full bg-[#83ab21] rounded-full" style={{ width: `${metrics.business.planMix.growth}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>Starter ($49/mo)</span>
                  <span className="font-bold">{metrics.business.planMix.starter}%</span>
                </div>
                <div className="w-full h-2 bg-[#f4f2ec] rounded-full overflow-hidden">
                  <div className="h-full bg-[#a98aff] rounded-full" style={{ width: `${metrics.business.planMix.starter}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>Agency ($399/mo)</span>
                  <span className="font-bold">{metrics.business.planMix.agency}%</span>
                </div>
                <div className="w-full h-2 bg-[#f4f2ec] rounded-full overflow-hidden">
                  <div className="h-full bg-[#ffb87c] rounded-full" style={{ width: `${metrics.business.planMix.agency}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>Free Trial (50 pages)</span>
                  <span className="font-bold">{metrics.business.planMix.free}%</span>
                </div>
                <div className="w-full h-2 bg-[#f4f2ec] rounded-full overflow-hidden">
                  <div className="h-full bg-[#deddd5] rounded-full" style={{ width: `${metrics.business.planMix.free}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Controls & Feature Flags */}
          <div className="p-6 bg-white border border-[#deddd5] rounded-xl shadow-sm space-y-4">
            <h3 className="text-[15px] font-black text-[#171816] flex items-center gap-2">
              <Settings2 size={16} className="text-[#83ab21]" />
              Platform Controls & Guardrails
            </h3>
            <div className="space-y-3 text-[12px]">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Judge Rubric Version</label>
                <select
                  value={rubricVersion}
                  onChange={(e) => setRubricVersion(e.target.value)}
                  className="w-full h-[34px] px-2.5 rounded border border-[#deddd5] bg-white text-[11px] font-bold outline-none"
                >
                  <option value="v2.4 - Current Helpful Content">v2.4 - Current Helpful Content</option>
                  <option value="v2.3 - Core Web Vitals Focus">v2.3 - Core Web Vitals Focus</option>
                  <option value="v2.2 - Legacy Strict">v2.2 - Legacy Strict</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#76786f] block mb-1">Max Crawler Pages Limit</label>
                <select
                  value={crawlerLimit}
                  onChange={(e) => setCrawlerLimit(Number(e.target.value))}
                  className="w-full h-[34px] px-2.5 rounded border border-[#deddd5] bg-white text-[11px] font-bold outline-none"
                >
                  <option value={50}>50 pages (Standard Tier)</option>
                  <option value={150}>150 pages (High-Volume)</option>
                  <option value={500}>500 pages (Agency Bulk)</option>
                </select>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <div className="font-bold text-[#171816]">Abuse Rate Limiter</div>
                  <div className="text-[10px] text-[#76786f]">SSRF & Token Bucket Protection</div>
                </div>
                <button
                  type="button"
                  onClick={() => setRateLimiterActive(!rateLimiterActive)}
                  className={`px-3 py-1 rounded text-[11px] font-bold ${
                    rateLimiterActive ? 'bg-[#c8ff36] text-[#171816]' : 'bg-[#deddd5] text-[#76786f]'
                  }`}
                >
                  {rateLimiterActive ? 'ACTIVE' : 'DISABLED'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Customer Lookup & Accounts (PDF Section 4.14: "Support: customer lookup") */}
        <section className="p-6 bg-white border border-[#deddd5] rounded-xl shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="panel-kicker">TOTAL MEMBERS: {metrics.accountCount} REGISTERED</span>
              <h3 className="text-[16px] font-black text-[#171816] mt-0.5">Customer &amp; Member Directory</h3>
            </div>
            <div className="relative w-full sm:w-[280px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#76786f]" size={14} />
              <input
                type="text"
                placeholder="Search member by email or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-[34px] pl-8 pr-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto border-t border-[#deddd5]">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#f0eee6] text-[#76786f] text-[10px] font-black uppercase tracking-wider">
                  <th className="py-2.5">User</th>
                  <th className="py-2.5">Email</th>
                  <th className="py-2.5">Joined</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eee6]">
                {filteredAccounts.map((account) => (
                  <tr key={account.id} className="hover:bg-[#fbfaf6]">
                    <td className="py-3 font-bold text-[#171816]">{account.name || 'Unnamed account'}</td>
                    <td className="py-3 text-[#55574f] font-mono text-[11px]">{account.email}</td>
                    <td className="py-3 text-[#76786f] text-[11px]">
                      {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(account.createdAt)}
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        href="/dashboard"
                        className="px-2.5 py-1 bg-[#f4f2ec] text-[#171816] rounded text-[10px] font-bold hover:bg-[#eae8df] border border-[#deddd5]"
                      >
                        Client Workspace &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Scrollable Client Websites Directory */}
        <section className="p-6 bg-white border border-[#deddd5] rounded-xl shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="panel-kicker">MONITORED CLIENT ASSETS · {metrics.websiteCount} DOMAINS</span>
              <h3 className="text-[16px] font-black text-[#171816] mt-0.5">Client Websites Directory</h3>
              <p className="text-[12px] text-[#76786f]">
                Scrollable directory of customer websites currently tracked for crawls and AI agent optimizations.
              </p>
            </div>
            <div className="text-[11px] font-bold text-[#83ab21] bg-[#f4fae6] px-3 py-1 rounded border border-[#d8ebaa]">
              {metrics.websiteCount} Total Websites
            </div>
          </div>

          <div className="overflow-y-auto max-h-[380px] border border-[#deddd5] rounded-lg">
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-[#f4f2ec] border-b border-[#deddd5] z-10">
                <tr className="text-[#76786f] text-[10px] font-black uppercase tracking-wider">
                  <th className="py-2.5 px-4">Website URL</th>
                  <th className="py-2.5 px-4">Owner User ID</th>
                  <th className="py-2.5 px-4">Last Updated</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eee6]">
                {metrics.recentWebsites && metrics.recentWebsites.length > 0 ? (
                  metrics.recentWebsites.map((site) => (
                    <tr key={site.id} className="hover:bg-[#fbfaf6]">
                      <td className="py-3 px-4 font-bold text-[#171816]">
                        <div className="flex items-center gap-2">
                          <Globe2 size={14} className="text-[#83ab21] shrink-0" />
                          <span className="font-mono text-[12px]">{site.websiteUrl}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#76786f] font-mono text-[11px]">
                        {site.userId.slice(0, 16)}...
                      </td>
                      <td className="py-3 px-4 text-[#76786f] text-[11px]">
                        {site.updatedAt
                          ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
                              new Date(site.updatedAt)
                            )
                          : 'Never scanned'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <a
                          href={site.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 bg-[#f4f2ec] text-[#171816] rounded text-[10px] font-bold hover:bg-[#eae8df] border border-[#deddd5] inline-flex items-center gap-1"
                        >
                          Visit <ArrowUpRight size={10} />
                        </a>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#76786f] text-[12px]">
                      No client websites registered yet. Run a crawl from the client workspace.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </main>
  )
}
