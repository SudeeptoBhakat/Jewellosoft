import ScreenshotFrame from './ScreenshotFrame';
import mainDashboardImg from '../assets/app_screensorts/main_dashboard.png';
import inventoryImg from '../assets/app_screensorts/inventory_management_tab.png';
import offlineImg from '../assets/app_screensorts/offline_file_system.png';
import invoicePdfImg from '../assets/app_screensorts/invoice_pdf_customization.png';
import customerMgmtImg from '../assets/app_screensorts/customer_management.png';

const mainFeatures = [
  {
    title: 'Billing and GST',
    desc: 'GST invoices with making charges, wastage and hallmarking.',
    points: ['Hide charges per bill', 'PDF and print'],
    screenshot: mainDashboardImg,
    alt: 'Billing dashboard in JewelloSoft'
  },
  {
    title: 'Inventory',
    desc: 'Track every piece by weight, purity and location.',
    points: ['Auto stock update', 'Low-stock alerts'],
    screenshot: inventoryImg,
    alt: 'Inventory management screen in JewelloSoft'
  },
  {
    title: 'Works offline',
    desc: 'Billing never stops without internet.',
    points: ['Local database', 'No monthly fees'],
    screenshot: offlineImg,
    alt: 'Local file storage screen in JewelloSoft'
  },
  {
    title: 'Your invoice style',
    desc: 'Your logo, layout and terms.',
    points: ['Custom templates', 'One-click PDF'],
    screenshot: invoicePdfImg,
    alt: 'Invoice customisation screen in JewelloSoft'
  },
  {
    title: 'Customers and dues',
    desc: 'Advances, dues and purchase history in one place.',
    points: ['Customer ledger', 'Daily reports'],
    screenshot: customerMgmtImg,
    alt: 'Customer management screen in JewelloSoft'
  }
];

export default function Features() {
  return (
    <section id="features" className="features-section alt-bg">
      <div className="container">
        <div className="section-header" data-reveal="">
          <p className="section-kicker">Features</p>
          <h2 className="section-title">Everything you need</h2>
          <p className="section-body">All the main things your shop uses, in one place.</p>
        </div>

        <div className="features-list">
          {mainFeatures.map((feat, idx) => (
            <article
              className={`feature-row ${idx % 2 === 1 ? 'is-reversed' : ''}`}
              key={feat.title}
              data-reveal=""
            >
              <div className="feature-copy">
                <h3>{feat.title}</h3>
                <p>{feat.desc}</p>
                <ul className="feature-points">
                  {feat.points.map((pt) => (
                    <li key={pt}>
                      <i className="fa-solid fa-check" aria-hidden="true"></i>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="feature-media">
                <ScreenshotFrame src={feat.screenshot} alt={feat.alt} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
