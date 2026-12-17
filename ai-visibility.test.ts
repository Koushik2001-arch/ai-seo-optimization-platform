import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { calculateAiVisibility, type PromptObservation } from './lib/seo/ai-visibility.ts'
import { calculateUnitEconomics } from './lib/unit-economics.ts'

describe('AI visibility metrics and unit economics', () => {
  it('computes accurate mention, citation, and sentiment rates across AI surfaces', () => {
    const mockObservations: PromptObservation[] = [
      {
        id: '1',
        prompt: 'Query 1',
        surface: 'chatgpt',
        brandMentioned: true,
        urlCited: true,
        sentiment: 'positive',
        competitorsMentioned: ['comp1.com'],
        testedAt: new Date().toISOString(),
      },
      {
        id: '2',
        prompt: 'Query 2',
        surface: 'perplexity',
        brandMentioned: true,
        urlCited: false,
        sentiment: 'neutral',
        competitorsMentioned: ['comp1.com', 'comp2.com'],
        testedAt: new Date().toISOString(),
      },
      {
        id: '3',
        prompt: 'Query 3',
        surface: 'gemini',
        brandMentioned: false,
        urlCited: false,
        sentiment: 'neutral',
        competitorsMentioned: ['comp2.com'],
        testedAt: new Date().toISOString(),
      },
      {
        id: '4',
        prompt: 'Query 4',
        surface: 'ai_overviews',
        brandMentioned: true,
        urlCited: true,
        sentiment: 'positive',
        competitorsMentioned: [],
        testedAt: new Date().toISOString(),
      },
    ]

    const result = calculateAiVisibility(mockObservations, 'mybrand.com')

    assert.equal(result.totalPrompts, 4)
    // 3 out of 4 mentions = 75%
    assert.equal(result.mentionRate, 75)
    // 2 out of 4 citations = 50%
    assert.equal(result.citationRate, 50)
    // 2 positive out of 4 = 50%
    assert.equal(result.sentimentBreakdown.positive, 50)
    // 2 neutral out of 4 = 50%
    assert.equal(result.sentimentBreakdown.neutral, 50)

    // Check surface breakdown
    assert.equal(result.surfaceScores.chatgpt.citationRate, 100)
    assert.equal(result.surfaceScores.perplexity.mentionRate, 100)
    assert.equal(result.surfaceScores.gemini.mentionRate, 0)
  })

  it('calculates unit economics, infrastructure costs, and gross margins', () => {
    // 1,000 scans, 200 agent runs, $10,000 revenue
    const economics = calculateUnitEconomics(1000, 200, 1_000_000)

    // LLM cost = 200 * $0.06 = $12.00
    assert.equal(economics.totalLlmCost, 12)
    // SERP cost = 1000 * $0.015 = $15.00
    assert.equal(economics.totalSerpCost, 15)
    // Sandbox cost = 200 * $0.02 = $4.00
    assert.equal(economics.totalSandboxCost, 4)

    // Total cost = $31.00
    assert.equal(economics.totalCost, 31)

    // Margin = (10,000 - 31) / 10,000 = 99.7%
    assert.equal(economics.revenueDollars, 10000)
    assert.equal(economics.grossMarginDollars, 9969)
    assert.equal(economics.grossMarginPercent, 99.7)
  })
})
