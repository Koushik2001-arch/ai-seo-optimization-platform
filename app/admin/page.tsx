import type { Metadata } from 'next'
import { AdminDashboard } from '@/components/admin-dashboard'
import { getAdminMetrics } from '@/lib/admin-metrics'
import { requireAdmin } from '@/lib/admin-access'
import '../admin.css'

export const metadata: Metadata = {
  title: 'Admin overview · Rank Riot',
  description: 'Private operations overview for Rank Riot account, website, scan, and Stripe billing data.',
}

export default async function AdminPage() {
  await requireAdmin()
  const metrics = await getAdminMetrics()

  return <AdminDashboard metrics={metrics} />
}
