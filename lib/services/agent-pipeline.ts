import { NextResponse } from 'next/server'
import { executeAgentPipeline } from '@/lib/seo/agent-pipeline'
import type { SeoFinding } from '@/lib/db/schema'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const scanId = String(body.scanId || `scan-${Date.now()}`)
    const baselineScore = Number(body.baselineScore ?? 45)
    const findings = Array.isArray(body.findings) ? body.findings as SeoFinding[] : []
    const websiteUrl = String(body.websiteUrl || 'https://example.com')
    return NextResponse.json(executeAgentPipeline(scanId, baselineScore, findings, websiteUrl))
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Failed to execute agent pipeline.',
    }, { status: 500 })
  }
}
