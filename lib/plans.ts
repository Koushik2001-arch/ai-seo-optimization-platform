export type PlanTier = 'free' | 'pro' | 'pro_max'

export type PlanDefinition = {
  id: PlanTier
  name: string
  badge: string
  priceInr: number
  priceLabel: string
  tagline: string
  highlight?: boolean
  features: string[]
}

export const USER_PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Profile',
    badge: 'Free',
    priceInr: 0,
    priceLabel: '₹0 / month',
    tagline: 'Starter workspace for basic site audits and checks',
    features: [
      'Live website crawl (up to 10 pages)',
      'Core SEO score & issue breakdown',
      '1 saved website & scan history',
      'Basic AI readiness check',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro Profile',
    badge: 'Pro',
    priceInr: 259,
    priceLabel: '₹259 / month',
    tagline: 'Full SEO + AI training + Domain & SSL expiry alarms',
    highlight: true,
    features: [
      'Everything in Free Profile',
      'Full 50-page crawl & downloadable fix packs',
      'AI Visibility & Training code suggestions (ChatGPT, Gemini, Perplexity)',
      'Domain & SSL Certificate Expiry Alarms (.com, .in, .co.in, etc.)',
      'Push SEO & AI files directly to your GitHub branch',
      'Weekly scheduled scans & regression alerts',
    ],
  },
  pro_max: {
    id: 'pro_max',
    name: 'Pro Max Profile',
    badge: 'Pro Max',
    priceInr: 499,
    priceLabel: '₹499 / month',
    tagline: 'Autonomous AI Growth Agent, Analytics & Multi-Channel Ads',
    features: [
      'Everything in Pro Profile',
      'Autonomous AI Growth Agent (Fixer, Strategist, Judge pipeline)',
      'Competitor gap insights & keyword rank tracking',
      'Google Search Console & GA4 OAuth sync',
      'Ads Campaign Planner & AI Creative Studio',
      'Unlimited websites, team seats & agency view',
    ],
  },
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
