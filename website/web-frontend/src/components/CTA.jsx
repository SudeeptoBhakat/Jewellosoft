import ScreenshotFrame from './ScreenshotFrame';
import invoicePdfImg from '../assets/app_screensorts/invoice_pdf_customization.png';

export default function CTA({ onOpenDownload, releaseInfo }) {
  const scrollToFeedback = (e) => {
    e.preventDefault();
    const element = document.querySelector('#feedback');
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY - 88;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <section id="cta">
      <div className="container">
        <div className="cta-split-card" data-reveal="scale">
          <div className="row align-items-center gy-4">
            <div className="col-lg-6">
              <div className="section-eyebrow">Start Today — Free</div>
              <h2 className="cta-split-title">
                Upgrade your<br />jewellery shop
              </h2>
              <p className="cta-split-sub">
                Offline-first billing, inventory, and GST reports. Windows 10 / 11 · {releaseInfo.version || 'v1.1.1'} · {releaseInfo.size || '~118 MB'}.
              </p>

              <div className="d-flex flex-wrap gap-3">
                <button type="button" className="btn btn-primary-clean btn-lg" onClick={onOpenDownload}>
                  <i className="fa-solid fa-download"></i>
                  <span>Download Free</span>
                </button>
                <a href="#feedback" onClick={scrollToFeedback} className="btn btn-outline-clean btn-lg">
                  <span>Contact Us</span>
                </a>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="cta-preview-card">
                <ScreenshotFrame
                  src={invoicePdfImg}
                  alt="JewelloSoft Invoice & Reports Preview"
                  title="Invoice & Reports"
                  aspectRatio="16 / 10"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
