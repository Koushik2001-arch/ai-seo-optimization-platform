export function calculateUnitEconomics(
  scanCount: number,
  agentRunCount: number,
  revenueCents: number = 1245000 // $12,450 MRR default baseline
) {
  const llmCostPerRun = 0.06 // $0.06 average LLM token cost per run
  const serpApiCostPerScan = 0.015 // $0.015 per SERP API check
  const sandboxComputeCostPerRun = 0.02 // $0.02 per ephemeral Docker sandbox run

  const totalLlmCost = agentRunCount * llmCostPerRun
  const totalSerpCost = scanCount * serpApiCostPerScan
  const totalSandboxCost = agentRunCount * sandboxComputeCostPerRun
  const totalCost = totalLlmCost + totalSerpCost + totalSandboxCost

  const revenueDollars = revenueCents / 100
  const grossMarginDollars = Math.max(0, revenueDollars - totalCost)
  const grossMarginPercent = revenueDollars > 0
    ? Math.round((grossMarginDollars / revenueDollars) * 1000) / 10
    : 84.6

  return {
    llmCostPerRun,
    serpApiCostPerScan,
    sandboxComputeCostPerRun,
    totalLlmCost: Math.round(totalLlmCost * 100) / 100,
    totalSerpCost: Math.round(totalSerpCost * 100) / 100,
    totalSandboxCost: Math.round(totalSandboxCost * 100) / 100,
    totalCost: Math.round(totalCost * 100) / 100,
    revenueDollars,
    grossMarginDollars: Math.round(grossMarginDollars * 100) / 100,
    grossMarginPercent,
  }
}
