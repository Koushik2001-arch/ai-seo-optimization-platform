'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, HelpCircle, LogOut, Sparkles, Zap } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export default function PricingPage() {
  const { data: session } = authClient.useSession()
  const [annual, setAnnual] = useState(false)

  const plans = [
    {
      name: 'Free',
      tagline: 'Starter workspace for site audits',
      forWhom: 'Everyone starting out',
      priceMonthly: 0,
      priceAnnual: 0,
      features: [
        'Live crawl up to 10 pages',
        'SEO, GEO & Local scorecards',
        '1 saved website & scan history',
        'Basic AI readiness check',
      ],
      notIncluded: [
        'AI training code suggestions & GitHub push',
        'Domain & SSL expiry alarms',
        'Autonomous AI Growth Agent',
        'Google Search Console & GA4 sync',
      ],
      cta: 'Start Free Profile',
      ctaHref: '/sign-up',
      popular: false,
    },
    {
      name: 'Pro',
      tagline: 'Full SEO + AI training + Expiry alarms',
      forWhom: 'Creators & growing websites',
      priceMonthly: 259,
      priceAnnual: 259,
      features: [
        'Everything in Free profile',
        'Full 50-page crawl & downloadable fix packs',
        'AI Visibility & Training code suggestions',
        'Domain & SSL Certificate Expiry Alarms',
        'Push SEO & AI files directly to GitHub branch',
        'Weekly scheduled rescans & alerts',
      ],
      notIncluded: [
        'Autonomous AI Growth Agent pipeline',
        'Google Search Console & GA4 OAuth sync',
      ],
      cta: 'Choose Pro (₹259/mo)',
      ctaHref: '/sign-up?plan=pro',
      popular: true,
    },
    {
      name: 'Pro Max',
      tagline: 'Autonomous AI Agent, Analytics & Ads',
      forWhom: 'Teams, startups & agencies',
      priceMonthly: 499,
      priceAnnual: 499,
      features: [
        'Everything in Pro profile',
        'Autonomous AI Growth Agent (Fixer, Strategist, Judge)',
        'Competitor gap insights & keyword ranking',
        'Google Search Console & GA4 OAuth sync',
        'Ads Campaign Planner & Creative Studio',
        'Unlimited websites, team seats & agency view',
      ],
      notIncluded: [],
      cta: 'Choose Pro Max (₹499/mo)',
      ctaHref: '/sign-up?plan=pro_max',
      popular: false,
    },
  ]

  const faqs = [
    {
      q: 'Do you guarantee a page 1 ranking on Google?',
      a: 'Never. Promising "top 10 on page 1" is dishonest. We guarantee measurable technical fixes, verified score improvements, monitored citations, and instant traffic with ads while organic rankings build naturally over 2 to 6 months.',
    },
    {
      q: 'How does the AI Agent Pipeline work?',
      a: 'The pipeline uses three specialized roles: The Fixer proposes code or CMS edits; the Senior Strategist optimizes for GEO formatting and internal links; and the Judge evaluates the work through a 2-layer gate (deterministic build/score check + LLM rubric) up to 5 rounds. You review and approve every change before anything is merged.',
    },
    {
      q: 'Can I add managed Instagram & YouTube ads?',
      a: 'Yes. The Ads Management Add-on is available on any paid plan for $99/mo. You connect your own Meta and Google ad accounts so you pay the platforms directly with zero ad markup, while Rank Riot handles creative generation, placement previews, and landing-page checks.',
    },
    {
      q: 'Can I cancel or switch plans anytime?',
      a: 'Yes. Subscriptions are billed month-to-month or annually. You can upgrade, downgrade, or cancel directly from your workspace billing settings at any time without penalties.',
    },
  ]

  return (
    <div className="min-h-screen bg-[#f4f2ec] text-[#171816] font-sans">
      <header className="max-w-[1280px] w-full mx-auto h-[78px] px-6 sm:px-10 flex items-center justify-between border-b border-[#deddd5]">
        <Link href="/" className="inline-flex items-center text-[20px] font-black tracking-[-1.1px]">
          <span className="w-[25px] h-[25px] mr-2 bg-[#c8ff36] rounded-full inline-grid place-items-center text-[15px] font-black -rotate-[9deg]">
            R
          </span>
          RANK<span className="font-normal">RIOT</span><span className="text-[#83ab21]">.</span>
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-[12px] font-bold text-[#51534c]">
          <Link href="/#what" className="hover:text-[#66831b]">What we do</Link>
          <Link href="/tools/meta-checker" className="hover:text-[#66831b]">Free Tools</Link>
          <Link href="/methodology" className="hover:text-[#66831b]">Methodology</Link>
          <Link href="/security" className="hover:text-[#66831b]">Security</Link>
          {session?.user ? (
            <button
              type="button"
              onClick={async () => {
                await authClient.signOut()
                window.location.reload()
              }}
              className="hover:text-[#991b1b] bg-transparent border-0 cursor-pointer font-bold text-[12px] text-[#51534c] flex items-center gap-1"
            >
              <LogOut size={13} /> Sign out
            </button>
          ) : (
            <Link href="/sign-in" className="hover:text-[#66831b]">Log in</Link>
          )}
        </nav>
        {session?.user ? (
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#c8ff36] text-[#171816] rounded text-[11px] font-bold hover:bg-[#d4ff69] transition-all"
          >
            Go to workspace <ArrowRight size={13} />
          </Link>
        ) : (
          <Link
            href="/sign-up"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#171816] text-white rounded text-[11px] font-bold hover:bg-[#34352f] transition-all"
          >
            Free site scan <ArrowRight size={13} />
          </Link>
        )}
      </header>

      <main className="max-w-[1280px] mx-auto px-6 sm:px-10 py-16">
        <div className="text-center max-w-[700px] mx-auto mb-12">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-widest text-[#76786f] uppercase">
            Pricing & Plans · Section 10
          </div>
          <h1 className="text-[38px] sm:text-[54px] font-black tracking-tight leading-none mt-3">
            Predictable pricing.<br />
            <span className="text-[#83ab21]">Measurable growth.</span>
          </h1>
          <p className="text-[14px] text-[#55574f] mt-3 leading-relaxed">
            Diagnose SEO & GEO issues for free. Upgrade when you want autonomous agent fixes, continuous monitoring, and paid ad traffic.
          </p>

          {/* Monthly / Annual Switch */}
          <div className="inline-flex items-center gap-3 mt-8 p-1.5 bg-[#e9e7df] rounded-full text-[12px] font-bold">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`px-4 py-1.5 rounded-full transition-all ${
                !annual ? 'bg-white text-[#171816] shadow-sm' : 'text-[#76786f]'
              }`}
            >
              Monthly billing
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`px-4 py-1.5 rounded-full transition-all flex items-center gap-1.5 ${
                annual ? 'bg-[#171816] text-[#c8ff36] shadow-sm' : 'text-[#76786f]'
              }`}
            >
              <span>Annual billing</span>
              <span className="text-[10px] bg-[#c8ff36] text-[#171816] px-1.5 py-0.2 rounded font-black">
                SAVE 20%
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const price = annual ? plan.priceAnnual : plan.priceMonthly
            return (
              <div
                key={plan.name}
                className={`relative flex flex-col justify-between p-6 rounded-lg border transition-all ${
                  plan.popular
                    ? 'bg-[#fffefa] border-[#171816] shadow-xl ring-2 ring-[#c8ff36]'
                    : 'bg-[#fffefa] border-[#deddd5] shadow-sm'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#171816] text-[#c8ff36] text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full flex items-center gap-1">
                    <Sparkles size={11} /> Most Popular
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[20px] font-black">{plan.name}</h3>
                    <span className="text-[10px] font-extrabold uppercase text-[#76786f]">
                      {plan.forWhom}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#76786f] mt-1">{plan.tagline}</p>

                  <div className="mt-6 mb-6">
                    <div className="flex items-baseline gap-1">
                      <span className="text-[36px] font-black tracking-tight">₹{price}</span>
                      <span className="text-[12px] text-[#76786f]">/ month</span>
                    </div>
                    {annual && plan.priceMonthly > 0 && (
                      <div className="text-[11px] text-[#66831b] font-bold mt-0.5">
                        Billed annually (₹{price * 12}/yr)
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 text-[12px] pt-4 border-t border-[#deddd5]">
                    {plan.features.map((feat) => (
                      <div key={feat} className="flex items-start gap-2">
                        <Check size={14} className="mt-0.5 text-[#83ab21] shrink-0" />
                        <span className="text-[#171816]">{feat}</span>
                      </div>
                    ))}
                    {plan.notIncluded.map((feat) => (
                      <div key={feat} className="flex items-start gap-2 opacity-40">
                        <span className="text-[14px] leading-none shrink-0">—</span>
                        <span className="text-[#76786f]">{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-8 pt-4">
                  <Link
                    href={plan.ctaHref}
                    className={`w-full py-3 rounded text-[12px] font-black text-center flex items-center justify-center gap-1.5 transition-all ${
                      plan.popular
                        ? 'bg-[#c8ff36] text-[#171816] hover:bg-[#d4ff69]'
                        : 'bg-[#171816] text-white hover:bg-[#34352f]'
                    }`}
                  >
                    <span>{plan.cta}</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>

        {/* Ads Add-on Banner */}
        <div className="mt-12 bg-[#171816] text-white p-8 rounded-lg border border-[#353630] flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-[700px]">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#c8ff36]">
              <Zap size={14} /> Optional Add-On · Section 4.11
            </div>
            <h3 className="text-[22px] font-black">Managed Ads Engine (Instagram & YouTube)</h3>
            <p className="text-[13px] text-[#a4a69b] leading-relaxed">
              Pair slow organic SEO with fast ad traffic in week one. Connect your own Meta and Google accounts. Includes creative generation (posters & video variants), placement previews, and landing-page preflight checks.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[28px] font-black text-[#c8ff36]">$99<span className="text-[13px] text-white font-normal">/mo flat</span></div>
            <div className="text-[11px] text-[#a4a69b] mt-1">Available on any paid plan</div>
          </div>
        </div>

        {/* FAQs */}
        <div className="mt-20 max-w-[850px] mx-auto">
          <h2 className="text-[24px] font-black tracking-tight text-center mb-8">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <div key={i} className="p-6 bg-[#fffefa] border border-[#deddd5] rounded-lg">
                <h3 className="text-[15px] font-black text-[#171816] flex items-center gap-2">
                  <HelpCircle size={16} className="text-[#83ab21]" />
                  {faq.q}
                </h3>
                <p className="text-[13px] text-[#55574f] mt-2 leading-relaxed pl-6">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="max-w-[1280px] w-full mx-auto py-8 px-6 sm:px-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#deddd5] text-[11px] text-[#818279]">
        <div>© 2026 Rank Riot · Transparent Business Model & Unit Economics</div>
        <div className="flex gap-4">
          <Link href="/methodology" className="hover:text-[#171816]">Methodology</Link>
          <Link href="/security" className="hover:text-[#171816]">Security</Link>
          <Link href="/tools/meta-checker" className="hover:text-[#171816]">Free Tools</Link>
          <Link href="/privacy" className="hover:text-[#171816]">Privacy</Link>
          <Link href="/terms" className="hover:text-[#171816]">Terms</Link>
        </div>
      </footer>
    </div>
  )
}
