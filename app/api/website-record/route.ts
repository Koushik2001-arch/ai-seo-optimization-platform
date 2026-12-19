import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'

type WebsiteRecordPayload = {
  domain: string
  registrarOwner: string
  hostingProvider: string
  sslProvider: string
  domainRenewalDate: string
  sslRenewalDate: string
  notes: string
}

let tableReady = false
async function ensureWebsiteRecordTable() {
  if (tableReady) return
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "website_records" (
      "userId" text NOT NULL,
      "domain" text NOT NULL,
      "record" jsonb NOT NULL,
      "updatedAt" timestamp NOT NULL DEFAULT NOW(),
      PRIMARY KEY ("userId", "domain")
    );
  `)
  tableReady = true
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  await ensureWebsiteRecordTable()
  const res = await pool.query<{ record: WebsiteRecordPayload }>(
    'SELECT "record" FROM "website_records" WHERE "userId" = $1 ORDER BY "updatedAt" DESC',
    [session.user.id]
  )
  return NextResponse.json({ records: res.rows.map((r) => r.record) })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  await ensureWebsiteRecordTable()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '')
  const domain = str(body.domain).toLowerCase()
  if (!domain) return NextResponse.json({ error: 'Domain is required.' }, { status: 400 })

  // Never store passwords in website records.
  const record: WebsiteRecordPayload = {
    domain,
    registrarOwner: str(body.registrarOwner),
    hostingProvider: str(body.hostingProvider),
    sslProvider: str(body.sslProvider),
    domainRenewalDate: str(body.domainRenewalDate),
    sslRenewalDate: str(body.sslRenewalDate),
    notes: str(body.notes),
  }

  await pool.query(
    `INSERT INTO "website_records" ("userId", "domain", "record", "updatedAt")
     VALUES ($1, $2, $3::jsonb, NOW())
     ON CONFLICT ("userId", "domain") DO UPDATE SET "record" = $3::jsonb, "updatedAt" = NOW()`,
    [session.user.id, domain, JSON.stringify(record)]
  )

  return NextResponse.json({ record })
}
