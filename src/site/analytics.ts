declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID_RE = /^G-[A-Z0-9]+$/i;

function isLocalOrPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('ais-dev-') ||
    host.startsWith('ais-pre-')
  );
}

/**
 * Loads the Google Analytics 4 (gtag.js) tag when VITE_GA_MEASUREMENT_ID is configured.
 * Automatically skips localhost and AI Studio dev/preview hosts so internal testing
 * doesn't pollute live site metrics.
 */
export function initAnalytics(): void {
  if (typeof window === 'undefined') return;

  const rawId = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
  if (!rawId || !GA_ID_RE.test(rawId)) return;
  if (isLocalOrPreviewHost(window.location.hostname)) return;
  if (document.getElementById('ga4-gtag-script')) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };

  window.gtag('js', new Date());
  window.gtag('config', rawId);

  const script = document.createElement('script');
  script.id = 'ga4-gtag-script';
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(rawId)}`;
  document.head.appendChild(script);
}
