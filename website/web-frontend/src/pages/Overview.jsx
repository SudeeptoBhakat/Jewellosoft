import { Link } from 'react-router-dom';
import InfoPage from '../components/InfoPage';

export default function Overview() {
  return (
    <InfoPage
      eyebrow="Product Overview"
      title="Overview"
      heading="JewelloSoft Community Edition"
      description="An offline-first Windows desktop app for jewellery shops — billing, inventory, customer ledgers, custom orders, old metal purchases, and daily metal rates."
      intro="JewelloSoft is a desktop application built for the way a jewellery shop actually works: weight-based billing, GST invoices, stock by HUID and SKU, customer dues, and daily gold and silver rates. It keeps working when the internet does not."
    >
      <section>
        <h2>What it does</h2>
        <p>
          One application covers the counter, the vault, and the back office. Each module is
          designed to reduce manual entry and keep the same numbers in every place they appear.
        </p>

        <div className="info-grid">
          <div className="info-card">
            <h3><i className="fa-solid fa-receipt" aria-hidden="true"></i> Billing &amp; invoices</h3>
            <p>
              Create GST tax invoices and estimates as print-ready A4 PDFs. Add making charges,
              hallmark charges, discounts, Cash/UPI/Card splits, and old metal deductions.
            </p>
          </div>
          <div className="info-card">
            <h3><i className="fa-solid fa-boxes-stacked" aria-hidden="true"></i> Inventory</h3>
            <p>
              Track stock by HUID and SKU with product photos. Stock is deducted automatically
              when an invoice is created, so the vault count stays current.
            </p>
          </div>
          <div className="info-card">
            <h3><i className="fa-solid fa-users" aria-hidden="true"></i> Customers &amp; dues</h3>
            <p>
              Keep customer profiles, purchase history, advance receipts, refunds, and running
              debit/credit ledgers in one place.
            </p>
          </div>
          <div className="info-card">
            <h3><i className="fa-solid fa-clipboard-check" aria-hidden="true"></i> Custom orders</h3>
            <p>
              Follow every order from creation to karigar assignment, hallmarking, and delivery.
            </p>
          </div>
          <div className="info-card">
            <h3><i className="fa-solid fa-rotate" aria-hidden="true"></i> Old metal purchase</h3>
            <p>
              Issue old gold and silver purchase vouchers, then adjust them later against
              invoices or estimates.
            </p>
          </div>
          <div className="info-card">
            <h3><i className="fa-solid fa-calendar-days" aria-hidden="true"></i> Daily rates &amp; cash book</h3>
            <p>
              Set daily gold and silver rates and record shop cash book entries without leaving
              the application.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2>Offline-first, with optional sync</h2>
        <p>
          All shop data is saved locally in SQLite, so billing and inventory keep working without
          an internet connection. When a connection is available, shop and customer data can sync
          to Supabase for backup and multi-device access. You stay in control of what is stored
          locally.
        </p>
      </section>

      <section>
        <h2>Download and install</h2>
        <p>
          JewelloSoft is distributed as a Windows installer. Download the latest build from
          SourceForge or GitHub Releases.
        </p>
        <ol className="info-steps">
          <li>
            <strong>Download the installer.</strong> Get <code>JewelloSoft.Setup.&lt;version&gt;.exe</code> from
            SourceForge or GitHub Releases.
          </li>
          <li>
            <strong>Run the installer.</strong> Allow Windows UAC when prompted.
          </li>
          <li>
            <strong>Open JewelloSoft.</strong> Launch it from the Desktop or Start Menu shortcut and
            complete your shop details.
          </li>
        </ol>
        <div className="info-actions">
          <a
            className="btn btn-primary-clean"
            href="https://sourceforge.net/projects/jewellosoft/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <i className="fa-brands fa-windows" aria-hidden="true"></i>
            <span>Download for Windows</span>
          </a>
          <a
            className="btn btn-outline-clean"
            href="https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest"
            target="_blank"
            rel="noopener noreferrer"
          >
            <i className="fa-brands fa-github" aria-hidden="true"></i>
            <span>View Releases</span>
          </a>
        </div>
      </section>

      <section>
        <h2>Built with</h2>
        <div className="info-card">
          <ul className="info-specs">
            <li><span>Desktop shell</span><strong>Electron</strong></li>
            <li><span>Interface</span><strong>React + Vite</strong></li>
            <li><span>Backend API</span><strong>Django + Django REST Framework + Waitress</strong></li>
            <li><span>Local database</span><strong>SQLite</strong></li>
            <li><span>Optional cloud sync</span><strong>Supabase</strong></li>
            <li><span>Installer</span><strong>NSIS via electron-builder</strong></li>
          </ul>
        </div>
      </section>

      <section>
        <h2>Security notes</h2>
        <ul>
          <li>The local Django server binds only to <code>127.0.0.1</code> inside Electron.</li>
          <li>
            User data such as the database, media, logs, and the Django secret key is stored in
            <code> %APPDATA%</code>, not inside <code>Program Files</code>.
          </li>
          <li>
            Production builds bundle only client-safe keys. Server secrets are blocked by the
            build and verification scripts.
          </li>
        </ul>
        <p>
          <a
            href="https://github.com/SudeeptoBhakat/Jewellosoft/blob/main/README.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            Read the full project README on GitHub <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
          </a>
        </p>
      </section>

      <section>
        <h2>License</h2>
        <p>
          JewelloSoft Community Edition is distributed under the JewelloSoft Community License
          v1.0. It is free for personal, educational, research, evaluation, and internal
          non-commercial use. Commercial rights are reserved by the copyright holder.
        </p>
        <p>
          <Link to="/terms">Read the full Terms &amp; Conditions</Link>
        </p>
      </section>
    </InfoPage>
  );
}
