'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Bot, Code2, Compass, FileCode2, Globe2, Sparkles } from 'lucide-react'

const tools = [
  { href: '/tools/meta-checker', label: 'Meta Tag Checker', icon: FileCode2, desc: 'Preview Google & social cards' },
  { href: '/tools/robots-tester', label: 'Robots.txt Tester', icon: Globe2, desc: 'Validate crawler access & sitemaps' },
  { href: '/tools/schema-generator', label: 'Schema Generator', icon: Code2, desc: 'Generate JSON-LD structured data' },
  { href: '/tools/ai-crawler-checker', label: 'AI Crawler & GEO', icon: Bot, desc: 'Test GPTBot, ClaudeBot & llms.txt' },
]

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen bg-[#f4f2ec] text-[#171816] flex flex-col font-sans">
      <header className="max-w-[1280px] w-full mx-auto h-[78px] px-6 sm:px-10 flex items-center justify-between border-b border-[#deddd5]">
        <Link href="/" className="inline-flex items-center text-[20px] font-black tracking-[-1.1px]">
          <span className="w-[25px] h-[25px] mr-2 bg-[#c8ff36] rounded-full inline-grid place-items-center text-[15px] font-black -rotate-[9deg]">
            R
          </span>
          RANK<span className="font-normal">RIOT</span><span className="text-[#83ab21]">.</span>
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-[12px] font-bold text-[#51534c]">
          <Link href="/#what" className="hover:text-[#66831b]">What we do</Link>
          <Link href="/pricing" className="hover:text-[#66831b]">Pricing</Link>
          <Link href="/methodology" className="hover:text-[#66831b]">Methodology</Link>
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

      {/* Subnav for Free Tools */}
      <div className="border-b border-[#deddd5] bg-[#fffefa]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[11px] font-extrabold text-[#76786f] uppercase tracking-wider">
            <Sparkles size={14} className="text-[#83ab21]" /> Free SEO & GEO Toolkit
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {tools.map((tool) => {
              const active = pathname === tool.href
              const Icon = tool.icon
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-bold transition-all ${
                    active
                      ? 'bg-[#171816] text-[#c8ff36]'
                      : 'bg-[#f4f2ec] text-[#55574f] hover:bg-[#e8e6dc]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tool.label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-[1100px] w-full mx-auto px-6 sm:px-10 py-10">
        {children}
      </main>

      {/* Conversion Banner: feeds the full scanner */}
      <aside className="border-t border-[#deddd5] bg-[#171816] text-white py-12 px-6">
        <div className="max-w-[1100px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-[#c8ff36] uppercase mb-2">
              <Compass size={14} /> Full 50-Page Crawl & Scoring Engine
            </div>
            <h2 className="text-[24px] sm:text-[30px] font-black tracking-tight leading-tight">
              Single-page checks are good. <br className="hidden sm:inline" />
              Full-site audits with AI fixes are game-changing.
            </h2>
            <p className="text-[13px] text-[#a4a69b] mt-2 max-w-[550px]">
              Scan technical SEO, Core Web Vitals, JSON-LD schema, and AI citations (ChatGPT, Perplexity, Gemini). Get reviewed, reversible pull requests.
            </p>
          </div>
          <Link
            href="/sign-up"
            className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#c8ff36] text-[#171816] rounded text-[13px] font-black hover:bg-[#d4ff69] transition-all whitespace-nowrap"
          >
            Run Full 50-Page Audit <ArrowRight size={16} />
          </Link>
        </div>
      </aside>

      <footer className="max-w-[1280px] w-full mx-auto py-8 px-6 sm:px-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#deddd5] text-[11px] text-[#818279]">
        <div>© 2026 Rank Riot · Professional SEO & GEO Intelligence Platform</div>
        <div className="flex gap-4">
          <Link href="/methodology" className="hover:text-[#171816]">Methodology</Link>
          <Link href="/security" className="hover:text-[#171816]">Security</Link>
          <Link href="/pricing" className="hover:text-[#171816]">Pricing</Link>
          <Link href="/privacy" className="hover:text-[#171816]">Privacy</Link>
          <Link href="/terms" className="hover:text-[#171816]">Terms</Link>
        </div>
      </footer>
    </div>
  )
}
