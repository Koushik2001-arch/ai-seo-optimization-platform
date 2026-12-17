type LegalSection = {
  title: string
  paragraphs: string[]
  bullets?: string[]
}

type LegalDocumentProps = {
  kind: "Privacy notice" | "Terms of service"
  title: string
  summary: string
  reviewed: string
  sections: LegalSection[]
}

export function LegalDocument({ kind, title, summary, reviewed, sections }: LegalDocumentProps) {
  return (
    <main className="legal-page">
      <header className="legal-header">
        <a className="wordmark" href="/" aria-label="Rank Riot home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
        <nav aria-label="Legal pages"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/">Home</a></nav>
      </header>
      <article className="legal-document">
        <div className="legal-kicker">RANK RIOT <span>/</span> {kind}</div>
        <h1>{title}</h1>
        <p className="legal-summary">{summary}</p>
        <aside className="legal-draft" role="note">
          <strong>DRAFT — NOT READY FOR PRODUCTION</strong>
          <p>This is a working template, not legal advice. Replace every bracketed item, confirm it matches actual business and data practices, and have qualified counsel review it before publishing or relying on it.</p>
        </aside>
        <p className="legal-reviewed">Last reviewed: {reviewed}</p>
        <div className="legal-sections">
          {sections.map((section, index) => (
            <section key={section.title} id={`section-${index + 1}`}>
              <h2><span>{String(index + 1).padStart(2, "0")}</span>{section.title}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.bullets && <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
            </section>
          ))}
        </div>
        <footer className="legal-footer"><span>© 2026 Rank Riot · Draft for review</span><span>Privacy contact: [PRIVACY CONTACT EMAIL]</span></footer>
      </article>
    </main>
  )
}
