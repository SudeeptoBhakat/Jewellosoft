import mainDashboardImg from '../assets/app_screensorts/main_dashboard.png';

export default function Hero({ onOpenDownload }) {
  const scrollToFeatures = (e) => {
    e.preventDefault();
    const element = document.querySelector('#features');
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY - 88;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <section className="hero-section" id="hero">
      <div className="container">
        <div className="hero-copy">
          <p className="hero-kicker">Offline jewellery billing for Windows</p>
          <h1>Jewellery billing, made simple.</h1>
          <p className="hero-sub">
            Bills, stock and customers in one place. Works offline, right on your computer.
          </p>

          <div className="hero-actions">
            <button type="button" className="btn-primary-clean btn-lg" onClick={onOpenDownload}>
              <i className="fa-brands fa-windows" aria-hidden="true"></i>
              <span>Start for free now</span>
            </button>
            <a href="#features" onClick={scrollToFeatures} className="btn-outline-clean btn-lg">
              See features
            </a>
          </div>

          <p className="hero-note">Free plan · Windows 10 &amp; 11 · No internet needed</p>
        </div>

        <figure className="hero-showcase">
          <img
            src={mainDashboardImg}
            alt="JewelloSoft main dashboard showing daily sales, stock and recent bills"
          />
        </figure>
      </div>
    </section>
  );
}
