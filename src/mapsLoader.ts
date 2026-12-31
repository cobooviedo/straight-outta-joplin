export class MissingMapsKeyError extends Error {
  constructor() {
    super('Missing VITE_GOOGLE_MAPS_API_KEY build secret.');
    this.name = 'MissingMapsKeyError';
  }
}

let loadPromise: Promise<typeof google.maps> | null = null;

export function loadGoogleMapsApi(): Promise<typeof google.maps> {
  if (loadPromise) return loadPromise;

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return Promise.reject(new MissingMapsKeyError());
  }

  if (typeof window !== 'undefined' && window.google?.maps?.StreetViewPanorama) {
    return Promise.resolve(window.google.maps);
  }

  loadPromise = new Promise<typeof google.maps>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-joplin-maps="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google.maps));
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Maps JavaScript API.')));
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.joplinMaps = 'true';
    script.onload = () => {
      if (window.google?.maps?.StreetViewPanorama) {
        resolve(window.google.maps);
      } else {
        reject(new Error('Google Maps loaded without Street View support.'));
      }
    };
    script.onerror = () => {
      loadPromise = null;
      reject(new Error('Could not reach Google Maps JavaScript API. Check key restrictions or network.'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}
