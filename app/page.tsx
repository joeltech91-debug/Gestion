const highlights = [
  { title: "Une vue claire", text: "Retrouvez l’essentiel de votre activité dans une présentation simple et facile à comprendre." },
  { title: "Pensé pour les PME", text: "Une présentation adaptée aux entrepreneurs et petites entreprises africaines." },
  { title: "Accessible sur mobile", text: "Consultez le site depuis votre téléphone, votre tablette ou votre ordinateur." },
];

export default function Page() {
  return (
    <main className="home">
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="Gestion Pro Africa, accueil">
          <span className="wordmark-icon">G</span>
          <span>Gestion Pro <small>AFRICA</small></span>
        </a>
        <a className="header-link" href="#presentation">Découvrir</a>
      </header>

      <section className="hero" id="accueil">
        <div className="hero-copy">
          <span className="eyebrow">LA GESTION SIMPLE DES PME AFRICAINES</span>
          <h1>Votre entreprise.<br /><em>En mieux.</em></h1>
          <p>Une vision claire de votre activité, conçue pour les entrepreneurs qui veulent avancer sereinement.</p>
          <a className="primary-link" href="#presentation">Découvrir Gestion Pro Africa <span aria-hidden="true">→</span></a>
          <div className="trust-line"><span>✓ Simple</span><span>✓ Clair</span><span>✓ Adapté au mobile</span></div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="visual-orbit orbit-one"></div>
          <div className="visual-orbit orbit-two"></div>
          <div className="visual-card"><span className="visual-symbol">G</span><strong>Gestion Pro</strong><small>AFRICA</small></div>
          <div className="visual-caption">Votre activité, en un seul endroit.</div>
        </div>
      </section>

      <section className="intro" id="presentation">
        <span className="eyebrow">GESTION PRO AFRICA</span>
        <h2>Plus de clarté pour faire grandir votre activité.</h2>
        <p>Découvrez une approche simple de la gestion d’entreprise, pensée pour répondre aux besoins des entrepreneurs et des petites entreprises.</p>
        <div className="highlight-grid">
          {highlights.map((item, index) => (
            <article className="highlight-card" key={item.title}>
              <span className="card-number">0{index + 1}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="site-footer" id="contact">
        <a className="wordmark" href="/">
          <span className="wordmark-icon">G</span>
          <span>Gestion Pro <small>AFRICA</small></span>
        </a>
        <span>© {new Date().getFullYear()} Gestion Pro Africa. Tous droits réservés.</span>
      </footer>
    </main>
  );
}
