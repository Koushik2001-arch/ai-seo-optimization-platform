'use client'

import { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Camera, ChevronRight, CirclePlay, Compass, Globe2, LockKeyhole, Menu, MoveUpRight, Play, Search, ShieldCheck, Sparkles, Target } from 'lucide-react'

const features = [
  { icon: Search, title: 'Get found, everywhere.', text: 'Technical SEO and GEO insights that help search engines — and answer engines — understand your site.' },
  { icon: Sparkles, title: 'Fix it with a team of AI.', text: 'A collaborative four-stage review catches gaps, proposes code changes, and checks the work before a human approves.' },
  { icon: Target, title: 'Turn attention into traffic.', text: 'Plan Camera and YouTube campaigns as posters or video, then track how every dollar performs.' },
]

const issues = [
  { label: 'Missing meta description', severity: 'HIGH', color: 'hot' },
  { label: 'No structured data found', severity: 'HIGH', color: 'hot' },
  { label: 'Images missing alt text', severity: 'MED', color: 'amber' },
]

export function MarketingSite() {
  const [url, setUrl] = useState('')
  const [audited, setAudited] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  function runDemoAudit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (url.trim()) setAudited(true)
  }

  return (
    <main className="site-shell">
      <div className="announcement"><span className="announce-dot" /> YOUR NEXT GROWTH SPURT STARTS HERE <span className="announce-sep">✳</span> SEO + GEO + PAID SOCIAL, ALL IN ONE PLACE <ArrowUpRight size={13} /></div>
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="RANK RIOT home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
        <button className="mobile-menu" aria-label="Toggle navigation" onClick={() => setMobileOpen(!mobileOpen)}><Menu size={20}/></button>
        <nav className={mobileOpen ? 'nav-links nav-open' : 'nav-links'} aria-label="Main navigation"><a href="#what">What we do</a><a href="#how">How it works</a><a href="#campaigns">Campaigns</a><a href="/admin">Admin demo <ArrowUpRight size={13}/></a></nav>
        <div className="nav-actions"><a className="login-link" href="#audit">Log in</a><a className="button button-dark nav-cta" href="#audit">Get your free audit <ArrowRight size={15}/></a></div>
      </header>

      <section className="hero" id="home">
        <div className="hero-noise" />
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-icon"><Compass size={14}/></span> THE GROWTH CREW FOR THE INTERNET</div>
          <h1>Get seen.<br/>Get <span className="outlined-word">chosen.</span><br/><span className="lime-word">Get growing.</span></h1>
          <p className="hero-sub">Your site has the goods. We make sure the whole internet knows it — from Google search to AI answers to your next viral ad.</p>
          <div className="hero-actions"><a href="#audit" className="button button-lime">Run your free site check <ArrowUpRight size={17}/></a><a className="play-link" href="#how"><span className="play-circle"><CirclePlay size={17}/></span> See how it works</a></div>
          <div className="hero-proof"><div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>+</span></div><div><strong>Good growth, no guesswork.</strong><small>Built for brands ready to be found.</small></div></div>
        </div>
        <div className="hero-art" aria-label="Illustrated SEO and growth dashboard preview">
          <div className="art-stamp">MADE<br/>TO<br/><span>RANK</span></div>
          <div className="art-scribble">more<br/>eyeballs <ArrowDown size={20}/></div>
          <div className="dashboard-card float-card">
            <div className="card-topline"><span className="live-dot"/> YOUR VISIBILITY SCORE <span className="more-dots">···</span></div>
            <div className="score-row"><div className="score-number">72<span>/100</span></div><span className="score-change">↗ 18.6%</span></div>
            <div className="chart-area"><div className="chart-grid"><i/><i/><i/></div><svg viewBox="0 0 440 140" preserveAspectRatio="none" aria-label="Illustrative upward visibility trend"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c8ff36" stopOpacity=".24"/><stop offset="1" stopColor="#c8ff36" stopOpacity="0"/></linearGradient></defs><path d="M0 111 C35 104 41 76 78 85 S115 100 148 68 S195 77 222 51 S271 80 303 43 S359 51 385 24 S419 31 440 9 V140 H0Z" fill="url(#fill)"/><path d="M0 111 C35 104 41 76 78 85 S115 100 148 68 S195 77 222 51 S271 80 303 43 S359 51 385 24 S419 31 440 9" fill="none" stroke="#c8ff36" strokeWidth="3" strokeLinecap="round"/></svg></div>
            <div className="chart-labels"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
            <div className="mini-metrics"><div><span>Organic clicks</span><b>2,841 <em>+12%</em></b></div><div><span>AI mentions</span><b>148 <em>+28%</em></b></div></div>
          </div>
          <div className="sticker sticker-star">✳</div><div className="sticker sticker-caption">THE ALGORITHM<br/>ISN&apos;T READY<br/>FOR YOU.</div>
          <div className="channel-card"><span className="channel-icon insta"><Camera size={17}/></span><div><b>Social is moving</b><small>Camera · video ad</small></div><span className="channel-arrow">↗</span></div>
          <div className="hero-spark">✳</div>
        </div>
        <div className="hero-bottom"><span>LESS GUESSING. MORE GROWING.</span><span>SCROLL TO EXPLORE <ArrowDown size={14}/></span></div>
      </section>

      <section className="ticker" aria-label="Services"><div className="ticker-track"><span>SEO THAT GETS YOU SEEN</span><b>✳</b><span>GEO THAT GETS YOU CITED</span><b>✳</b><span>ADS THAT GET YOU CLICKED</span><b>✳</b><span>SEO THAT GETS YOU SEEN</span><b>✳</b><span>GEO THAT GETS YOU CITED</span><b>✳</b><span>ADS THAT GET YOU CLICKED</span><b>✳</b></div></section>

      <section className="audit-section section-pad" id="audit">
        <div className="section-intro"><div className="eyebrow"><span className="eyebrow-icon"><Search size={13}/></span> FIRST THINGS FIRST</div><h2>Let&apos;s see what<br/>the internet <span className="lime-underline">sees.</span></h2><p>Drop your URL. Get a quick look at the signals that help (or hurt) your visibility in search and AI answers.</p><div className="privacy-note"><ShieldCheck size={15}/> Private by default. No access to your code or accounts.</div></div>
        <div className="audit-panel">
          <div className="audit-panel-head"><div><span className="panel-kicker">THE QUICK LOOK</span><h3>Your visibility check</h3></div><span className="sample-chip">DEMO PREVIEW</span></div>
          <form className="audit-form" onSubmit={runDemoAudit}><label className="sr-only" htmlFor="site-url">Website URL</label><Globe2 size={17}/><input id="site-url" type="url" value={url} onChange={(e) => { setUrl(e.target.value); setAudited(false) }} placeholder="https://yourwebsite.com" required/><button type="submit" aria-label="Run demo website check"><ArrowRight size={18}/></button></form>
          <p className="demo-disclaimer">Interactive concept preview — findings below are illustrative, not a live crawl.</p>
          <div className="audit-results">
            <div className="audit-score"><div className="score-ring"><span>{audited ? '64' : '72'}</span></div><div><span className="panel-kicker">{audited ? 'SAMPLE SCORE' : 'EXAMPLE SCORE'}</span><b>{audited ? 'Needs a little love' : 'Room to grow'}</b><small>{audited ? 'Illustrative only · no live scan' : 'SEO + GEO opportunity'}</small></div></div>
            <div className="issues-head"><span>TOP OPPORTUNITIES</span><span>03</span></div>
            {issues.map((issue) => <div className="issue-row" key={issue.label}><span className={`issue-dot ${issue.color}`}/><span>{issue.label}</span><b>{issue.severity}</b></div>)}
            <a className="text-link" href="#how">See how Rank Riot can help <ChevronRight size={15}/></a>
          </div>
        </div>
      </section>

      <section className="what-section section-pad" id="what"><div className="section-topline"><div className="eyebrow"><span className="eyebrow-icon"><Sparkles size={13}/></span> A LITTLE BIT OF EVERYTHING YOU NEED</div><span className="hand-note">All gas, no jargon ↘</span></div><h2>Big visibility.<br/><span className="stroke-word">Less busywork.</span></h2><div className="feature-grid">{features.map(({icon: Icon, title, text}, i) => <article className="feature-card" key={title}><div className="feature-number">0{i + 1}</div><div className="feature-icon"><Icon size={21}/></div><h3>{title}</h3><p>{text}</p><a href="#how" aria-label={`Learn more: ${title}`}><ArrowUpRight size={16}/></a></article>)}</div></section>

      <section className="agents-section section-pad" id="how"><div className="agents-copy"><div className="eyebrow"><span className="eyebrow-icon"><Sparkles size={13}/></span> FOUR BRAINS. ONE BETTER WEBSITE.</div><h2>Meet your<br/><span className="lime-word">growth crew.</span></h2><p>Thoughtful AI-assisted recommendations meet human approval. Nothing gets merged into your code without your say-so.</p><a className="button button-lime" href="#audit">Find your opportunities <ArrowRight size={16}/></a></div><div className="agent-flow"><div className="agent-card"><span className="agent-index">01</span><div className="agent-avatar agent-green">01</div><div><b>The Optimizer</b><small>Finds the quick wins</small></div><span className="agent-status">IDEAS</span></div><div className="flow-line"/><div className="agent-card"><span className="agent-index">02</span><div className="agent-avatar agent-violet">02</div><div><b>The Strategist</b><small>Thinks like a senior SEO</small></div><span className="agent-status">REVIEW</span></div><div className="flow-line"/><div className="agent-card agent-judge"><span className="agent-index">03</span><div className="agent-avatar agent-orange">03</div><div><b>The Challenger</b><small>Checks the work. Pushes back.</small></div><span className="agent-status">JUDGE</span></div><div className="flow-line"/><div className="agent-card"><span className="agent-index">04</span><div className="agent-avatar agent-blue">04</div><div><b>The Final Check</b><small>Packages a review-ready PR</small></div><span className="agent-status">HUMAN OK</span></div><div className="loop-note"><ArrowDown size={14}/> Not ready? Back to the drawing board.</div></div></section>

      <section className="ads-section section-pad" id="campaigns"><div className="ads-top"><div><div className="eyebrow"><span className="eyebrow-icon"><Target size={13}/></span> MAKE SOME NOISE</div><h2>Great content.<br/><span className="lime-underline">Right people.</span></h2></div><p>When you&apos;re ready to grow beyond organic, make creative that fits the feed — not another ad that feels like an ad.</p></div><div className="campaign-grid"><article className="campaign-card campaign-instagram"><div className="campaign-label"><Camera size={14}/> INSTAGRAM</div><div className="campaign-art"><span className="poster-kicker">YOUR NEXT</span><span className="poster-title">BIG<br/>THING.</span><span className="poster-star">✳</span><span className="poster-foot">A CAMPAIGN THAT CLICKS ↗</span></div><div className="campaign-bottom"><div><b>Scroll-stopping creative</b><small>Poster or video — made for the feed.</small></div><ArrowUpRight size={18}/></div></article><article className="campaign-card campaign-youtube"><div className="campaign-label"><Play size={15}/> YOUTUBE</div><div className="video-art"><div className="video-screen"><div className="video-sun"/><span>YOUR BRAND<br/>IN THE <i>SPOTLIGHT</i></span><div className="video-play"><CirclePlay size={37}/></div><span className="video-duration">0:15</span></div><span className="video-caption">MAKE EVERY SECOND COUNT ↗</span></div><div className="campaign-bottom"><div><b>Stories worth stopping for</b><small>Video or poster — your call.</small></div><ArrowUpRight size={18}/></div></article></div><div className="ads-note"><LockKeyhole size={14}/> Campaign planning is shown as a concept. Ad accounts and spend are never connected in this demo.</div></section>

      <section className="trust-band"><div className="trust-icon"><ShieldCheck size={24}/></div><div><span className="panel-kicker">YOUR CODE. YOUR CALL.</span><h3>Nothing ships without your approval.</h3><p>In a real rollout, every suggested code change would be visible for your review before a pull request is opened. You stay in control.</p></div><span className="trust-badge"><LockKeyhole size={14}/> PRIVACY-FIRST BY DESIGN</span></section>

      <section className="final-cta"><div className="cta-spark">✳</div><div className="eyebrow">READY TO GET OUT THERE?</div><h2>Your next chapter<br/>looks <span>searchable.</span></h2><a href="#audit" className="button button-dark">Start with a free audit <MoveUpRight size={17}/></a><small>No pressure. No jargon. Just a better starting point.</small></section>

      <footer className="site-footer"><a className="wordmark" href="#home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a><span>GET SEEN. GET CHOSEN. GET GROWING.</span><div><a href="#what">What we do</a><a href="/admin">Admin demo</a><a href="mailto:hello@rankriot.example">Say hello</a></div><small>© 2026 RANK RIOT · PRODUCT CONCEPT</small></footer>
    </main>
  )
}
