import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ onOpenDownload }) {
  const [navOpen, setNavOpen] = useState(false);
  const [hideNav, setHideNav] = useState(false);
  const { isAuthenticated, logout, user } = useAuth();

  useEffect(() => {
    const footer = document.querySelector('.site-footer');
    if (!footer) return;

    let frame = null;
    const update = () => {
      frame = null;
      const nextHidden = footer.getBoundingClientRect().top < 120;
      setHideNav(nextHidden);
      if (nextHidden) setNavOpen(false);
    };

    const onScroll = () => {
      if (frame === null) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const closeMenu = () => setNavOpen(false);

  const handleNavClick = (e, targetId) => {
    e.preventDefault();
    setNavOpen(false);
    const element = document.querySelector(targetId);
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY - 88;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  const links = [
    { href: '#features', label: 'Features' },
    { href: '#how-it-works', label: 'How It Works' },
    { href: '#security', label: 'Security' },
    { href: '#faq', label: 'FAQ' },
    { href: '#feedback', label: 'Contact' }
  ];

  return (
    <header
      className={`site-header ${hideNav ? 'is-hidden' : ''}`}
      id="mainNavbar"
      aria-hidden={hideNav || undefined}
      inert={hideNav ? '' : undefined}
    >
      <nav className="site-nav" aria-label="Main navigation">
        <Link
          className="brand"
          to="/"
          onClick={() => {
            setNavOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <img src="/logo.png" alt="" className="brand-logo" />
          <span>JewelloSoft</span>
        </Link>

        <ul className={`nav-links ${navOpen ? 'is-open' : ''}`} id="primary-navigation">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} onClick={(e) => handleNavClick(e, link.href)}>
                {link.label}
              </a>
            </li>
          ))}

          <li className="nav-mobile-only">
            {isAuthenticated ? (
              <>
                <Link to="/profile" onClick={closeMenu}>
                  {user?.shop_name || 'Profile'}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    logout();
                  }}
                >
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login" onClick={closeMenu}>
                Sign in
              </Link>
            )}
          </li>
        </ul>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <Link to="/profile" className="nav-link-btn" onClick={closeMenu}>
                {user?.shop_name || 'Profile'}
              </Link>
              <button
                type="button"
                className="nav-link-btn"
                onClick={() => {
                  closeMenu();
                  logout();
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <Link to="/login" className="nav-link-btn" onClick={closeMenu}>
              Sign in
            </Link>
          )}

          <button
            type="button"
            className="nav-download"
            onClick={() => {
              closeMenu();
              onOpenDownload();
            }}
          >
            <i className="fa-brands fa-windows" aria-hidden="true"></i>
            <span className="nav-download-long">Start for free now</span>
            <span className="nav-download-short">Start free</span>
          </button>

          <button
            type="button"
            className="nav-toggle"
            aria-label="Toggle navigation"
            aria-expanded={navOpen}
            aria-controls="primary-navigation"
            onClick={() => setNavOpen(!navOpen)}
          >
            <i className={`fa-solid ${navOpen ? 'fa-xmark' : 'fa-bars'}`} aria-hidden="true"></i>
          </button>
        </div>
      </nav>
    </header>
  );
}
