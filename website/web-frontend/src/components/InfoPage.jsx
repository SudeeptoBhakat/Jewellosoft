import { useEffect } from 'react';
import { Link } from 'react-router-dom';

const SITE_URL = 'https://jewellosoft.netlify.app';
const DEFAULT_TITLE = document.title;
const DEFAULT_DESCRIPTION = document.querySelector('meta[name="description"]')?.getAttribute('content');
const DEFAULT_OG_TITLE = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
const DEFAULT_OG_DESCRIPTION = document.querySelector('meta[property="og:description"]')?.getAttribute('content');

export default function InfoPage({ eyebrow, title, heading, description, intro, children }) {
  useEffect(() => {
    const meta = document.querySelector('meta[name="description"]');
    const canonical = document.querySelector('link[rel="canonical"]');
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');

    document.title = `${title} | JewelloSoft`;
    if (meta) meta.setAttribute('content', description);
    if (canonical) canonical.setAttribute('href', `${SITE_URL}${window.location.pathname}`);
    if (ogTitle) ogTitle.setAttribute('content', `${title} | JewelloSoft`);
    if (ogDescription) ogDescription.setAttribute('content', description);
    window.scrollTo(0, 0);

    return () => {
      document.title = DEFAULT_TITLE;
      if (meta && DEFAULT_DESCRIPTION) meta.setAttribute('content', DEFAULT_DESCRIPTION);
      if (canonical) canonical.setAttribute('href', `${SITE_URL}/`);
      if (ogTitle && DEFAULT_OG_TITLE) ogTitle.setAttribute('content', DEFAULT_OG_TITLE);
      if (ogDescription && DEFAULT_OG_DESCRIPTION) ogDescription.setAttribute('content', DEFAULT_OG_DESCRIPTION);
    };
  }, [title, description]);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>

      <header className="site-header" id="mainNavbar">
        <nav className="site-nav info-nav" aria-label="Main navigation">
          <Link className="brand" to="/">
            <img src="/logo.png" alt="" className="brand-logo" />
            <span>JewelloSoft</span>
          </Link>

          <div className="nav-actions">
            <Link to="/" className="nav-link-btn">
              Back to Home
            </Link>
            <a
              className="nav-download"
              href="https://sourceforge.net/projects/jewellosoft/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <i className="fa-brands fa-windows" aria-hidden="true"></i>
              <span>Start for free now</span>
            </a>
          </div>
        </nav>
      </header>

      <main className="info-page" id="main-content">
        <div className="container">
          <header className="info-head">
            <p className="section-kicker">{eyebrow}</p>
            <h1>{heading}</h1>
            <p>{intro}</p>
          </header>

          <div className="info-body">
            {children}
          </div>

          <div className="info-cta">
            <div>
              <strong>Ready to try JewelloSoft?</strong>
              <span>Free for Windows 10 and 11. No card required.</span>
            </div>
            <div className="d-flex flex-wrap gap-2">
              <a
                className="btn-primary-clean"
                href="https://sourceforge.net/projects/jewellosoft/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <i className="fa-brands fa-windows" aria-hidden="true"></i>
                <span>Start for free now</span>
              </a>
              <Link to="/" className="btn-outline-clean">
                Back to Home
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="info-footer">
        <div className="container d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>Copyright © {new Date().getFullYear()} GetJewelloSoft.com</span>
          <div className="d-flex flex-wrap align-items-center gap-3">
            <Link to="/overview">Overview</Link>
            <Link to="/terms">Terms &amp; Conditions</Link>
            <a
              href="https://www.linkedin.com/in/sudeeptobhakat/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <i className="fa-brands fa-linkedin" aria-hidden="true"></i> LinkedIn
            </a>
            <a
              href="https://sourceforge.net/projects/jewellosoft/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <i className="fa-solid fa-box-open" aria-hidden="true"></i> SourceForge
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
