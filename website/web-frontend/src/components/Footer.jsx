import { Link } from 'react-router-dom';

export default function Footer({ onOpenDownload, releaseInfo }) {
  const handleAnchorClick = (e, targetId) => {
    e.preventDefault();
    const element = document.querySelector(targetId);
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY - 88;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <footer className="site-footer" id="cta">
      <div className="container">
        <div className="footer-cta">
          <div className="footer-cta-copy">
            <h2>Start for free today</h2>
            <p>
              Windows 10 and 11 · {releaseInfo?.version || 'v1.1.1'} · Works offline.
            </p>
            <div className="footer-cta-actions">
              <button type="button" className="btn-light-clean" onClick={onOpenDownload}>
                <i className="fa-brands fa-windows" aria-hidden="true"></i>
                <span>Start for free now</span>
              </button>
              <a
                href="#feedback"
                onClick={(e) => handleAnchorClick(e, '#feedback')}
                className="btn-footer-link"
              >
                Contact
              </a>
            </div>
          </div>
        </div>

        <div className="footer-main">
          <div className="footer-brand">
            <Link to="/" className="brand">
              <img src="/logo.png" alt="" className="brand-logo" />
              <span>JewelloSoft</span>
            </Link>
            <p>Offline jewellery billing for Windows.</p>
          </div>

          <div>
            <h3 className="footer-heading">Product</h3>
            <ul className="footer-links">
              <li><a href="#features" onClick={(e) => handleAnchorClick(e, '#features')}>Features</a></li>
              <li><a href="#how-it-works" onClick={(e) => handleAnchorClick(e, '#how-it-works')}>How It Works</a></li>
              <li><a href="#security" onClick={(e) => handleAnchorClick(e, '#security')}>Security</a></li>
              <li><a href="#faq" onClick={(e) => handleAnchorClick(e, '#faq')}>FAQ</a></li>
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">More</h3>
            <ul className="footer-links">
              <li><Link to="/overview">Overview</Link></li>
              <li><Link to="/terms">Terms</Link></li>
              <li>
                <a
                  href="https://github.com/SudeeptoBhakat/Jewellosoft/blob/main/LICENSE"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  License
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">Contact</h3>
            <ul className="footer-links">
              <li><a href="mailto:sudeeptabhakat03@gmail.com">sudeeptabhakat03@gmail.com</a></li>
              <li><a href="tel:+919733248165">+91 97332 48165</a></li>
              <li>
                <a
                  href="https://github.com/SudeeptoBhakat/Jewellosoft"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <i className="fa-brands fa-github" aria-hidden="true"></i> GitHub
                </a>
              </li>
              <li>
                <a
                  href="https://www.linkedin.com/in/sudeeptobhakat/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <i className="fa-brands fa-linkedin" aria-hidden="true"></i> LinkedIn
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>Copyright © {new Date().getFullYear()} GetJewelloSoft.com</p>
          <p>Built for jewellery shops across India.</p>
        </div>
      </div>
    </footer>
  );
}
