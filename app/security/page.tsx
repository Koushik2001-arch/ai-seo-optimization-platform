import Link from 'next/link'
import { AlertTriangle, ArrowRight, CheckCircle2, Database, KeyRound, Lock, ShieldCheck, Terminal, Trash2 } from 'lucide-react'

export default function SecurityPage() {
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
          <Link href="/methodology" className="hover:text-[#66831b]">Methodology</Link>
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
            Trust & Compliance · Section 9
          </div>
          <h1 className="text-[38px] sm:text-[52px] font-black tracking-tight leading-none">
            Security, Privacy & Data Governance
          </h1>
          <p className="text-[15px] text-[#55574f] leading-relaxed max-w-[760px]">
            How we protect your source code, encrypt tokens, isolate agent executions in ephemeral sandboxes, and guarantee that no changes are ever published without human approval.
          </p>
        </div>

        {/* Honest Wording Callout (From PDF Section 9) */}
        <section className="p-6 rounded-lg bg-[#fff8e8] border border-[#ead39b] border-l-4 border-l-[#c18b16] space-y-2">
          <div className="flex items-center gap-2 text-[12px] font-black uppercase tracking-wider text-[#7e5509]">
            <AlertTriangle size={16} /> Section 9: Honest Security Commitments
          </div>
          <h3 className="text-[16px] font-black text-[#543d13]">
            Encrypted in transit and at rest. Code deleted after processing.
          </h3>
          <p className="text-[13px] text-[#543d13] leading-relaxed">
            We intentionally <strong>do not claim &ldquo;end-to-end encrypted&rdquo;</strong> because AI models must read code in memory to analyze and generate pull requests. Making an inaccurate E2E claim is a legal and technical risk. Instead, we guarantee strict ephemeral execution, zero permanent code storage, and automated sandbox destruction.
          </p>
        </section>

        {/* Core Security Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Pillar 1 */}
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound size={18} className="text-[#83ab21]" />
              <h3 className="text-[16px] font-black">Least-Privilege Repository Access</h3>
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              When you connect GitHub or Bitbucket, our GitHub App requests read/write access <strong>only on explicitly selected repositories</strong>. We never request account-wide or organizational access. OAuth tokens and secrets are encrypted with KMS and revocable with one click.
            </p>
          </div>

          {/* Pillar 2 */}
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Terminal size={18} className="text-[#83ab21]" />
              <h3 className="text-[16px] font-black">Ephemeral Isolated Sandboxes</h3>
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              Fixer and Strategist agents run inside temporary Docker/Firecracker micro-VMs. Workspace files exist only in memory or ephemeral scratch storage for the duration of the patch generation and are wiped immediately upon job completion.
            </p>
          </div>

          {/* Pillar 3 */}
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#83ab21]" />
              <h3 className="text-[16px] font-black">Secrets & .env Sanitization</h3>
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              Our code ingestion filters automatically exclude <code className="bg-[#f4f2ec] px-1 py-0.5 rounded text-[11px]">.env</code> files, API keys, certificates, database connection strings, and payment credentials. Sensitive secrets are never sent to external LLMs or stored in audit logs.
            </p>
          </div>

          {/* Pillar 4 */}
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Lock size={18} className="text-[#83ab21]" />
              <h3 className="text-[16px] font-black">Change Safety & One-Click Rollback</h3>
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              <strong>We never auto-merge.</strong> Every proposed change arrives as a reviewed Pull Request or an advisory fix pack. Every deployed change is tagged with before/after score tracking and a recorded rollback reference if regressions occur.
            </p>
          </div>
        </div>

        {/* Abuse Prevention & Compliance */}
        <section className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-8 shadow-sm space-y-6">
          <h2 className="text-[20px] font-black tracking-tight">SSRF & Abuse Prevention Architecture</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[12px] text-[#55574f]">
            <div className="space-y-2">
              <h4 className="font-bold text-[#171816]">Server-Side Request Forgery (SSRF) Defense</h4>
              <p className="leading-relaxed">
                Before crawling or inspecting any URL, our resolver strictly verifies that DNS records point exclusively to public routable IP addresses. RFC1918 private subnets, loopbacks (127.0.0.1, ::1), carrier-grade NATs, link-local addresses, and AWS/GCP metadata endpoints (169.254.169.254) are rejected immediately at the socket level.
              </p>
            </div>
            <div className="space-y-2">
              <h4 className="font-bold text-[#171816]">Robots.txt & Rate Limiting</h4>
              <p className="leading-relaxed">
                Our crawler respects crawl-delay and disallow directives in target <code className="bg-[#f4f2ec] px-1 py-0.5 rounded text-[11px]">robots.txt</code> files. Concurrency is throttled per domain to prevent denial-of-service pressure, and public scan endpoints are guarded by token-bucket rate limiters.
              </p>
            </div>
          </div>
        </section>

        {/* GDPR & Data Deletion */}
        <section className="p-6 rounded-lg bg-[#f8f7f1] border border-[#deddd5] flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[14px] font-black text-[#171816]">
              <Trash2 size={16} className="text-[#991b1b]" />
              Complete GDPR Data Erasure Guarantee
            </div>
            <p className="text-[12px] text-[#55574f] max-w-[600px] leading-relaxed">
              You own your data. Our verified account settings include a one-click deletion routine that wipes all private creative assets from cloud blob storage, purges database records, and terminates active session tokens.
            </p>
          </div>
          <Link
            href="/privacy"
            className="px-4 py-2 bg-white border border-[#deddd5] rounded text-[11px] font-bold hover:bg-[#deddd5] transition-all whitespace-nowrap"
          >
            Review Privacy Policy
          </Link>
        </section>
      </main>

      <footer className="max-w-[1280px] w-full mx-auto py-8 px-6 sm:px-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#deddd5] text-[11px] text-[#818279]">
        <div>© 2026 Rank Riot · Security & Trust Framework</div>
        <div className="flex gap-4">
          <Link href="/pricing" className="hover:text-[#171816]">Pricing</Link>
          <Link href="/methodology" className="hover:text-[#171816]">Methodology</Link>
          <Link href="/tools/meta-checker" className="hover:text-[#171816]">Free Tools</Link>
          <Link href="/privacy" className="hover:text-[#171816]">Privacy</Link>
          <Link href="/terms" className="hover:text-[#171816]">Terms</Link>
        </div>
      </footer>
    </div>
  )
}
