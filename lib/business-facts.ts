import { pool } from '@/lib/db'

export type ConfirmedBusinessFacts = {
  businessName: string
  phone: string
  whatsapp: string
  email: string
  address: string
  hours: string
  services: string[]
  socialLinks: string[]
  updatedAt: string
}

let tableReady = false

async function ensureBusinessFactsTable() {
  if (tableReady) return
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "user_business_facts" (
      "userId" text PRIMARY KEY,
      "facts" jsonb NOT NULL,
      "updatedAt" timestamp NOT NULL DEFAULT NOW()
    );
  `)
  tableReady = true
}

export async function getConfirmedBusinessFacts(userId: string): Promise<ConfirmedBusinessFacts | null> {
  await ensureBusinessFactsTable()
  const res = await pool.query<{ facts: ConfirmedBusinessFacts }>(
    'SELECT "facts" FROM "user_business_facts" WHERE "userId" = $1 LIMIT 1',
    [userId]
  )
  return res.rows[0]?.facts ?? null
}

export async function saveConfirmedBusinessFacts(
  userId: string,
  input: Partial<ConfirmedBusinessFacts>
): Promise<ConfirmedBusinessFacts> {
  await ensureBusinessFactsTable()
  const cleanStr = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const cleanList = (v: unknown, maxItems = 20) =>
    Array.isArray(v)
      ? v.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((s) => s.trim().slice(0, 300)).slice(0, maxItems)
      : []

  const facts: ConfirmedBusinessFacts = {
    businessName: cleanStr(input.businessName, 160),
    phone: cleanStr(input.phone, 40),
    whatsapp: cleanStr(input.whatsapp, 40),
    email: cleanStr(input.email, 160),
    address: cleanStr(input.address, 400),
    hours: cleanStr(input.hours, 200),
    services: cleanList(input.services, 25),
    socialLinks: cleanList(input.socialLinks, 10).filter((u) => /^https?:\/\//i.test(u)),
    updatedAt: new Date().toISOString(),
  }

  await pool.query(
    `INSERT INTO "user_business_facts" ("userId", "facts", "updatedAt")
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT ("userId") DO UPDATE SET "facts" = $2::jsonb, "updatedAt" = NOW()`,
    [userId, JSON.stringify(facts)]
  )

  return facts
}
