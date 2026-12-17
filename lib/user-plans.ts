import { eq } from 'drizzle-orm'
import { db, pool } from '@/lib/db'
import { userPlans, type UserPlanTier } from '@/lib/db/schema'
import { USER_PLANS } from '@/lib/plans'

let tableReady = false

export async function ensureUserPlansTable() {
  if (tableReady) return
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "user_plans" (
      "userId" text PRIMARY KEY,
      "planTier" text NOT NULL DEFAULT 'free',
      "monthlyPriceInr" integer NOT NULL DEFAULT 0,
      "status" text NOT NULL DEFAULT 'active',
      "paymentProvider" text NOT NULL DEFAULT 'local',
      "stripeCustomerId" text,
      "stripeSubscriptionId" text,
      "updatedAt" timestamp NOT NULL DEFAULT NOW(),
      "createdAt" timestamp NOT NULL DEFAULT NOW()
    );
  `)
  tableReady = true
}

export async function getOrCreateUserPlan(userId: string): Promise<{
  planTier: UserPlanTier
  monthlyPriceInr: number
  status: 'active' | 'cancelled'
  paymentProvider: string
}> {
  await ensureUserPlansTable()
  const [existing] = await db
    .select()
    .from(userPlans)
    .where(eq(userPlans.userId, userId))
    .limit(1)

  if (existing) {
    return {
      planTier: existing.planTier,
      monthlyPriceInr: existing.monthlyPriceInr,
      status: existing.status,
      paymentProvider: existing.paymentProvider,
    }
  }

  await db
    .insert(userPlans)
    .values({
      userId,
      planTier: 'free',
      monthlyPriceInr: 0,
      status: 'active',
      paymentProvider: 'local',
    })
    .onConflictDoNothing()

  return {
    planTier: 'free',
    monthlyPriceInr: 0,
    status: 'active',
    paymentProvider: 'local',
  }
}

export async function setUserPlanTier(
  userId: string,
  planTier: UserPlanTier,
  paymentProvider = 'local'
) {
  await ensureUserPlansTable()
  const planDef = USER_PLANS[planTier]
  const now = new Date()

  const [saved] = await db
    .insert(userPlans)
    .values({
      userId,
      planTier,
      monthlyPriceInr: planDef.priceInr,
      status: 'active',
      paymentProvider,
      updatedAt: now,
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: userPlans.userId,
      set: {
        planTier,
        monthlyPriceInr: planDef.priceInr,
        status: 'active',
        paymentProvider,
        updatedAt: now,
      },
    })
    .returning()

  return saved
}
