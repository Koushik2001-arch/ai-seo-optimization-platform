'use client'

import { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Camera, ChevronRight, CirclePlay, Compass, Globe2, LockKeyhole, LogOut, Menu, MoveUpRight, Play, Search, ShieldCheck, Sparkles, Target } from 'lucide-react'
import { Hero3DScene } from '@/components/hero-3d-scene'
import { authClient } from '@/lib/auth-client'

const features = [
  { icon: Search, title: 'SEO & Site Audit Toolkit', text: 'Run live site audits, track 500–5,000 daily keywords, monitor positions, and spot cannibalization or competitor gaps.' },
  { icon: Sparkles, title: 'AI Visibility & Growth Crew', text: 'Track 50–200 daily prompts across Google AI, ChatGPT, Perplexity, and Gemini — plus AI-ready audits and GitHub PR fixes.' },
  { icon: Target, title: 'Content, Local & Paid Ads', text: 'Optimize pages, monitor multi-location rankings, and launch Instagram & YouTube ad creatives from one workspace.' },
]

export function MarketingSite() {
  const { data: session } = authClient.useSession()
  const [url, setUrl] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cardTilt, setCardTilt] = useState({ x: 0, y: 0 })

  function handleHeroMouseMove(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width - 0.5
    const y = (e.clientY - rect.top) / rect.height - 0.5
    setCardTilt({ x: -(y * 14), y: x * 14 })
  }

  function handleHeroMouseLeave() {
    setCardTilt({ x: 0, y: 0 })
  }

  function beginLiveScan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (url.trim()) window.location.assign(`/sign-up?url=${encodeURIComponent(url.trim())}`)
  }

  return (
    <main className="site-shell">
      <div className="announcement"><span className="announce-dot" /> YOUR NEXT GROWTH SPURT STARTS HERE <span className="announce-sep">✳</span> SEO + GEO + PAID SOCIAL, ALL IN ONE PLACE <ArrowUpRight size={13} /></div>
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="RANK RIOT home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
        <button className="mobile-menu" aria-label="Toggle navigation" onClick={() => setMobileOpen(!mobileOpen)}><Menu size={20}/></button>
        <nav className={mobileOpen ? 'nav-links nav-open' : 'nav-links'} aria-label="Main navigation">
          <a href="#what" onClick={() => setMobileOpen(false)}>What we do</a>
          <a href="/pricing" onClick={() => setMobileOpen(false)}>Pricing</a>
          <a href="/tools/meta-checker" onClick={() => setMobileOpen(false)}>Free Tools</a>
          <a href="/methodology" onClick={() => setMobileOpen(false)}>Methodology</a>
          <a href="/security" onClick={() => setMobileOpen(false)}>Security</a>
          <a href="/admin" onClick={() => setMobileOpen(false)}>Agency workspace <ArrowUpRight size={13}/></a>

          {/* Dedicated mobile navigation session options */}
          <div className="pt-3 border-t border-[#deddd5] flex flex-col gap-2 md:hidden">
            {session?.user ? (
              <>
                <a
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2 bg-[#f4fae6] border border-[#d8ebaa] text-[#425816] rounded font-bold text-[12px] flex items-center justify-between"
                >
                  <span>Go to Workspace ({session.user.name || session.user.email})</span>
                  <ArrowRight size={14} />
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    await authClient.signOut()
                    window.location.reload()
                  }}
                  className="px-3 py-2 text-left font-bold text-[#991b1b] bg-transparent border-0 text-[12px] flex items-center gap-2 cursor-pointer"
                >
                  <LogOut size={14} /> Sign out
                </button>
              </>
            ) : (
              <>
                <a
                  href="/sign-in"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2 text-[12px] font-bold text-[#171816]"
                >
                  Log in to your workspace
                </a>
                <a
                  href="/sign-up"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2 bg-[#171816] text-[#c8ff36] rounded font-bold text-[12px] flex items-center justify-between"
                >
                  <span>Create account</span>
                  <ArrowRight size={14} />
                </a>
              </>
            )}
          </div>
        </nav>
        <div className="nav-actions">
          {session?.user ? (
            <>
              <a className="button button-lime nav-cta" href="/dashboard">
                <Sparkles size={14} /> Workspace
              </a>
              <button
                type="button"
                className="login-link flex items-center gap-1.5 cursor-pointer bg-transparent border-0 font-bold"
                onClick={async () => {
                  await authClient.signOut()
                  window.location.reload()
                }}
              >
                <LogOut size={13} /> Sign out
              </button>
            </>
          ) : (
            <>
              <a className="login-link" href="/sign-in">Log in</a>
              <a className="button button-dark nav-cta" href="/sign-up">Create account <ArrowRight size={15}/></a>
            </>
          )}
        </div>
      </header>

      <section className="hero" id="home" onMouseMove={handleHeroMouseMove} onMouseLeave={handleHeroMouseLeave}>
        <Hero3DScene />
        <div className="hero-noise" />
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-icon"><Compass size={14}/></span> THE GROWTH CREW FOR THE INTERNET</div>
          <h1>Get seen.<br/>Get <span className="outlined-word">chosen.</span><br/><span className="lime-word">Get growing.</span></h1>
          <p className="hero-sub">Your site has the goods. We make sure the whole internet knows it — from Google search to AI answers to your next viral ad.</p>
          <div className="hero-actions"><a href="#audit" className="button button-lime">Start a live site scan <ArrowUpRight size={17}/></a><a className="play-link" href="#how"><span className="play-circle"><CirclePlay size={17}/></span> See how it works</a></div>
          <div className="hero-proof"><div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>+</span></div><div><strong>Good growth, no guesswork.</strong><small>Built for brands ready to be found.</small></div></div>
        </div>
        <div className="hero-art" aria-label="Illustrated SEO and growth dashboard preview">
          <div className="art-stamp" style={{ transform: `translate3d(${cardTilt.y * 0.8}px, ${cardTilt.x * 0.8}px, 0) rotate(11deg)`, transition: 'transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)' }}>MADE<br/>TO<br/><span>RANK</span></div>
          <div className="art-scribble">more<br/>eyeballs <ArrowDown size={20}/></div>
          <div className="dashboard-card float-card" style={{ transform: `perspective(1000px) rotateX(${cardTilt.x}deg) rotateY(${cardTilt.y}deg) rotate(-2deg)`, transition: 'transform 0.15s cubic-bezier(0.25, 1, 0.5, 1)' }}>
            <div className="card-topline"><span className="live-dot"/> WHAT A LIVE CRAWL CHECKS <span className="more-dots">···</span></div>
            <div className="score-row"><div className="score-number">Your site<span> · real pages</span></div><span className="score-change">LIVE SCAN</span></div>
            <div className="chart-area live-crawl-list"><div><i/>Public page response <b>CHECK</b></div><div><i/>Search metadata <b>CHECK</b></div><div><i/>Headings, links, images <b>CHECK</b></div></div>
            <div className="chart-labels"><span>FETCH</span><span>REVIEW</span><span>SAVE REPORT</span></div>
            <div className="mini-metrics"><div><span>Page crawl limit</span><b>Up to 6 <em>per scan</em></b></div><div><span>Report history</span><b>Private <em>to your account</em></b></div></div>
          </div>
          <div className="sticker sticker-star" style={{ transform: `translate3d(${cardTilt.y * 1.5}px, ${cardTilt.x * 1.5}px, 0) rotate(15deg)`, transition: 'transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)' }}>✳</div><div className="sticker sticker-caption" style={{ transform: `translate3d(${-cardTilt.y * 1.2}px, ${-cardTilt.x * 1.2}px, 0) rotate(7deg)`, transition: 'transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)' }}>THE ALGORITHM<br/>ISN&apos;T READY<br/>FOR YOU.</div>
          <div className="channel-card" style={{ transform: `translate3d(${-cardTilt.y * 1.8}px, ${-cardTilt.x * 1.8}px, 0) rotate(3deg)`, transition: 'transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)' }}><span className="channel-icon insta"><Camera size={17}/></span><div><b>Social is moving</b><small>Camera · video ad</small></div><span className="channel-arrow">↗</span></div>
          <div className="hero-spark">✳</div>
        </div>
        <div className="hero-bottom"><span>LESS GUESSING. MORE GROWING.</span><span>SCROLL TO EXPLORE <ArrowDown size={14}/></span></div>
      </section>

      <section className="ticker" aria-label="Services"><div className="ticker-track"><span>SEO THAT GETS YOU SEEN</span><b>✳</b><span>GEO THAT GETS YOU CITED</span><b>✳</b><span>ADS THAT GET YOU CLICKED</span><b>✳</b><span>SEO THAT GETS YOU SEEN</span><b>✳</b><span>GEO THAT GETS YOU CITED</span><b>✳</b><span>ADS THAT GET YOU CLICKED</span><b>✳</b></div></section>

      <section className="audit-section section-pad" id="audit">
        <div className="section-intro"><div className="eyebrow"><span className="eyebrow-icon"><Search size={13}/></span> FIRST THINGS FIRST</div><h2>Let&apos;s see what<br/>the internet <span className="lime-underline">sees.</span></h2><p>Drop your URL. Get a quick look at the signals that help (or hurt) your visibility in search and AI answers.</p><div className="privacy-note"><ShieldCheck size={15}/> Private by default. No access to your code or accounts.</div></div>
        <div className="audit-panel">
          <div className="audit-panel-head"><div><span className="panel-kicker">START WITH YOUR OWN SITE</span><h3>Get a real report</h3></div><span className="sample-chip">ACCOUNT REQUIRED</span></div>
          <form className="audit-form" onSubmit={beginLiveScan}><label className="sr-only" htmlFor="site-url">Website URL</label><Globe2 size={17}/><input id="site-url" type="url" inputMode="url" autoComplete="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://yourwebsite.com" required maxLength={2048}/><button type="submit" aria-label="Create account and scan website"><ArrowRight size={18}/></button></form>
          <p className="demo-disclaimer">Sign up to fetch public pages and save the results to your private workspace.</p>
          <div className="audit-results">
            <div className="audit-score"><div className="score-ring"><span>LIVE</span></div><div><span className="panel-kicker">REAL PAGE CHECKS</span><b>Current site HTML</b><small>Up to 6 public pages per scan</small></div></div>
            <div className="issues-head"><span>WHAT THE CRAWL CHECKS</span><span>LIVE</span></div>
            <div className="issue-row"><span className="issue-dot good"/><span>Titles, headings & metadata</span><b>PAGE</b></div>
            <div className="issue-row"><span className="issue-dot good"/><span>Indexability, links & images</span><b>PAGE</b></div>
            <div className="issue-row"><span className="issue-dot good"/><span>Response speed & HTTPS</span><b>PAGE</b></div>
            <div className="pt-3 flex flex-wrap gap-2 text-[10px] font-bold text-[#66685e]">
              <span>FREE UTILITIES:</span>
              <a href="/tools/free-audit" className="text-[#607e19] hover:underline">Free Site Audit</a> ·
              <a href="/tools/meta-checker" className="text-[#607e19] hover:underline">Meta Checker</a> ·
              <a href="/tools/robots-tester" className="text-[#607e19] hover:underline">Robots.txt</a> ·
              <a href="/tools/schema-generator" className="text-[#607e19] hover:underline">Schema Generator</a> ·
              <a href="/tools/ai-crawler-checker" className="text-[#607e19] hover:underline">AI Crawler Checker</a> ·
              <a href="/pricing" className="text-[#607e19] hover:underline">Compare Plans</a>
            </div>
            <a className="text-link" href="/sign-up">Create your private workspace <ArrowRight size={15}/></a>
          </div>
        </div>
      </section>

      <section className="what-section section-pad" id="what"><div className="section-topline"><div className="eyebrow"><span className="eyebrow-icon"><Sparkles size={13}/></span> A LITTLE BIT OF EVERYTHING YOU NEED</div><span className="hand-note">All gas, no jargon ↘</span></div><h2>Big visibility.<br/><span className="stroke-word">Less busywork.</span></h2><div className="feature-grid">{features.map(({icon: Icon, title, text}, i) => <article className="feature-card" key={title}><div className="feature-number">0{i + 1}</div><div className="feature-icon"><Icon size={21}/></div><h3>{title}</h3><p>{text}</p><a href="#how" aria-label={`Learn more: ${title}`}><ArrowUpRight size={16}/></a></article>)}</div></section>

      <section className="agents-section section-pad" id="how"><div className="agents-copy"><div className="eyebrow"><span className="eyebrow-icon"><Sparkles size={13}/></span> FOUR BRAINS. ONE BETTER WEBSITE.</div><h2>Meet your<br/><span className="lime-word">growth crew.</span></h2><p>Thoughtful AI-assisted recommendations meet human approval. Nothing gets merged into your code without your say-so.</p><a className="button button-lime" href="#audit">Find your opportunities <ArrowRight size={16}/></a></div><div className="agent-flow"><div className="agent-card"><span className="agent-index">01</span><div className="agent-avatar agent-green">01</div><div><b>The Optimizer</b><small>Finds the quick wins</small></div><span className="agent-status">IDEAS</span></div><div className="flow-line"/><div className="agent-card"><span className="agent-index">02</span><div className="agent-avatar agent-violet">02</div><div><b>The Strategist</b><small>Thinks like a senior SEO</small></div><span className="agent-status">REVIEW</span></div><div className="flow-line"/><div className="agent-card agent-judge"><span className="agent-index">03</span><div className="agent-avatar agent-orange">03</div><div><b>The Challenger</b><small>Checks the work. Pushes back.</small></div><span className="agent-status">JUDGE</span></div><div className="flow-line"/><div className="agent-card"><span className="agent-index">04</span><div className="agent-avatar agent-blue">04</div><div><b>The Final Check</b><small>Packages a review-ready PR</small></div><span className="agent-status">HUMAN OK</span></div><div className="loop-note"><ArrowDown size={14}/> Not ready? Back to the drawing board.</div></div></section>

      <section className="ads-section section-pad" id="campaigns"><div className="ads-top"><div><div className="eyebrow"><span className="eyebrow-icon"><Target size={13}/></span> MAKE SOME NOISE</div><h2>Great content.<br/><span className="lime-underline">Right people.</span></h2></div><p>When you&apos;re ready to grow beyond organic, make creative that fits the feed — not another ad that feels like an ad.</p></div><div className="campaign-grid"><article className="campaign-card campaign-instagram"><div className="campaign-label"><Camera size={14}/> INSTAGRAM</div><div className="campaign-art"><span className="poster-kicker">YOUR NEXT</span><span className="poster-title">BIG<br/>THING.</span><span className="poster-star">✳</span><span className="poster-foot">A CAMPAIGN THAT CLICKS ↗</span></div><div className="campaign-bottom"><div><b>Scroll-stopping creative</b><small>Poster or video — made for the feed.</small></div><ArrowUpRight size={18}/></div></article><article className="campaign-card campaign-youtube"><div className="campaign-label"><Play size={15}/> YOUTUBE</div><div className="video-art"><div className="video-screen"><div className="video-sun"/><span>YOUR BRAND<br/>IN THE <i>SPOTLIGHT</i></span><div className="video-play"><CirclePlay size={37}/></div><span className="video-duration">0:15</span></div><span className="video-caption">MAKE EVERY SECOND COUNT ↗</span></div><div className="campaign-bottom"><div><b>Stories worth stopping for</b><small>Video or poster — your call.</small></div><ArrowUpRight size={18}/></div></article></div><div className="ads-note"><LockKeyhole size={14}/> These are creative concepts, not campaign results. Live spend and conversions require an approved connection to your ad account.</div></section>

      <section className="trust-band"><div className="trust-icon"><ShieldCheck size={24}/></div><div><span className="panel-kicker">YOUR CODE. YOUR CALL.</span><h3>Nothing ships without your approval.</h3><p>Repository access is not connected yet. When you connect a repo, proposed changes can be reviewed before a pull request is opened. No code is merged automatically.</p></div><span className="trust-badge"><LockKeyhole size={14}/> PRIVACY-FIRST BY DESIGN</span></section>

      <section className="final-cta"><div className="cta-spark">✳</div><div className="eyebrow">READY TO GET OUT THERE?</div><h2>Your next chapter<br/>looks <span>searchable.</span></h2><a href="#audit" className="button button-dark">Start with a free audit <MoveUpRight size={17}/></a><small>No pressure. No jargon. Just a better starting point.</small></section>

      <footer className="site-footer">
        <a className="wordmark" href="#home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
        <span>GET SEEN. GET CHOSEN. GET GROWING.</span>
        <div style={{ flexWrap: 'wrap', gap: '14px' }}>
          <a href="/pricing">Pricing</a>
          <a href="/tools/meta-checker">Free Tools</a>
          <a href="/methodology">Methodology</a>
          <a href="/security">Security</a>
          <a href="/admin">Agency workspace</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="mailto:hello@rankriot.example">Say hello</a>
        </div>
        <small>© 2026 RANK RIOT · LIVE WORKSPACE</small>
      </footer>
    </main>
  )
}
