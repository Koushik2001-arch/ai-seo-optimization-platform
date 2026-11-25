import 'server-only'

import Stripe from 'stripe'
import { count, desc } from 'drizzle-orm'
import { db } from '@/lib/db'
import { seoProjects, seoScans, user } from '@/lib/db/schema'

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
  const [users, websites, scans, recentAccounts, revenue] = await Promise.all([
    db.select({ total: count() }).from(user),
    db.select({ total: count() }).from(seoProjects),
    db.select({ total: count() }).from(seoScans),
    db.select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt })
      .from(user)
      .orderBy(desc(user.createdAt))
      .limit(12),
    getPaidInvoiceRevenue(),
  ])

  return {
    accountCount: users[0]?.total ?? 0,
    websiteCount: websites[0]?.total ?? 0,
    scanCount: scans[0]?.total ?? 0,
    recentAccounts,
    revenue,
    updatedAt: new Date(),
  }
}
