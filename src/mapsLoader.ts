export class MissingApiKeyError extends Error {
  constructor() {
    super('VITE_GOOGLE_MAPS_API_KEY is not configured in this build.');
    this.name = 'MissingApiKeyError';
  }
}

let loadPromise: Promise<typeof google.maps> | null = null;

export function getConfiguredApiKey(): string | null {
  const raw = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed;
}

export function loadGoogleMapsApi(): Promise<typeof google.maps> {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return Promise.reject(new MissingApiKeyError());
  }

  if (window.google?.maps?.StreetViewPanorama && window.google?.maps?.StreetViewService) {
    return Promise.resolve(window.google.maps);
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise<typeof google.maps>((resolve, reject) => {
    const callbackName = '__sojInitGoogleMaps__';
    const win = window as unknown as Record<string, (() => void) | undefined>;

    const timeoutId = window.setTimeout(() => {
      loadPromise = null;
      delete win[callbackName];
      reject(new Error('Timed out loading Google Maps JavaScript API. Check network access and API key referrer restrictions.'));
    }, 15000);

    win[callbackName] = () => {
      window.clearTimeout(timeoutId);
      delete win[callbackName];
      if (window.google?.maps?.StreetViewPanorama && window.google?.maps?.StreetViewService) {
        resolve(window.google.maps);
      } else {
        loadPromise = null;
        reject(new Error('Google Maps loaded without Street View services.'));
      }
    };

    const script = document.createElement('script');
    script.async = true;
    script.defer = true;
    script.src =
      `https://maps.googleapis.com/maps/api/js` +
      `?key=${encodeURIComponent(apiKey)}` +
      `&v=weekly` +
      `&callback=${callbackName}`;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      delete win[callbackName];
      loadPromise = null;
      reject(new Error('Failed to load Google Maps script. Ensure maps-backend.googleapis.com is enabled and this domain is allowed.'));
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}
