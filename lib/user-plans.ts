import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db, pool } from '@/lib/db'
import { userPlans, type UserPlanTier } from '@/lib/db/schema'
import { hasPlanAccess, USER_PLANS } from '@/lib/plans'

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

export async function requirePlanAccess(userId: string, requiredPlan: UserPlanTier) {
  const plan = await getOrCreateUserPlan(userId)
  if (plan.status !== 'active' || !hasPlanAccess(plan.planTier, requiredPlan)) {
    return NextResponse.json(
      {
        error: `This feature requires the ${USER_PLANS[requiredPlan].name} (${USER_PLANS[requiredPlan].priceLabel}) or higher.`,
        requiredPlan,
        currentPlan: plan.planTier,
      },
      { status: 403 }
    )
  }
  return null
}

let promptUsageTableReady = false

export async function ensureAiPromptUsageTable() {
  if (promptUsageTableReady) return
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "ai_prompt_usage" (
      "userId" text NOT NULL,
      "usageDay" text NOT NULL,
      "promptCount" integer NOT NULL DEFAULT 0,
      "updatedAt" timestamp NOT NULL DEFAULT NOW(),
      PRIMARY KEY ("userId", "usageDay")
    );
  `)
  promptUsageTableReady = true
}

export async function getDailyPromptUsage(userId: string, usageDay = new Date().toISOString().slice(0, 10)): Promise<number> {
  await ensureAiPromptUsageTable()
  const res = await pool.query<{ promptCount: number }>(
    `SELECT "promptCount" FROM "ai_prompt_usage" WHERE "userId" = $1 AND "usageDay" = $2 LIMIT 1`,
    [userId, usageDay],
  )
  return res.rows[0]?.promptCount ?? 0
}

export async function incrementDailyPromptUsage(userId: string, usageDay = new Date().toISOString().slice(0, 10)): Promise<number> {
  await ensureAiPromptUsageTable()
  const res = await pool.query<{ promptCount: number }>(
    `
    INSERT INTO "ai_prompt_usage" ("userId", "usageDay", "promptCount", "updatedAt")
    VALUES ($1, $2, 1, NOW())
    ON CONFLICT ("userId", "usageDay")
    DO UPDATE SET "promptCount" = "ai_prompt_usage"."promptCount" + 1, "updatedAt" = NOW()
    RETURNING "promptCount";
    `,
    [userId, usageDay],
  )
  return res.rows[0]?.promptCount ?? 1
}
