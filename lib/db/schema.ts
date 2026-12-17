import { jsonb, pgTable, text, timestamp, boolean, integer, unique, index } from 'drizzle-orm/pg-core'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'good'
export type SeoFindingCategory = 'technical' | 'on-page' | 'performance' | 'structured-data' | 'geo' | 'local'

export type SeoFinding = {
  id: string
  url: string
  title: string
  severity: FindingSeverity
  evidence: string
  recommendation: string
  category?: SeoFindingCategory
  element?: string
}

export const seoProjects = pgTable('seo_projects', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  websiteUrl: text('websiteUrl').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [unique('seo_projects_user_website_unique').on(table.userId, table.websiteUrl)])

export const seoScans = pgTable('seo_scans', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  projectId: text('projectId').notNull(),
  score: integer('score').notNull(),
  pagesScanned: integer('pagesScanned').notNull(),
  findings: jsonb('findings').$type<SeoFinding[]>().notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const seoReportShares = pgTable('seo_report_shares', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  scanId: text('scanId').notNull(),
  tokenHash: text('tokenHash').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  expiresAt: timestamp('expiresAt').notNull(),
  revokedAt: timestamp('revokedAt'),
}, (table) => [unique('seo_report_shares_user_scan_unique').on(table.userId, table.scanId)])

export type SeoReviewAction = {
  id: string
  title: string
  detail: string
  expectedOutcome: string
  findingIds: string[]
  completed: boolean
}

export type SeoReviewStage = {
  id: string
  title: string
  priority: 'now' | 'next' | 'later'
  summary: string
  actions: SeoReviewAction[]
}

export type SeoAiReview = {
  id: string
  status: 'generating' | 'completed' | 'failed'
  stages: SeoReviewStage[]
  createdAt: Date | string
  updatedAt: Date | string
}

export const seoAiReviews = pgTable('seo_ai_reviews', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  scanId: text('scanId').notNull(),
  status: text('status').$type<SeoAiReview['status']>().notNull().default('generating'),
  stages: jsonb('stages').$type<SeoReviewStage[]>().notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [unique('seo_ai_reviews_user_scan_unique').on(table.userId, table.scanId)])

export type SeoContentDraftStatus = 'draft' | 'approved'

export const seoContentDrafts = pgTable('seo_content_drafts', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  scanId: text('scanId').notNull(),
  findingId: text('findingId').notNull(),
  url: text('url').notNull(),
  seoTitle: text('seoTitle').notNull(),
  metaDescription: text('metaDescription').notNull(),
  h1: text('h1').notNull(),
  intro: text('intro').notNull(),
  status: text('status').$type<SeoContentDraftStatus>().notNull().default('draft'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export type SeoContentDraft = typeof seoContentDrafts.$inferSelect
export type SeoContentDraftView = Omit<SeoContentDraft, 'userId' | 'createdAt' | 'updatedAt'> & {
  createdAt: string
  updatedAt: string
}

export const seoGithubPullRequests = pgTable('seo_github_pull_requests', {
  id: text('id').primaryKey(),
  proposalId: text('proposalId').notNull().unique(),
  userId: text('userId').notNull(),
  scanId: text('scanId').notNull(),
  draftId: text('draftId').notNull(),
  repositoryOwner: text('repositoryOwner').notNull(),
  repositoryName: text('repositoryName').notNull(),
  baseBranch: text('baseBranch').notNull(),
  headBranch: text('headBranch').notNull(),
  filePath: text('filePath').notNull(),
  fileSha: text('fileSha').notNull(),
  pullRequestUrl: text('pullRequestUrl').notNull(),
  pullRequestNumber: integer('pullRequestNumber').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type SeoDeploymentVerificationStatus = 'improved' | 'unchanged' | 'regressed'

export const seoDeploymentVerifications = pgTable('seo_deployment_verifications', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  pullRequestId: text('pullRequestId').notNull(),
  scanId: text('scanId').notNull(),
  baselineScanId: text('baselineScanId').notNull(),
  deploymentUrl: text('deploymentUrl').notNull(),
  baselineScore: integer('baselineScore').notNull(),
  score: integer('score').notNull(),
  scoreDelta: integer('scoreDelta').notNull(),
  pagesScanned: integer('pagesScanned').notNull(),
  status: text('status').$type<SeoDeploymentVerificationStatus>().notNull(),
  rollbackAt: timestamp('rollbackAt'),
  rollbackReason: text('rollbackReason'),
  rollbackReference: text('rollbackReference'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type SeoDeploymentVerification = typeof seoDeploymentVerifications.$inferSelect

export type AdsCampaignPlatform = 'meta' | 'google'
export type AdsCampaignObjective = 'awareness' | 'traffic' | 'leads' | 'sales'
export type AdsCampaignDraftStatus = 'draft'

export const adsCampaignDrafts = pgTable('ads_campaign_drafts', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  platform: text('platform').$type<AdsCampaignPlatform>().notNull(),
  campaignName: text('campaignName').notNull(),
  objective: text('objective').$type<AdsCampaignObjective>().notNull(),
  destinationUrl: text('destinationUrl').notNull(),
  dailyBudgetCents: integer('dailyBudgetCents').notNull(),
  status: text('status').$type<AdsCampaignDraftStatus>().notNull().default('draft'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export type AdsCampaignDraft = typeof adsCampaignDrafts.$inferSelect
export type AdsCampaignDraftView = Omit<AdsCampaignDraft, 'userId' | 'createdAt' | 'updatedAt'> & {
  createdAt: string
  updatedAt: string
}

export type AdsCreativeSource = 'upload' | 'generated'

export const adsCreatives = pgTable('ads_creatives', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  pathname: text('pathname').notNull(),
  filename: text('filename').notNull(),
  contentType: text('contentType').notNull(),
  sizeBytes: integer('sizeBytes').notNull(),
  source: text('source').$type<AdsCreativeSource>().notNull(),
  prompt: text('prompt'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type AdsCreative = typeof adsCreatives.$inferSelect
export type AdsCreativeView = Omit<AdsCreative, 'userId' | 'pathname' | 'createdAt'> & {
  createdAt: string
}

export type SeoScanFrequency = 'weekly' | 'monthly'
export type SeoScanScheduleStatus = 'scheduled' | 'succeeded' | 'failed' | 'paused'

export const seoScanSchedules = pgTable('seo_scan_schedules', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  projectId: text('projectId').notNull(),
  frequency: text('frequency').$type<SeoScanFrequency>().notNull(),
  nextRunAt: timestamp('nextRunAt').notNull(),
  lastRunAt: timestamp('lastRunAt'),
  lastStatus: text('lastStatus').$type<SeoScanScheduleStatus>().notNull().default('scheduled'),
  consecutiveFailures: integer('consecutiveFailures').notNull().default(0),
  lastError: text('lastError'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
}, (table) => [unique('seo_scan_schedules_user_project_unique').on(table.userId, table.projectId)])

export type SeoScanSchedule = typeof seoScanSchedules.$inferSelect

export type SeoScanAlertType = 'scan_failed' | 'scan_recovered' | 'score_regressed'

export const seoScanAlerts = pgTable('seo_scan_alerts', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  projectId: text('projectId').notNull(),
  scheduleId: text('scheduleId').notNull(),
  alertType: text('alertType').$type<SeoScanAlertType>().notNull(),
  message: text('message').notNull(),
  isRead: boolean('isRead').notNull().default(false),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type SeoScanAlert = typeof seoScanAlerts.$inferSelect

export const seoRankChecks = pgTable('seo_rank_checks', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  projectId: text('projectId').notNull(),
  keywords: jsonb('keywords').notNull(),
  competitorDomains: jsonb('competitorDomains').notNull(),
  locationCode: integer('locationCode').notNull(),
  languageCode: text('languageCode').notNull(),
  results: jsonb('results').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const seoRankTrackers = pgTable('seo_rank_trackers', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  projectId: text('projectId').notNull(),
  keywords: jsonb('keywords').notNull().default([]),
  competitorDomains: jsonb('competitorDomains').notNull().default([]),
  locationCode: integer('locationCode').notNull().default(2840),
  languageCode: text('languageCode').notNull().default('en'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer'

export const workspaces = pgTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdBy: text('createdby').notNull(),
  createdAt: timestamp('createdat').notNull().defaultNow(),
  updatedAt: timestamp('updatedat').notNull().defaultNow(),
})

export const workspaceMembers = pgTable('workspace_members', {
  id: text('id').primaryKey(),
  workspaceId: text('workspaceid').notNull(),
  userId: text('userid').notNull(),
  role: text('role').$type<WorkspaceRole>().notNull(),
  createdAt: timestamp('createdat').notNull().defaultNow(),
}, (table) => [unique('workspace_members_workspaceid_userid_unique').on(table.workspaceId, table.userId)])

export const workspaceInvitations = pgTable('workspace_invitations', {
  id: text('id').primaryKey(),
  workspaceId: text('workspaceid').notNull(),
  email: text('email').notNull(),
  role: text('role').$type<Exclude<WorkspaceRole, 'owner'>>().notNull(),
  tokenHash: text('tokenhash').notNull().unique(),
  invitedBy: text('invitedby').notNull(),
  expiresAt: timestamp('expiresat').notNull(),
  acceptedAt: timestamp('acceptedat'),
  createdAt: timestamp('createdat').notNull().defaultNow(),
})

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  workspaceId: text('workspaceid').notNull(),
  actorUserId: text('actoruserid').notNull(),
  action: text('action').notNull(),
  targetType: text('targettype').notNull(),
  targetId: text('targetid'),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('createdat').notNull().defaultNow(),
})

export type WorkspaceApprovalStatus = 'pending' | 'approved' | 'changes_requested'

export const workspaceApprovalRequests = pgTable('workspace_approval_requests', {
  id: text('id').primaryKey(),
  workspaceId: text('workspaceid').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  status: text('status').$type<WorkspaceApprovalStatus>().notNull().default('pending'),
  createdBy: text('createdby'),
  decidedBy: text('decidedby'),
  decisionNote: text('decisionnote'),
  createdAt: timestamp('createdat').notNull().defaultNow(),
  updatedAt: timestamp('updatedat').notNull().defaultNow(),
}, (table) => [index('workspace_approval_requests_workspace_created_at_idx').on(table.workspaceId, table.createdAt.desc())])

export const workspaceComments = pgTable('workspace_comments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspaceid').notNull(),
  requestId: text('requestid').notNull(),
  authorUserId: text('authoruserid'),
  body: text('body').notNull(),
  createdAt: timestamp('createdat').notNull().defaultNow(),
}, (table) => [index('workspace_comments_request_created_at_idx').on(table.requestId, table.createdAt)])

export const workspaceSettings = pgTable('workspace_settings', {
  workspaceId: text('workspaceid').primaryKey(),
  brandName: text('brandname').notNull().default(''),
  logoUrl: text('logourl'),
  brandColor: text('brandcolor').notNull().default('#C8FF36'),
  updatedBy: text('updatedby'),
  updatedAt: timestamp('updatedat').notNull().defaultNow(),
})

export type Workspace = typeof workspaces.$inferSelect
export type WorkspaceMember = typeof workspaceMembers.$inferSelect
export type WorkspaceInvitation = typeof workspaceInvitations.$inferSelect
export type AuditLog = typeof auditLogs.$inferSelect

export type AgentRunStatus = 'running' | 'completed' | 'rejected' | 'escalated'
export type AgentChangeType = 'meta' | 'schema' | 'content' | 'robots' | 'performance'
export type AgentChangeStatus = 'pending' | 'approved' | 'rejected'

export const agentRuns = pgTable('agent_runs', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  scanId: text('scanId').notNull(),
  status: text('status').$type<AgentRunStatus>().notNull().default('running'),
  totalRounds: integer('totalRounds').notNull().default(1),
  totalCostCents: integer('totalCostCents').notNull().default(0),
  baselineScore: integer('baselineScore').notNull(),
  projectedScore: integer('projectedScore').notNull(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const agentRounds = pgTable('agent_rounds', {
  id: text('id').primaryKey(),
  runId: text('runId').notNull(),
  roundNumber: integer('roundNumber').notNull(),
  fixerLog: text('fixerLog').notNull(),
  strategistLog: text('strategistLog').notNull(),
  deterministicGatePassed: boolean('deterministicGatePassed').notNull().default(false),
  deterministicNotes: text('deterministicNotes').notNull().default(''),
  rubricReviewPassed: boolean('rubricReviewPassed').notNull().default(false),
  rubricVerdict: text('rubricVerdict').notNull().default(''),
  rejectionReason: text('rejectionReason'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export const agentChanges = pgTable('agent_changes', {
  id: text('id').primaryKey(),
  runId: text('runId').notNull(),
  roundId: text('roundId').notNull(),
  filePath: text('filePath').notNull(),
  changeType: text('changeType').$type<AgentChangeType>().notNull(),
  diff: text('diff').notNull(),
  reason: text('reason').notNull(),
  expectedEffect: text('expectedEffect').notNull(),
  status: text('status').$type<AgentChangeStatus>().notNull().default('pending'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type AgentRun = typeof agentRuns.$inferSelect
export type AgentRound = typeof agentRounds.$inferSelect
export type AgentChange = typeof agentChanges.$inferSelect

export type CmsProvider = 'wordpress' | 'shopify' | 'webflow' | 'wix'
export type CmsConnectionStatus = 'connected' | 'disconnected' | 'error'

export const cmsConnections = pgTable('cms_connections', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  provider: text('provider').$type<CmsProvider>().notNull(),
  siteUrl: text('siteUrl').notNull(),
  status: text('status').$type<CmsConnectionStatus>().notNull().default('connected'),
  apiEndpoint: text('apiEndpoint').notNull(),
  encryptedToken: text('encryptedToken').notNull(),
  lastSyncAt: timestamp('lastSyncAt'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const cmsRollbacks = pgTable('cms_rollbacks', {
  id: text('id').primaryKey(),
  connectionId: text('connectionId').notNull(),
  userId: text('userId').notNull(),
  snapshot: jsonb('snapshot').notNull(),
  reason: text('reason').notNull(),
  restoredAt: timestamp('restoredAt'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type CmsConnection = typeof cmsConnections.$inferSelect
export type CmsRollback = typeof cmsRollbacks.$inferSelect

export type UserPlanTier = 'free' | 'pro' | 'pro_max'

export const userPlans = pgTable('user_plans', {
  userId: text('userId').primaryKey(),
  planTier: text('planTier').$type<UserPlanTier>().notNull().default('free'),
  monthlyPriceInr: integer('monthlyPriceInr').notNull().default(0),
  status: text('status').$type<'active' | 'cancelled'>().notNull().default('active'),
  paymentProvider: text('paymentProvider').notNull().default('local'),
  stripeCustomerId: text('stripeCustomerId'),
  stripeSubscriptionId: text('stripeSubscriptionId'),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
})

export type UserPlanRow = typeof userPlans.$inferSelect


