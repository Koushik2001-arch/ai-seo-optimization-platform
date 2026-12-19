export type PlanTier = 'free' | 'pro' | 'pro_max'

export type PlanLimits = {
  websites: number
  dailyKeywords: number
  dailyPrompts: number
  aiVisibilityReportsPerDay: number
  crawlPagesPerScan: number
}

export type PlanDefinition = {
  id: PlanTier
  name: string
  badge: string
  priceInr: number
  priceLabel: string
  tagline: string
  highlight?: boolean
  limits: PlanLimits
  features: string[]
  seoFeatures: string[]
  aiVisibilityFeatures: string[]
  notIncluded: string[]
}

export const USER_PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Profile',
    badge: 'Free',
    priceInr: 0,
    priceLabel: '₹0 / month',
    tagline: 'Core SEO checks, position tracking & basic site audits',
    limits: {
      websites: 1,
      dailyKeywords: 25,
      dailyPrompts: 0,
      aiVisibilityReportsPerDay: 0,
      crawlPagesPerScan: 10,
    },
    features: [
      '1 website to monitor (up to 10 pages per scan)',
      'Basic keyword research and competitor analysis',
      'Position Tracking & Site Audit',
      'Content creation and optimization',
    ],
    seoFeatures: [
      '1 website to monitor (live crawl up to 10 pages)',
      'Basic keyword research and competitor analysis',
      'Position Tracking & SEO/GEO/Local scorecards',
      'Site Audit & issue breakdown',
      'Content creation and optimization',
    ],
    aiVisibilityFeatures: [],
    notIncluded: [
      'Track performance in AI search',
      'Monitor AI sentiment',
      'AI visibility reports for any domain',
      'Monitor custom prompts',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro Profile',
    badge: 'Pro',
    priceInr: 259,
    priceLabel: '₹259 / month',
    tagline: 'Full SEO + AI Visibility + Domain & SSL expiry alarms',
    highlight: true,
    limits: {
      websites: 5,
      dailyKeywords: 500,
      dailyPrompts: 50,
      aiVisibilityReportsPerDay: 300,
      crawlPagesPerScan: 50,
    },
    features: [
      '5 websites to monitor & 500 keywords to track daily',
      'Keyword research, optimization & competitor insights tools',
      '50 AI prompts/day, 1 domain AI brand performance & 300 AI reports/day',
      'AI-ready Site Audit & MCP / GitHub branch push',
      'Domain & SSL Certificate Expiry Alarms (.com, .in, .co.in, etc.)',
      'Weekly scheduled scans & regression alerts',
    ],
    seoFeatures: [
      '5 websites to monitor (up to 50 pages per scan)',
      '500 keywords to track daily',
      'Keyword research and optimization tools',
      'Competitors insights tools',
      'MCP access & GitHub branch push',
      'Domain & SSL Certificate Expiry Alarms',
    ],
    aiVisibilityFeatures: [
      '50 prompts to track daily',
      '1 domain for AI brand performance',
      '300 AI visibility reports per day',
      'AI-ready Site Audit',
    ],
    notIncluded: [
      'Autonomous AI Growth Agent pipeline',
      'Google Search Console & GA4 OAuth sync',
    ],
  },
  pro_max: {
    id: 'pro_max',
    name: 'Pro Max Profile',
    badge: 'Pro Max',
    priceInr: 499,
    priceLabel: '₹499 / month',
    tagline: 'Multi-site SEO, AI Visibility, Autonomous Agent & Ads',
    limits: {
      websites: 15,
      dailyKeywords: 1500,
      dailyPrompts: 100,
      aiVisibilityReportsPerDay: 300,
      crawlPagesPerScan: 50,
    },
    features: [
      '15 websites to monitor & 1,500 keywords to track daily',
      'Historical SEO data & keyword cannibalization analysis',
      'Multi-location/device tracking & 100 AI prompts/day',
      'Autonomous AI Growth Agent (Fixer, Strategist, Judge pipeline)',
      'Google Search Console & GA4 OAuth sync',
      'Ads Campaign Planner & AI Creative Studio',
    ],
    seoFeatures: [
      '15 websites to monitor',
      '1,500 keywords to track daily',
      'Historical SEO data',
      'Keyword cannibalization analysis',
      'Multi-location/device tracking',
      'Autonomous AI Growth Agent & GSC/GA4 OAuth sync',
    ],
    aiVisibilityFeatures: [
      '100 prompts to track daily',
      'Multi-surface AI sentiment & citation tracking',
    ],
    notIncluded: [],
  },
}

export const CUSTOM_ENTERPRISE_PLAN = {
  id: 'custom' as const,
  name: 'Custom / Agency',
  badge: 'Custom',
  tagline: 'High-volume SEO share of voice, API data & 200 AI prompts/day',
  limits: {
    websites: 40,
    dailyKeywords: 5000,
    dailyPrompts: 200,
    aiVisibilityReportsPerDay: 1000,
    crawlPagesPerScan: 50,
  },
  seoFeatures: [
    '40 websites to monitor',
    '5,000 keywords to track daily',
    'SEO share of voice',
    'API data integration',
  ],
  aiVisibilityFeatures: [
    '200 prompts to track daily',
  ],
}

export const PLAN_LIST: PlanDefinition[] = [
  USER_PLANS.free,
  USER_PLANS.pro,
  USER_PLANS.pro_max,
]

export function isValidPlanTier(value: unknown): value is PlanTier {
  return value === 'free' || value === 'pro' || value === 'pro_max'
}

const PLAN_RANK: Record<PlanTier, number> = {
  free: 0,
  pro: 1,
  pro_max: 2,
}

export function hasPlanAccess(userPlan: PlanTier, requiredPlan: PlanTier): boolean {
  return PLAN_RANK[userPlan] >= PLAN_RANK[requiredPlan]
}

export type GatedTabId =
  | 'overview'
  | 'websites'
  | 'reports'
  | 'agent'
  | 'ai-visibility'
  | 'monitoring'
  | 'keywords'
  | 'competitors'
  | 'analytics'
  | 'ads'
  | 'creatives'
  | 'team'
  | 'billing'
  | 'profile'

export const TAB_REQUIRED_PLAN: Record<GatedTabId, PlanTier> = {
  overview: 'free',
  websites: 'free',
  reports: 'free',
  billing: 'free',
  profile: 'free',
  'ai-visibility': 'pro',
  monitoring: 'pro',
  agent: 'pro_max',
  keywords: 'pro_max',
  competitors: 'pro_max',
  analytics: 'pro_max',
  ads: 'pro_max',
  creatives: 'pro_max',
  team: 'pro_max',
}

export type QuotaCheckResult = {
  allowed: boolean
  limit: number
  current: number
  planTier: PlanTier
  message?: string
}

export function checkWebsiteQuota(
  planTier: PlanTier,
  existingWebsiteCount: number,
  isExistingProject: boolean,
): QuotaCheckResult {
  const limit = USER_PLANS[planTier].limits.websites
  if (isExistingProject || existingWebsiteCount < limit) {
    return { allowed: true, limit, current: existingWebsiteCount, planTier }
  }
  return {
    allowed: false,
    limit,
    current: existingWebsiteCount,
    planTier,
    message: `${USER_PLANS[planTier].name} allows monitoring up to ${limit} website${limit === 1 ? '' : 's'}. Upgrade your plan to add more websites.`,
  }
}

export function checkKeywordQuota(planTier: PlanTier, keywordCount: number): QuotaCheckResult {
  const limit = USER_PLANS[planTier].limits.dailyKeywords
  if (keywordCount <= limit) {
    return { allowed: true, limit, current: keywordCount, planTier }
  }
  return {
    allowed: false,
    limit,
    current: keywordCount,
    planTier,
    message: `${USER_PLANS[planTier].name} supports up to ${limit.toLocaleString()} daily keywords. Upgrade your plan for higher keyword limits.`,
  }
}

export function checkPromptQuota(planTier: PlanTier, promptCountToday: number): QuotaCheckResult {
  const limit = USER_PLANS[planTier].limits.dailyPrompts
  if (promptCountToday < limit) {
    return { allowed: true, limit, current: promptCountToday, planTier }
  }
  return {
    allowed: false,
    limit,
    current: promptCountToday,
    planTier,
    message: `${USER_PLANS[planTier].name} allows up to ${limit} AI visibility prompts per day. Upgrade your plan for higher prompt limits.`,
  }
}
