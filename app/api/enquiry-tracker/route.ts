import crypto from 'node:crypto'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'

let tableReady = false
async function ensureEnquiryTable() {
  if (tableReady) return
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "enquiry_events" (
      "id" text PRIMARY KEY,
      "userId" text NOT NULL,
      "projectId" text NOT NULL,
      "channel" text NOT NULL,
      "pageUrl" text NOT NULL DEFAULT '',
      "createdAt" timestamp NOT NULL DEFAULT NOW()
    );
  `)
  tableReady = true
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  await ensureEnquiryTable()
  const projectId = new URL(request.url).searchParams.get('projectId') || ''
  const res = await pool.query<{ channel: string; count: string }>(
    projectId
      ? 'SELECT "channel", COUNT(*)::text as count FROM "enquiry_events" WHERE "userId" = $1 AND "projectId" = $2 GROUP BY "channel"'
      : 'SELECT "channel", COUNT(*)::text as count FROM "enquiry_events" WHERE "userId" = $1 GROUP BY "channel"',
    projectId ? [session.user.id, projectId] : [session.user.id]
  )
  const counts = { call: 0, whatsapp: 0, contact_form: 0 }
  for (const row of res.rows) {
    if (row.channel === 'call' || row.channel === 'whatsapp' || row.channel === 'contact_form') {
      counts[row.channel] = Number(row.count)
    }
  }
  return NextResponse.json({ counts })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  await ensureEnquiryTable()
  let body: { projectId?: unknown; channel?: unknown; pageUrl?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const channel = body.channel
  const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : ''
  const pageUrl = typeof body.pageUrl === 'string' ? body.pageUrl.trim().slice(0, 500) : ''
  if (!projectId || (channel !== 'call' && channel !== 'whatsapp' && channel !== 'contact_form')) {
    return NextResponse.json({ error: 'Provide projectId and channel (call, whatsapp, or contact_form).' }, { status: 400 })
  }
  await pool.query(
    'INSERT INTO "enquiry_events" ("id", "userId", "projectId", "channel", "pageUrl") VALUES ($1, $2, $3, $4, $5)',
    [crypto.randomUUID(), session.user.id, projectId, channel, pageUrl]
  )
  return NextResponse.json({ recorded: true }, { status: 201 })
}
