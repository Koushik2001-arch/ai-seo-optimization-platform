import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, CreditCard, Globe2, Search, Users } from 'lucide-react'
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
    return <p className="admin-muted">Connect Stripe to display billing data.</p>
  }

  if (revenue.status === 'unavailable') {
    return <p className="admin-muted">Stripe billing data is temporarily unavailable.</p>
  }

  if (!revenue.invoiceCount) {
    return <p className="admin-muted">No paid invoices were created in the last 30 days.</p>
  }

  return (
    <>
      <strong className="admin-revenue-count">{revenue.invoiceCount} paid invoices</strong>
      <ul className="admin-revenue-list" aria-label="Paid invoice totals by currency">
        {revenue.totals.map(({ currency, amount }) => (
          <li key={currency}>
            <span>{currency.toUpperCase()}</span>
            <b>{formatAmount(amount, currency)}</b>
          </li>
        ))}
      </ul>
      <small className="admin-muted">Paid invoices created in the last 30 days; grouped by currency.</small>
    </>
  )
}

export function AdminDashboard({ metrics }: { metrics: AdminMetrics }) {
  const updatedAt = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(metrics.updatedAt)

  return (
    <main className="agency-page admin-page">
      <header className="agency-topbar">
        <Link className="wordmark" href="/">
          <span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span>
        </Link>
        <Link className="agency-back" href="/dashboard"><ArrowLeft size={15} /> Client workspace</Link>
      </header>

      <section className="agency-content admin-content">
        <div className="agency-intro">
          <div>
            <span className="panel-kicker">PRIVATE OPERATIONS · LIVE DATA</span>
            <h1>Platform overview.</h1>
            <p>Account, website, scan, and Stripe invoice totals from connected services.</p>
          </div>
          <span className="admin-updated">Updated {updatedAt}</span>
        </div>

        <section className="admin-stat-grid" aria-label="Platform totals">
          <article className="admin-stat-card">
            <span><Users size={16} /> ACCOUNTS</span>
            <strong>{metrics.accountCount.toLocaleString('en')}</strong>
            <small>Registered accounts</small>
          </article>
          <article className="admin-stat-card">
            <span><Globe2 size={16} /> WEBSITES</span>
            <strong>{metrics.websiteCount.toLocaleString('en')}</strong>
            <small>Saved client websites</small>
          </article>
          <article className="admin-stat-card">
            <span><Search size={16} /> SCANS</span>
            <strong>{metrics.scanCount.toLocaleString('en')}</strong>
            <small>Persisted scan reports</small>
          </article>
          <article className="admin-stat-card admin-revenue-card">
            <span><CreditCard size={16} /> STRIPE · 30 DAYS</span>
            <RevenueSummary revenue={metrics.revenue} />
          </article>
        </section>

        <section className="agency-card admin-accounts" aria-labelledby="admin-accounts-title">
          <div className="workspace-section-heading">
            <div>
              <span className="panel-kicker">LATEST SIGNUPS</span>
              <h2 id="admin-accounts-title">Recent accounts</h2>
            </div>
            <Link className="agency-small-link" href="/dashboard">Open workspace <ArrowUpRight size={13} /></Link>
          </div>
          {metrics.recentAccounts.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="sr-only">Most recently registered accounts</caption>
                <thead>
                  <tr><th scope="col">Account</th><th scope="col">Email</th><th scope="col">Joined</th></tr>
                </thead>
                <tbody>
                  {metrics.recentAccounts.map((account) => (
                    <tr key={account.id}>
                      <td>{account.name || 'Unnamed account'}</td>
                      <td>{account.email}</td>
                      <td>{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(account.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="workspace-empty"><Users size={22} /><p>No accounts have signed up yet.</p></div>
          )}
        </section>
        <p className="admin-data-note">Revenue is reported from paid Stripe invoices, not estimated MRR. Customer-level billing attribution is omitted until a customer-to-account relationship is explicitly stored.</p>
      </section>
    </main>
  )
}
