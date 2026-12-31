import { SPAWN_LOCATION, TARGET_2010_YM, TORNADO_CUTOFF_YM } from './constants';
import {
  clampToJoplinBounds,
  formatDateToYearMonth,
  haversineMeters,
  isWithinJoplinBounds,
  normalizeHeading,
  parseYearMonth,
  smallestAngleDiff,
} from './geo';
import type { EraMode, LatLngLiteral, PanoState } from './types';

interface TimeCandidate {
  pano: string;
  imageDate: string | null;
}

export interface EngineCallbacks {
  onStateChange: (state: PanoState, distanceMovedMeters: number, isTeleport: boolean) => void;
  onNotice: (message: string) => void;
  onPovChange: (heading: number, pitch: number) => void;
}

const TARGET_2010_MONTH_INDEX = parseYearMonth(TARGET_2010_YM) ?? 2010 * 12 + 5;
const TORNADO_CUTOFF_MONTH_INDEX = parseYearMonth(TORNADO_CUTOFF_YM) ?? 2011 * 12 + 4;

/**
 * Safely extract a YYYY-MM capture date from a Google Street View `time` array entry.
 * Google exposes undocumented property names alongside `pano`, so we check `imageDate`,
 * `date`, `time`, and scan own properties for a Date instance without relying on a single key.
 */
function extractDateFromTimeEntry(entry: unknown): string | null {
  if (!entry || typeof entry !== 'object') return null;
  const record = entry as Record<string, unknown>;

  if (typeof record.imageDate === 'string' && /^\d{4}-\d{2}/.test(record.imageDate)) {
    return record.imageDate.slice(0, 7);
  }
  for (const val of Object.values(record)) {
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      return formatDateToYearMonth(val);
    }
    if (typeof val === 'string' && /^\d{4}-\d{2}$/.test(val)) {
      return val;
    }
  }
  return null;
}

function getPanoDataTimeArray(data: google.maps.StreetViewPanoramaData): unknown[] {
  const raw = (data as unknown as { time?: unknown[] }).time;
  return Array.isArray(raw) ? raw : [];
}

function extractCandidatesFromData(data: google.maps.StreetViewPanoramaData): TimeCandidate[] {
  const map = new Map<string, string | null>();
  const basePano = data.location?.pano;
  if (basePano) {
    map.set(basePano, data.imageDate ? data.imageDate.slice(0, 7) : null);
  }

  const timeList = getPanoDataTimeArray(data);
  for (const entry of timeList) {
    if (!entry || typeof entry !== 'object') continue;
    const pano = (entry as { pano?: unknown }).pano;
    if (typeof pano !== 'string' || !pano) continue;
    const extracted = extractDateFromTimeEntry(entry);
    const existing = map.get(pano);
    if (!map.has(pano) || (!existing && extracted)) {
      map.set(pano, extracted);
    }
  }

  return Array.from(map.entries()).map(([pano, imageDate]) => ({ pano, imageDate }));
}

function pickCandidateForEra(
  candidates: TimeCandidate[],
  era: EraMode,
  fallbackPano: string,
  fallbackDate: string | null,
): { pano: string; imageDate: string | null; hasPre2011: boolean } {
  const dated = candidates
    .map((c) => ({ ...c, monthIdx: parseYearMonth(c.imageDate) }))
    .filter((c): c is TimeCandidate & { monthIdx: number } => c.monthIdx !== null);

  if (dated.length === 0) {
    return {
      pano: fallbackPano,
      imageDate: fallbackDate,
      hasPre2011: (() => {
        const m = parseYearMonth(fallbackDate);
        return m !== null && m < TORNADO_CUTOFF_MONTH_INDEX;
      })(),
    };
  }

  const pre2011 = dated.filter((c) => c.monthIdx < TORNADO_CUTOFF_MONTH_INDEX);
  const hasPre2011 = pre2011.length > 0;

  if (era === '2010') {
    const pool = hasPre2011 ? pre2011 : dated;
    pool.sort(
      (a, b) => Math.abs(a.monthIdx - TARGET_2010_MONTH_INDEX) - Math.abs(b.monthIdx - TARGET_2010_MONTH_INDEX),
    );
    return {
      pano: pool[0].pano,
      imageDate: pool[0].imageDate,
      hasPre2011,
    };
  }

  // 2026 era: newest capture available
  dated.sort((a, b) => b.monthIdx - a.monthIdx);
  return {
    pano: dated[0].pano,
    imageDate: dated[0].imageDate,
    hasPre2011,
  };
}

export class StreetViewEngine {
  private readonly panorama: google.maps.StreetViewPanorama;
  private readonly service: google.maps.StreetViewService;
  private readonly callbacks: EngineCallbacks;

  private era: EraMode = '2026';
  private heading: number = SPAWN_LOCATION.heading;
  private pitch: number = SPAWN_LOCATION.pitch;
  private currentPos: LatLngLiteral = { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng };
  private currentPanoId = '';
  private currentLinks: Array<google.maps.StreetViewLink | null> = [];
  private currentCaptureDate: string | null = null;
  private currentHasPre2011 = false;
  private currentDescription = 'Main St & 4th St';

  private stepping = false;
  private eraRequestToken = 0;
  private lastKnownHeading: number = SPAWN_LOCATION.heading;
  private readonly dateCache = new Map<string, string | null>();
  private readonly metaCache = new Map<string, google.maps.StreetViewPanoramaData>();

  constructor(container: HTMLElement, maps: typeof google.maps, initialEra: EraMode, callbacks: EngineCallbacks) {
    this.era = initialEra;
    this.callbacks = callbacks;
    this.service = new maps.StreetViewService();

    this.panorama = new maps.StreetViewPanorama(container, {
      position: { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng },
      pov: { heading: SPAWN_LOCATION.heading, pitch: SPAWN_LOCATION.pitch },
      zoom: 0.85,
      // Keep Google attribution/logo visible while hiding default navigation UI
      linksControl: false,
      panControl: false,
      zoomControl: false,
      addressControl: false,
      enableCloseButton: false,
      showRoadLabels: false,
      fullscreenControl: false,
      motionTracking: false,
      motionTrackingControl: false,
      clickToGo: true,
      disableDefaultUI: true,
      imageDateControl: false,
    });

    this.panorama.addListener('pov_changed', () => {
      const pov = this.panorama.getPov();
      this.heading = normalizeHeading(pov.heading ?? this.heading);
      this.pitch = pov.pitch ?? this.pitch;
      this.lastKnownHeading = this.heading;
      this.callbacks.onPovChange(this.heading, this.pitch);
    });

    // If user drags or clicks Google Street View itself, keep state synced
    this.panorama.addListener('pano_changed', () => {
      const panoId = this.panorama.getPano();
      if (!panoId || panoId === this.currentPanoId || this.stepping) return;
      void this.syncFromExternalPanoChange(panoId);
    });
  }

  public getHeading(): number {
    return this.heading;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public getPosition(): LatLngLiteral {
    return { ...this.currentPos };
  }

  public getEra(): EraMode {
    return this.era;
  }

  public adjustHeading(deltaDeg: number): void {
    this.heading = normalizeHeading(this.heading + deltaDeg);
    this.lastKnownHeading = this.heading;
    this.panorama.setPov({ heading: this.heading, pitch: this.pitch });
    this.callbacks.onPovChange(this.heading, this.pitch);
  }

  public setPitch(pitch: number): void {
    this.pitch = Math.max(-45, Math.min(45, pitch));
    this.panorama.setPov({ heading: this.heading, pitch: this.pitch });
  }

  public setZoom(zoom: number): void {
    this.panorama.setZoom(Math.max(0, Math.min(2.5, zoom)));
  }

  public async spawn(): Promise<void> {
    await this.teleportTo(
      { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng },
      SPAWN_LOCATION.heading,
      SPAWN_LOCATION.pitch,
      true,
    );
  }

  public async setEra(nextEra: EraMode): Promise<void> {
    if (this.era === nextEra) return;
    this.era = nextEra;
    const token = ++this.eraRequestToken;
    const data = await this.fetchPanoById(this.currentPanoId);
    if (!data || token !== this.eraRequestToken) {
      await this.teleportTo(this.currentPos, this.heading, this.pitch, false);
      return;
    }
    await this.applyEraFromData(data, 0, false, this.heading, this.pitch, token);
  }

  public async teleportTo(
    target: LatLngLiteral,
    heading = this.heading,
    pitch = this.pitch,
    isTeleport = true,
  ): Promise<boolean> {
    const clamped = clampToJoplinBounds(target);
    if (!isWithinJoplinBounds(target)) {
      this.callbacks.onNotice('Joplin city limit reached — staying inside bounds');
    }

    const token = ++this.eraRequestToken;
    this.stepping = true;
    try {
      const radii = [45, 110, 240, 480];
      let found: google.maps.StreetViewPanoramaData | null = null;
      for (const radius of radii) {
        found = await this.fetchPanoByLocation(clamped, radius);
        if (found) break;
      }

      if (!found) {
        this.callbacks.onNotice('No Street View road found right there — try a nearby street');
        return false;
      }

      if (token !== this.eraRequestToken) return false;

      const prevPos = this.currentPos;
      const nextLatLng = found.location?.latLng;
      const moved =
        !isTeleport && nextLatLng
          ? haversineMeters(prevPos, { lat: nextLatLng.lat(), lng: nextLatLng.lng() })
          : 0;

      await this.applyEraFromData(found, moved, isTeleport, heading, pitch, token);
      return true;
    } finally {
      this.stepping = false;
    }
  }

  /**
   * Moves forward (+1) or backward (-1) along the Street View link graph.
   * For the Rocket Ship Cargo Hippy Van, `chainHops` chains 2–3 Street View links per step!
   */
  public async step(direction: 1 | -1, chainHops = 1): Promise<number> {
    if (this.stepping) return 0;
    this.stepping = true;

    try {
      let totalMeters = 0;
      let virtualLinks = this.currentLinks;
      let virtualPos = this.currentPos;
      let targetHeading = direction === 1 ? this.lastKnownHeading : normalizeHeading(this.lastKnownHeading + 180);
      let finalData: google.maps.StreetViewPanoramaData | null = null;
      let finalHeading = this.lastKnownHeading;

      for (let hop = 0; hop < chainHops; hop++) {
        const bestLink = this.pickBestLink(virtualLinks, targetHeading);
        if (!bestLink?.pano) break;

        const nextData = await this.fetchPanoById(bestLink.pano);
        if (!nextData?.location?.latLng) break;

        const candidatePos: LatLngLiteral = {
          lat: nextData.location.latLng.lat(),
          lng: nextData.location.latLng.lng(),
        };

        if (!isWithinJoplinBounds(candidatePos)) {
          if (hop === 0) {
            this.callbacks.onNotice('Edge of Joplin! Turn around to keep exploring.');
          }
          break;
        }

        totalMeters += haversineMeters(virtualPos, candidatePos);
        virtualPos = candidatePos;
        virtualLinks = nextData.links ?? [];
        finalData = nextData;

        if (typeof bestLink.heading === 'number') {
          targetHeading = bestLink.heading;
          if (direction === 1) {
            finalHeading = normalizeHeading(bestLink.heading);
          }
        }
      }

      if (!finalData) return 0;

      const token = ++this.eraRequestToken;
      await this.applyEraFromData(finalData, totalMeters, false, finalHeading, this.pitch, token);
      return totalMeters;
    } finally {
      this.stepping = false;
    }
  }

  private pickBestLink(
    links: Array<google.maps.StreetViewLink | null>,
    desiredHeading: number,
  ): google.maps.StreetViewLink | null {
    let best: google.maps.StreetViewLink | null = null;
    let bestAbsDiff = 72; // max angle cone to step toward

    for (const link of links) {
      if (!link || !link.pano || typeof link.heading !== 'number') continue;
      const absDiff = Math.abs(smallestAngleDiff(link.heading, desiredHeading));
      if (absDiff < bestAbsDiff) {
        bestAbsDiff = absDiff;
        best = link;
      }
    }

    return best;
  }

  private async syncFromExternalPanoChange(panoId: string): Promise<void> {
    const token = ++this.eraRequestToken;
    const data = await this.fetchPanoById(panoId);
    if (!data || token !== this.eraRequestToken) return;

    const ll = data.location?.latLng;
    if (ll && !isWithinJoplinBounds({ lat: ll.lat(), lng: ll.lng() })) {
      this.callbacks.onNotice('Joplin city limit reached — returning to bounds');
      await this.teleportTo(clampToJoplinBounds({ lat: ll.lat(), lng: ll.lng() }), this.heading, this.pitch, true);
      return;
    }

    const moved = ll ? haversineMeters(this.currentPos, { lat: ll.lat(), lng: ll.lng() }) : 0;
    await this.applyEraFromData(data, moved < 300 ? moved : 0, false, this.heading, this.pitch, token);
  }

  private async applyEraFromData(
    baseData: google.maps.StreetViewPanoramaData,
    distanceMovedMeters: number,
    isTeleport: boolean,
    heading: number,
    pitch: number,
    token: number,
  ): Promise<void> {
    const basePanoId = baseData.location?.pano ?? '';
    const baseDate = baseData.imageDate ? baseData.imageDate.slice(0, 7) : null;
    if (basePanoId) {
      this.dateCache.set(basePanoId, baseDate);
    }

    let candidates = extractCandidatesFromData(baseData);

    // Enrich missing dates in the time array (cap to 14 lookups to stay snappy)
    const missingDates = candidates.filter((c) => !c.imageDate && !this.dateCache.has(c.pano)).slice(0, 14);
    if (missingDates.length > 0) {
      await Promise.all(
        missingDates.map(async (c) => {
          const meta = await this.fetchPanoById(c.pano);
          const date = meta?.imageDate ? meta.imageDate.slice(0, 7) : null;
          this.dateCache.set(c.pano, date);
        }),
      );
      if (token !== this.eraRequestToken) return;
      candidates = candidates.map((c) => ({
        pano: c.pano,
        imageDate: c.imageDate ?? this.dateCache.get(c.pano) ?? null,
      }));
    } else {
      candidates = candidates.map((c) => ({
        pano: c.pano,
        imageDate: c.imageDate ?? this.dateCache.get(c.pano) ?? null,
      }));
    }

    const chosen = pickCandidateForEra(candidates, this.era, basePanoId, baseDate);
    let chosenData = baseData;
    if (chosen.pano && chosen.pano !== basePanoId) {
      const fetchedChosen = await this.fetchPanoById(chosen.pano);
      if (fetchedChosen) {
        chosenData = fetchedChosen;
      }
    }
    if (token !== this.eraRequestToken) return;

    const ll = chosenData.location?.latLng ?? baseData.location?.latLng;
    if (ll) {
      this.currentPos = { lat: ll.lat(), lng: ll.lng() };
    }
    this.currentPanoId = chosenData.location?.pano ?? chosen.pano;
    this.currentLinks = chosenData.links ?? baseData.links ?? [];
    this.currentCaptureDate = chosenData.imageDate ? chosenData.imageDate.slice(0, 7) : chosen.imageDate;
    this.currentHasPre2011 = chosen.hasPre2011;
    this.currentDescription =
      chosenData.location?.shortDescription ||
      chosenData.location?.description ||
      baseData.location?.shortDescription ||
      'Joplin, MO';

    this.heading = normalizeHeading(heading);
    this.pitch = pitch;
    this.lastKnownHeading = this.heading;

    const prevStepping = this.stepping;
    this.stepping = true;
    try {
      if (this.currentPanoId && this.panorama.getPano() !== this.currentPanoId) {
        this.panorama.setPano(this.currentPanoId);
      }
      this.panorama.setPov({ heading: this.heading, pitch: this.pitch });
    } finally {
      this.stepping = prevStepping;
    }

    const captureMonth = parseYearMonth(this.currentCaptureDate);
    const post2011OnlyIn2010Mode =
      this.era === '2010' &&
      !this.currentHasPre2011 &&
      (captureMonth === null || captureMonth >= TORNADO_CUTOFF_MONTH_INDEX);

    this.callbacks.onStateChange(
      {
        panoId: this.currentPanoId,
        lat: this.currentPos.lat,
        lng: this.currentPos.lng,
        heading: this.heading,
        pitch: this.pitch,
        captureDate: this.currentCaptureDate,
        hasPre2011: this.currentHasPre2011,
        post2011OnlyIn2010Mode,
        description: this.currentDescription,
        linksCount: this.currentLinks.length,
      },
      distanceMovedMeters,
      isTeleport,
    );
  }

  private fetchPanoByLocation(location: LatLngLiteral, radius: number): Promise<google.maps.StreetViewPanoramaData | null> {
    return new Promise((resolve) => {
      this.service.getPanorama(
        {
          location,
          radius,
          preference: google.maps.StreetViewPreference.NEAREST,
          source: google.maps.StreetViewSource.OUTDOOR,
        },
        (data, status) => {
          if (status === google.maps.StreetViewStatus.OK && data?.location?.pano) {
            this.metaCache.set(data.location.pano, data);
            if (data.imageDate) {
              this.dateCache.set(data.location.pano, data.imageDate.slice(0, 7));
            }
            resolve(data);
          } else {
            resolve(null);
          }
        },
      );
    });
  }

  private fetchPanoById(panoId: string): Promise<google.maps.StreetViewPanoramaData | null> {
    if (!panoId) return Promise.resolve(null);
    const cached = this.metaCache.get(panoId);
    if (cached) return Promise.resolve(cached);

    return new Promise((resolve) => {
      this.service.getPanorama({ pano: panoId }, (data, status) => {
        if (status === google.maps.StreetViewStatus.OK && data?.location?.pano) {
          this.metaCache.set(data.location.pano, data);
          if (data.imageDate) {
            this.dateCache.set(data.location.pano, data.imageDate.slice(0, 7));
          }
          resolve(data);
        } else {
          resolve(null);
        }
      });
    });
  }
}
