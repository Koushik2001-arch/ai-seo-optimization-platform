import type { Metadata } from 'next'
import { LegalDocument } from '@/components/legal-document'
import '../legal.css'

export const metadata: Metadata = {
  title: 'Privacy Notice draft · Rank Riot',
  description: 'Draft privacy notice for Rank Riot. This template contains placeholders and is not ready for production use.',
  robots: { index: false, follow: false },
}

const sections = [
  {
    title: 'Who we are and how to reach us',
    paragraphs: [
      'Rank Riot is operated by [LEGAL COMPANY NAME], a [ENTITY TYPE] organized under the laws of [JURISDICTION], with its principal address at [BUSINESS ADDRESS]. For privacy questions or requests, contact [PRIVACY CONTACT NAME / ROLE] at [PRIVACY CONTACT EMAIL] or [POSTAL ADDRESS].',
      'For applicable privacy laws, identify the controller or business responsible for the information and any local representative at [CONTROLLER / REPRESENTATIVE DETAILS].',
    ],
  },
  {
    title: 'Information we handle',
    paragraphs: ['Depending on how you use the service, Rank Riot may handle the following categories. Confirm each category, its source, and whether it is stored before publishing this notice:'],
    bullets: [
      'Account details, such as your name, email address, authentication records, and account preferences.',
      'Workspace content you submit or create, including website URLs, technical scan findings, campaign drafts, creative content, and support messages.',
      'Information retrieved from an account you choose to connect. Meta Ads connects per signed-in user. Reporting requests ads_read, and guarded campaign actions request ads_management. Campaign creation or pause actions require a separate confirmation in the app. Connected Google services may retrieve data under the permissions shown during their authorization flow.',
      'Basic device, diagnostic, and usage information needed to operate, protect, and troubleshoot the service. Confirm the exact analytics and logging configuration before launch.',
      'Billing and transaction information if paid features are enabled. Confirm the payment processor and the data it receives.',
    ],
  },
  {
    title: 'How we use information',
    paragraphs: ['We use information only for the purposes described here and permitted by applicable law. Confirm the lawful basis that applies in each region. Potential purposes include:'],
    bullets: [
      'Creating and securing accounts, providing workspaces, and saving user-requested projects and reports.',
      'Fetching public pages that a user submits for technical analysis and presenting the resulting findings.',
      'Providing connected-account reporting only after the user authorizes the relevant provider and selects an account.',
      'Responding to support requests, maintaining service reliability, preventing abuse, and meeting legal obligations.',
      'Processing payments and communicating material service changes, where those features are enabled.',
    ],
  },
  {
    title: 'Connected accounts and third parties',
    paragraphs: [
      'If you connect Meta or another provider, that provider authenticates you and grants Rank Riot the permissions displayed in its authorization flow. Rank Riot’s Meta Ads reporting is designed to read account and campaign performance; it does not create, edit, or deliver ads. You can disconnect or revoke access through [IN-APP INSTRUCTIONS] and the provider’s account settings. Verify connector behavior and provider-specific retention before launch.',
      'Service providers may process information for hosting, database, authentication, analytics, AI-assisted features, customer support, and payment processing. Before publication, list the actual providers, their roles, links to their privacy terms, and whether they process data in other countries: [CURRENT SUBPROCESSOR LIST AND LINKS].',
      'We do not sell personal information [CONFIRM THIS STATEMENT AND DEFINE “SELL” / “SHARE” UNDER APPLICABLE LAW]. We disclose information only as described here, at your direction, or when legally required.',
    ],
  },
  {
    title: 'Retention and deletion',
    paragraphs: [
      'We retain each category of information for [RETENTION PERIODS BY CATEGORY] or as needed for the purposes above, legal obligations, dispute resolution, and security. Specify separate periods for account records, scans, connected-account reports, logs, backups, and billing records.',
      'You can delete your account from Account & privacy in the signed-in workspace. The app removes active workspace records, connected-account tokens stored here, and private creative files. This does not delete GitHub pull requests already created, data held by third-party providers, or backup copies immediately. Before publication, specify retention periods, legal exceptions, response times for other requests, and the backup deletion schedule.',
    ],
  },
  {
    title: 'Security and international processing',
    paragraphs: [
      'We use appropriate administrative, technical, and organizational safeguards for the information we process. No online service can guarantee absolute security. Document the safeguards actually in place and the process for handling security incidents: [SECURITY PRACTICES AND INCIDENT CONTACT].',
      'Information may be processed in [COUNTRIES / REGIONS]. Where required, identify the transfer mechanism and safeguards used for international transfers: [TRANSFER MECHANISM].',
    ],
  },
  {
    title: 'Your privacy rights',
    paragraphs: [
      'Depending on your location, you may have rights to access, correct, delete, restrict, object to, or receive a copy of certain personal information, and to withdraw consent or complain to a regulator. Explain how to exercise rights, identity checks, response times, appeal rights, and the relevant supervisory authority for each applicable jurisdiction: [REGIONAL RIGHTS PROCESS].',
      'Rank Riot does not knowingly direct the service to children under [MINIMUM AGE]. If this is not accurate, replace this statement and describe the safeguards that apply.',
    ],
  },
  {
    title: 'Changes to this notice',
    paragraphs: ['We may update this notice as the service or legal requirements change. Before launch, specify how users will be notified of material changes and how the effective date will be shown: [NOTICE METHOD].'],
  },
  {
    title: 'Contact and complaints',
    paragraphs: ['Privacy contact: [NAME / ROLE], [LEGAL COMPANY NAME], [POSTAL ADDRESS], [PRIVACY CONTACT EMAIL]. If applicable, add your data protection officer, local representative, and regulator complaint details: [ADDITIONAL CONTACTS].'],
  },
]

export default function PrivacyPage() {
  return <LegalDocument kind="Privacy notice" title="Privacy notice" summary="How Rank Riot handles account, website scan, workspace, and connected-account information." reviewed="[DATE]" sections={sections} />
}
