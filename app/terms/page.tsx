import type { Metadata } from 'next'
import { LegalDocument } from '@/components/legal-document'
import '../legal.css'

export const metadata: Metadata = {
  title: 'Terms of Service draft · Rank Riot',
  description: 'Draft terms of service for Rank Riot. This template contains placeholders and is not ready for production use.',
  robots: { index: false, follow: false },
}

const sections = [
  {
    title: 'Agreement and provider',
    paragraphs: ['These draft terms govern your access to Rank Riot, operated by [LEGAL COMPANY NAME], a [ENTITY TYPE] in [JURISDICTION] with an address at [BUSINESS ADDRESS] (“Rank Riot,” “we,” “us”). By using the service, you agree to these terms. If you do not agree, do not use it. Complete the contracting entity, jurisdiction, and effective date before publication.'],
  },
  {
    title: 'Eligibility and accounts',
    paragraphs: ['You must be at least [MINIMUM AGE] and legally able to enter into an agreement. You are responsible for keeping your account credentials secure, providing accurate account information, and activity under your account. If you use Rank Riot for an organization, you confirm that you have authority to bind it.'],
  },
  {
    title: 'The service',
    paragraphs: ['Rank Riot provides website analysis, workspace tools, campaign planning and creative assistance, and connected-account reporting as available in your plan. Features may change. Website scans analyze pages accessible on the public web; do not submit URLs or content you do not have permission to use.', 'Connected-account features operate only after you authorize the relevant provider. Meta Ads reporting is read-only and retrieves account and campaign insights; it does not create, change, or deliver ads. Provider availability, permissions, and data accuracy are controlled in part by the provider.'],
  },
  {
    title: 'Acceptable use and your content',
    paragraphs: ['You retain rights to content you submit, subject to the permissions needed for us to provide the service. You grant Rank Riot a limited, non-exclusive permission to process that content to operate, secure, and improve the features you request. Specify any additional use of content, including model training, only if it actually occurs: [CONTENT USE / AI TRAINING POLICY].', 'You must not misuse the service, probe or disrupt systems, violate another person’s rights, bypass access controls, submit unlawful content, or use connected accounts without authorization. You are responsible for complying with website, advertising, and third-party platform rules.'],
  },
  {
    title: 'AI-assisted outputs and no guarantees',
    paragraphs: ['Recommendations, generated content, and analysis may be incomplete or inaccurate and require your review. They are informational tools, not legal, financial, advertising, or professional advice. Search rankings, traffic, leads, ad performance, and business outcomes are not guaranteed. You are responsible for reviewing and approving actions before using generated materials.'],
  },
  {
    title: 'Plans, payments, and cancellation',
    paragraphs: ['If paid plans are offered, describe the plans, billing frequency, trial terms, taxes, renewal, cancellation method, refunds, and payment processor here: [PRICING AND BILLING TERMS]. If no paid plans are active, remove this section or state that clearly.'],
  },
  {
    title: 'Suspension and termination',
    paragraphs: ['You may stop using the service at any time. We may suspend or terminate access for [SPECIFIC REASONS AND PROCESS], subject to applicable law. Explain what happens to account data and connected-provider authorizations after termination, and how users can export or request deletion: [TERMINATION AND DATA HANDLING].'],
  },
  {
    title: 'Disclaimers and liability',
    paragraphs: ['To the extent permitted by law, the service is provided “as is” and “as available,” without warranties beyond those that cannot legally be excluded. Set any liability limits, exclusions, mandatory consumer protections, and exceptions only after review by qualified counsel: [JURISDICTION-SPECIFIC WARRANTY AND LIABILITY TERMS].'],
  },
  {
    title: 'Disputes and governing law',
    paragraphs: ['These terms are governed by the laws of [GOVERNING JURISDICTION], excluding conflict-of-law rules, subject to mandatory consumer protections. Identify the courts or dispute process, notice and informal-resolution steps, and any arbitration provisions only after legal review: [DISPUTE PROCESS AND VENUE].'],
  },
  {
    title: 'Changes and contact',
    paragraphs: ['We will provide notice of material changes through [NOTICE METHOD]. The updated terms apply from [EFFECTIVE DATE / EFFECTIVE-ON-ACCEPTANCE RULE]. Contact [LEGAL COMPANY NAME] at [LEGAL CONTACT EMAIL] or [BUSINESS ADDRESS] with questions.'],
  },
]

export default function TermsPage() {
  return <LegalDocument kind="Terms of service" title="Terms of service" summary="The rules for using Rank Riot, its analysis tools, workspace features, and connected-account reporting." reviewed="[DATE]" sections={sections} />
}
