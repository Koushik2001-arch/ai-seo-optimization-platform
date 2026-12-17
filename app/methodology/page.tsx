import Link from 'next/link'
import { ArrowRight, Bot, CheckCircle2, Compass, Cpu, FileCheck2, Gauge, Lock, Search, ShieldCheck } from 'lucide-react'

export default function MethodologyPage() {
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
          <Link href="/pricing" className="hover:text-[#66831b]">Pricing</Link>
          <Link href="/security" className="hover:text-[#66831b]">Security</Link>
          <Link href="/sign-in" className="hover:text-[#66831b]">Log in</Link>
        </nav>
        <Link
          href="/sign-up"
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#171816] text-white rounded text-[11px] font-bold hover:bg-[#34352f] transition-all"
        >
          Free site scan <ArrowRight size={13} />
        </Link>
      </header>

      <main className="max-w-[960px] mx-auto px-6 sm:px-10 py-16 space-y-12">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-widest text-[#76786f] uppercase">
            Proof & Transparency · Section 5 & 16
          </div>
          <h1 className="text-[38px] sm:text-[52px] font-black tracking-tight leading-none">
            Scoring Methodology & Trust Principles
          </h1>
          <p className="text-[15px] text-[#55574f] leading-relaxed max-w-[760px]">
            Every score, issue count, and recommendation in Rank Riot comes directly from live crawls, strict deterministic checks, and real API data. We never show hardcoded numbers, fake metrics, or unverified gains.
          </p>
        </div>

        {/* Core Rules for Trust */}
        <section className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-2 text-[12px] font-black text-[#83ab21] uppercase tracking-wider">
            <ShieldCheck size={16} /> Section 4.2 & 16: Non-Negotiable Trust Rules
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <h3 className="text-[15px] font-black">1. Evidence for Every Finding</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                No vague warnings. Every flagged issue cites the exact URL, HTML element, line reference, or response header responsible.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="text-[15px] font-black">2. Breakdown Over Bare Numbers</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                Scores are never monolithic black boxes. You see the exact contribution of technical, on-page, performance, and structured data signals.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="text-[15px] font-black">3. Real Work in the Queue</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                Live scan progress streams real crawler status. Gauges animate only when verified data arrives from the engine.
              </p>
            </div>
          </div>
        </section>

        {/* Core SEO Score Formula */}
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <Gauge size={20} className="text-[#83ab21]" />
            <h2 className="text-[24px] font-black tracking-tight">1. Core SEO Score (0 to 100)</h2>
          </div>
          <p className="text-[13px] text-[#55574f] leading-relaxed">
            The overall SEO score is a weighted composite of four distinct technical categories. For each scanned page, bounded severity penalties are deducted from a base score of 100:
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="p-4 bg-[#fffefa] border border-[#deddd5] rounded-lg">
              <div className="text-[28px] font-black text-[#171816]">30%</div>
              <div className="text-[11px] font-bold text-[#76786f] uppercase mt-1">Technical SEO</div>
              <p className="text-[10px] text-[#76786f] mt-1">HTTP status, redirect chains, canonical tags, robots.txt, sitemap, SSL</p>
            </div>
            <div className="p-4 bg-[#fffefa] border border-[#deddd5] rounded-lg">
              <div className="text-[28px] font-black text-[#171816]">35%</div>
              <div className="text-[11px] font-bold text-[#76786f] uppercase mt-1">On-Page Content</div>
              <p className="text-[10px] text-[#76786f] mt-1">Title tags, meta descriptions, H1/H2 hierarchy, image alt text, internal links</p>
            </div>
            <div className="p-4 bg-[#fffefa] border border-[#deddd5] rounded-lg">
              <div className="text-[28px] font-black text-[#171816]">20%</div>
              <div className="text-[11px] font-bold text-[#76786f] uppercase mt-1">Performance</div>
              <p className="text-[10px] text-[#76786f] mt-1">Core Web Vitals (LCP, INP, CLS), page weight, mobile viewport responsiveness</p>
            </div>
            <div className="p-4 bg-[#fffefa] border border-[#deddd5] rounded-lg">
              <div className="text-[28px] font-black text-[#171816]">15%</div>
              <div className="text-[11px] font-bold text-[#76786f] uppercase mt-1">Structured Data</div>
              <p className="text-[10px] text-[#76786f] mt-1">Valid JSON-LD schemas (Organization, Product, FAQ, Article, LocalBusiness)</p>
            </div>
          </div>

          <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded text-[12px] text-[#55574f] space-y-1">
            <div className="font-bold text-[#171816]">Penalty Weights per Finding:</div>
            <div>• <strong>Critical (–30 pts):</strong> Blocked indexation, missing canonical on duplicated content, 5xx server errors, missing titles.</div>
            <div>• <strong>High (–20 pts):</strong> Missing meta descriptions, broken internal links, severe Core Web Vitals latency.</div>
            <div>• <strong>Medium (–10 pts):</strong> Truncated titles, missing image alt text, invalid schema syntax.</div>
            <div>• <strong>Low (–4 pts):</strong> Missing OpenGraph images, minor heading hierarchy skips.</div>
          </div>
        </section>

        {/* GEO Score Formula */}
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <Bot size={20} className="text-[#83ab21]" />
            <h2 className="text-[24px] font-black tracking-tight">2. GEO Score: Generative Engine Optimization (0 to 100)</h2>
          </div>
          <p className="text-[13px] text-[#55574f] leading-relaxed">
            GEO measures how effectively your content can be read, understood, and cited by AI answer engines (ChatGPT, Claude, Perplexity, Google AI Overviews):
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 bg-[#fffefa] border border-[#deddd5] rounded-lg space-y-2">
              <h3 className="text-[14px] font-black">Quotability & Answer Structure</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                Direct answer paragraphs, definition blocks, structured FAQ lists, and markdown tables that large language models can extract directly without hallucination.
              </p>
            </div>
            <div className="p-5 bg-[#fffefa] border border-[#deddd5] rounded-lg space-y-2">
              <h3 className="text-[14px] font-black">Entity Clarity & Knowledge Graphs</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                Consistent brand entity definitions, verified author profiles, comprehensive About pages, and authoritative <code className="bg-[#f4f2ec] px-1 py-0.5 rounded text-[11px]">sameAs</code> links connecting your domain to Wikipedia, Wikidata, and social profiles.
              </p>
            </div>
            <div className="p-5 bg-[#fffefa] border border-[#deddd5] rounded-lg space-y-2">
              <h3 className="text-[14px] font-black">AI Crawler Access Permissions</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                Explicit allowances in <code className="bg-[#f4f2ec] px-1 py-0.5 rounded text-[11px]">robots.txt</code> for GPTBot, ClaudeBot, PerplexityBot, and Google-Extended, ensuring AI search agents are not accidentally blocked.
              </p>
            </div>
            <div className="p-5 bg-[#fffefa] border border-[#deddd5] rounded-lg space-y-2">
              <h3 className="text-[14px] font-black">llms.txt Standard Presence</h3>
              <p className="text-[12px] text-[#55574f] leading-relaxed">
                Verification of a curated <code className="bg-[#f4f2ec] px-1 py-0.5 rounded text-[11px]">/llms.txt</code> file providing structured site overviews and documentation references formatted specifically for context-window injection.
              </p>
            </div>
          </div>
        </section>

        {/* The Two-Layer Judge Engine */}
        <section className="bg-[#171816] text-white rounded-lg p-8 border border-[#353630] space-y-6">
          <div className="flex items-center gap-2 text-[#c8ff36] text-[12px] font-black uppercase tracking-wider">
            <Cpu size={16} /> Section 4.7: The Two-Layer AI Agent Judge
          </div>
          <div>
            <h2 className="text-[22px] font-black">How Autonomous Fixes Are Evaluated</h2>
            <p className="text-[13px] text-[#a4a69b] mt-1 leading-relaxed">
              When our AI Fixer and Strategist agents propose code or CMS edits, they must pass a rigorous 2-layer judge before reaching your review queue:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="p-5 bg-[#282924] border border-[#43453e] rounded-lg space-y-2">
              <span className="text-[10px] font-black text-[#c8ff36] uppercase tracking-wider">Layer 1</span>
              <h3 className="text-[15px] font-black">Deterministic Gate (Cannot Be Argued With)</h3>
              <ul className="text-[12px] text-[#b8b9b0] space-y-1.5 list-disc pl-4">
                <li>Code build must compile with zero errors.</li>
                <li>Preview rescan runs on the staged branch.</li>
                <li>Lighthouse performance scores must not degrade.</li>
                <li>Schema JSON-LD validates against Schema.org specification.</li>
                <li>Zero broken internal links or accidental <code className="text-[#c8ff36]">noindex</code> directives.</li>
                <li><strong>If the overall score does not improve, the proposal is auto-rejected.</strong></li>
              </ul>
            </div>

            <div className="p-5 bg-[#282924] border border-[#43453e] rounded-lg space-y-2">
              <span className="text-[10px] font-black text-[#a98aff] uppercase tracking-wider">Layer 2</span>
              <h3 className="text-[15px] font-black">LLM Rubric Review (Search Guidelines)</h3>
              <ul className="text-[12px] text-[#b8b9b0] space-y-1.5 list-disc pl-4">
                <li>Search intent alignment and editorial tone check.</li>
                <li>Keyword stuffing and thin content screening.</li>
                <li>Detection of hallucinated or unsupported factual claims.</li>
                <li>Adherence to current Google Helpful Content guidelines.</li>
                <li>Maximum 5 iterative rounds to cap computational cost.</li>
                <li><strong>Human editorial approval is always the final step.</strong></li>
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <div className="text-center pt-8 border-t border-[#deddd5] space-y-4">
          <h2 className="text-[24px] font-black">Ready to test your site against these standards?</h2>
          <div>
            <Link
              href="/sign-up"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#171816] text-[#c8ff36] rounded font-black text-[13px] hover:bg-[#34352f] transition-all"
            >
              Start Free Live Audit <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </main>

      <footer className="max-w-[1280px] w-full mx-auto py-8 px-6 sm:px-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#deddd5] text-[11px] text-[#818279]">
        <div>© 2026 Rank Riot · Public Scoring & Audit Methodology</div>
        <div className="flex gap-4">
          <Link href="/pricing" className="hover:text-[#171816]">Pricing</Link>
          <Link href="/security" className="hover:text-[#171816]">Security</Link>
          <Link href="/tools/meta-checker" className="hover:text-[#171816]">Free Tools</Link>
          <Link href="/privacy" className="hover:text-[#171816]">Privacy</Link>
          <Link href="/terms" className="hover:text-[#171816]">Terms</Link>
        </div>
      </footer>
    </div>
  )
}
