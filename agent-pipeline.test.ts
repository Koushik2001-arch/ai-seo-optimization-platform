import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  evaluateRubric,
  executeAgentPipeline,
  runDeterministicGate,
  validateSecurityGuardrail,
} from './lib/seo/agent-pipeline.ts'
import type { SeoFinding } from './lib/db/schema.ts'

describe('agent pipeline and two-layer judge', () => {
  it('enforces security guardrails by rejecting prohibited files', () => {
    assert.equal(validateSecurityGuardrail('.env'), false)
    assert.equal(validateSecurityGuardrail('.env.local'), false)
    assert.equal(validateSecurityGuardrail('lib/auth.ts'), false)
    assert.equal(validateSecurityGuardrail('app/api/payment/stripe.ts'), false)
    assert.equal(validateSecurityGuardrail('app/layout.tsx'), true)
    assert.equal(validateSecurityGuardrail('public/robots.txt'), true)
  })

  it('deterministic gate rejects when projected score does not improve over baseline', () => {
    const changes = [
      { filePath: 'app/layout.tsx', diff: '+ <title>New Title</title>', changeType: 'meta' as const },
    ]
    const result = runDeterministicGate(changes, 60, 60)
    assert.equal(result.passed, false)
    assert.match(result.rejectionReason || '', /No measurable score gain achieved/)
  })

  it('deterministic gate auto-rejects accidental noindex directives', () => {
    const changes = [
      { filePath: 'app/layout.tsx', diff: '+ <meta name="robots" content="noindex, nofollow" />', changeType: 'meta' as const },
    ]
    const result = runDeterministicGate(changes, 50, 75)
    assert.equal(result.passed, false)
    assert.match(result.rejectionReason || '', /noindex\/nofollow tag/)
  })

  it('deterministic gate auto-rejects malformed JSON-LD structured data', () => {
    const changes = [
      { filePath: 'components/schema.tsx', diff: '<script type="application/ld+json">{ broken json: }}</script>', changeType: 'schema' as const },
    ]
    const result = runDeterministicGate(changes, 50, 75)
    assert.equal(result.passed, false)
    assert.match(result.rejectionReason || '', /does not parse as valid JSON-LD/)
  })

  it('deterministic gate passes clean changes with positive score gain', () => {
    const changes = [
      { filePath: 'app/layout.tsx', diff: '+ <title>Optimized Growth</title>', changeType: 'meta' as const },
    ]
    const result = runDeterministicGate(changes, 50, 72)
    assert.equal(result.passed, true)
  })

  it('executes full pipeline loop, logs rounds, and sets all changes to pending approval', () => {
    const mockFindings: SeoFinding[] = [
      {
        id: 'missing-meta',
        url: 'https://example.com',
        title: 'Missing meta description',
        severity: 'high',
        evidence: 'No meta description found',
        recommendation: 'Add meta description',
        category: 'on-page',
      },
    ]

    const result = executeAgentPipeline('test-scan-123', 40, mockFindings, 'https://example.com')

    assert.equal(result.run.status, 'completed')
    assert.ok(result.run.totalRounds >= 1 && result.run.totalRounds <= 5)
    assert.ok(result.run.projectedScore > result.run.baselineScore)
    assert.ok(result.changes.length > 0)

    // Verify all changes start in pending status (never auto-merge per PDF Section 4.7 Guardrail)
    for (const change of result.changes) {
      assert.equal(change.status, 'pending')
    }
  })
})
