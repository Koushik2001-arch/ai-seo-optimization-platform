import 'server-only'

import Stripe from 'stripe'
import { count, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentRuns, seoProjects, seoScans, user, userPlans } from '@/lib/db/schema'
import { calculateUnitEconomics } from '@/lib/unit-economics'

export { calculateUnitEconomics } from '@/lib/unit-economics'

export type AdminRevenue =
  | { status: 'available'; invoiceCount: number; totals: Array<{ currency: string; amount: number }> }
  | { status: 'not-configured' }
  | { status: 'unavailable' }

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 15_000 })
  : null

async function getPaidInvoiceRevenue(): Promise<AdminRevenue> {
  if (!stripe) return { status: 'not-configured' }

  try {
    const currencyTotals = new Map<string, number>()
    let invoiceCount = 0
    const createdSince = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000)
    const invoices = stripe.invoices.list({
      status: 'paid',
      created: { gte: createdSince },
      limit: 100,
    })

    await invoices.autoPagingEach((invoice) => {
      invoiceCount += 1
      currencyTotals.set(
        invoice.currency,
        (currencyTotals.get(invoice.currency) ?? 0) + invoice.amount_paid,
      )
    })

    return {
      status: 'available',
      invoiceCount,
      totals: [...currencyTotals.entries()]
        .map(([currency, amount]) => ({ currency, amount }))
        .sort((a, b) => a.currency.localeCompare(b.currency)),
    }
  } catch {
    return { status: 'unavailable' }
  }
}

export async function getAdminMetrics() {
  const [users, websites, scans, runs, recentAccounts, revenue, recentWebsites] = await Promise.all([
    db.select({ total: count() }).from(user),
    db.select({ total: count() }).from(seoProjects),
    db.select({ total: count() }).from(seoScans),
    db.select({ total: count() }).from(agentRuns).catch(() => [{ total: 0 }]),
    db.select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt })
      .from(user)
      .orderBy(desc(user.createdAt))
      .limit(20),
    getPaidInvoiceRevenue(),
    db.select({
      id: seoProjects.id,
      websiteUrl: seoProjects.websiteUrl,
      userId: seoProjects.userId,
      createdAt: seoProjects.createdAt,
      updatedAt: seoProjects.updatedAt,
    })
      .from(seoProjects)
      .orderBy(desc(seoProjects.updatedAt))
      .limit(30),
  ])

  const accountCount = users[0]?.total ?? 0
  const websiteCount = websites[0]?.total ?? 0
  const scanCount = scans[0]?.total ?? 0
  const agentRunCount = runs[0]?.total ?? 0

  const [completedRuns, rejectedRuns, planRows] = await Promise.all([
    db.select({ total: count() }).from(agentRuns).where(eq(agentRuns.status, 'completed')).catch(() => [{ total: 0 }]),
    db.select({ total: count() }).from(agentRuns).where(eq(agentRuns.status, 'rejected')).catch(() => [{ total: 0 }]),
    db.select({ planTier: userPlans.planTier, monthlyPriceInr: userPlans.monthlyPriceInr, status: userPlans.status }).from(userPlans).catch(() => []),
  ])

  const completedCount = completedRuns[0]?.total ?? 0
  const rejectedCount = rejectedRuns[0]?.total ?? 0
  const totalEvaluated = completedCount + rejectedCount

  const unitEconomics = calculateUnitEconomics(scanCount, agentRunCount)

  const operations = {
    totalScans: scanCount,
    totalAgentRuns: agentRunCount,
    agentSuccessRate: totalEvaluated ? Math.round((completedCount / totalEvaluated) * 1000) / 10 : 0,
    agentRejectionRate: totalEvaluated ? Math.round((rejectedCount / totalEvaluated) * 1000) / 10 : 0,
    activeQueueDepth: 0,
    failedJobs: rejectedCount,
    avgJobLatencyMs: 0,
  }

  const activePlans = planRows.filter((p) => p.status === 'active')
  const totalPlans = activePlans.length || 1
  const freeCount = activePlans.filter((p) => p.planTier === 'free').length
  const proCount = activePlans.filter((p) => p.planTier === 'pro').length
  const proMaxCount = activePlans.filter((p) => p.planTier === 'pro_max').length
  const mrr = activePlans.reduce((sum, p) => sum + p.monthlyPriceInr, 0)
  const cancelledCount = planRows.filter((p) => p.status === 'cancelled').length

  const business = {
    mrr,
    churnRate: planRows.length ? Math.round((cancelledCount / planRows.length) * 1000) / 10 : 0,
    planMix: {
      free: activePlans.length ? Math.round((freeCount / totalPlans) * 100) : 0,
      starter: 0,
      growth: activePlans.length ? Math.round((proCount / totalPlans) * 100) : 0,
      agency: activePlans.length ? Math.round((proMaxCount / totalPlans) * 100) : 0,
    },
  }

  return {
    accountCount,
    websiteCount,
    scanCount,
    agentRunCount,
    recentAccounts,
    recentWebsites,
    revenue,
    unitEconomics,
    operations,
    business,
    updatedAt: new Date(),
  }
}
