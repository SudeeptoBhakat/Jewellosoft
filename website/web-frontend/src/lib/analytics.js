const envMeasurementId = import.meta.env.VITE_GA_MEASUREMENT_ID;
const metaMeasurementId =
  typeof document !== 'undefined'
    ? document.querySelector('meta[name="ga-measurement-id"]')?.getAttribute('content')
    : '';

const MEASUREMENT_ID = (envMeasurementId || metaMeasurementId || '').trim();

export const analyticsEnabled = Boolean(MEASUREMENT_ID);

/**
 * Loads Google Analytics 4 only when VITE_GA_MEASUREMENT_ID is configured.
 * Without an ID nothing is injected and no network requests are made.
 */
export function initAnalytics() {
  if (!MEASUREMENT_ID || window.__jewelloGaLoaded) return;

  window.__jewelloGaLoaded = true;

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(MEASUREMENT_ID)}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', MEASUREMENT_ID, { send_page_view: false });
}

/** Records an SPA page view after each route change. */
export function trackPageView(path = `${window.location.pathname}${window.location.search}`) {
  if (!MEASUREMENT_ID || typeof window.gtag !== 'function') return;

  window.gtag('event', 'page_view', {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
  });
}
