import { JOPLIN_BOUNDS, SPAWN_LOCATION, TRAVERSAL_MODES } from './constants';
import { angularDiffDeg, haversineMeters, normalizeHeading } from './geo';
import type { EraMode, GameHudState, LatLngLiteral, TraversalModeId } from './types';

interface PanoTimeEntry {
  pano: string;
  date?: Date;
}

interface RawPanoramaData extends google.maps.StreetViewPanoramaData {
  time?: PanoTimeEntry[];
}

interface ResolvedEraPano {
  pano: string;
  lat: number;
  lng: number;
  dateStr: string;
  isPost2011Fallback: boolean;
  streetName: string;
  links: Array<{ pano: string; heading: number }>;
}

const TARGET_2010_MS = new Date('2010-06-15T00:00:00Z').getTime();
const TORNADO_CUTOFF_MS = new Date('2011-05-22T00:00:00Z').getTime();

function formatYearMonth(raw?: string | Date): string {
  if (!raw) return '----';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getUTCFullYear()}-${String(raw.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (typeof raw === 'string') {
    const m = raw.match(/(\d{4})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}`;
  }
  return '----';
}

function getTimeEntryMs(entry: PanoTimeEntry): number | null {
  if (entry.date instanceof Date && !Number.isNaN(entry.date.getTime())) {
    return entry.date.getTime();
  }
  // Older Google Maps builds sometimes expose date under obfuscated keys (e.g., "Eg" or first Date property)
  for (const v of Object.values(entry as unknown as Record<string, unknown>)) {
    if (v instanceof Date && !Number.isNaN(v.getTime())) {
      return v.getTime();
    }
  }
  return null;
}

function clampToJoplin(pos: LatLngLiteral): LatLngLiteral {
  return {
    lat: Math.max(JOPLIN_BOUNDS.south, Math.min(JOPLIN_BOUNDS.north, pos.lat)),
    lng: Math.max(JOPLIN_BOUNDS.west, Math.min(JOPLIN_BOUNDS.east, pos.lng)),
  };
}

function extractStreetName(data: google.maps.StreetViewPanoramaData | null | undefined): string {
  const desc = data?.location?.shortDescription || data?.location?.description || '';
  if (!desc) return 'Joplin, MO';
  return desc.split(',')[0].trim() || 'Joplin, MO';
}

export interface VehicleVisualFrame {
  steerInput: number;
  accelInput: number;
  forwardSpeed: number;
  isBoosting: boolean;
  isDrifting: boolean;
  isAirborne: boolean;
  jumpOffsetY: number;
  shakeX: number;
  shakeY: number;
  hud: GameHudState;
  movedMeters: number;
}

export interface HyperlapseInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  space: boolean;
}

/**
 * Dual-buffer hyperlapse Google Street View engine:
 * - Zero inverted/cartoon SVG filters (clean crisp real Joplin imagery)
 * - Smooth 60 FPS A/D steering rotating pov.heading continuously
 * - Forward FOV zoom rush + 180ms A/B panorama crossfade on node hops
 * - Pre-fetches next road link ahead of heading (2-hop skip on Rocket Van Boost!)
 * - Queries StreetViewService `time` array for real 2010 (pre-tornado) vs 2026 captures
 */
export class StreetViewHyperlapseEngine {
  private readonly maps: typeof google.maps;
  private readonly svService: google.maps.StreetViewService;
  private readonly layerEls: [HTMLElement, HTMLElement];
  private readonly panoramas: [google.maps.StreetViewPanorama, google.maps.StreetViewPanorama];
  private activeSlot: 0 | 1 = 0;

  private era: EraMode;
  private mode: TraversalModeId;
  private headingDeg: number = SPAWN_LOCATION.heading;
  private currentPos: LatLngLiteral = { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng };
  private currentPanoId = '';
  private currentLinks: Array<{ pano: string; heading: number }> = [];
  private currentDateStr = '----';
  private isPost2011Fallback = false;
  private streetName = 'Main St';

  private forwardSpeed = 0;
  private jumpY = 0;
  private jumpVy = 0;
  private nitro = 100;
  private stepAccum = 0;
  private zoomBoost = 0;
  private zoomSnap = 0;
  private transitioning = false;
  private lastHopDist = 0;

  private prefetchedKey = '';
  private prefetchedData: ResolvedEraPano | null = null;
  private prefetchInFlight = false;
  private eraCache = new Map<string, ResolvedEraPano>();
  private pointerDragging = false;
  private dragLastX = 0;

  private readonly baseZoomByMode: Record<TraversalModeId, number> = {
    walk: 0.9,
    scooter: 0.85,
    bike: 0.82,
    van: 0.72,
  };

  constructor(
    maps: typeof google.maps,
    layerA: HTMLElement,
    layerB: HTMLElement,
    initialEra: EraMode,
    initialMode: TraversalModeId,
    private readonly onJump?: () => void,
  ) {
    this.maps = maps;
    this.svService = new maps.StreetViewService();
    this.layerEls = [layerA, layerB];
    this.era = initialEra;
    this.mode = initialMode;

    const opts: google.maps.StreetViewPanoramaOptions = {
      position: { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng },
      pov: { heading: this.headingDeg, pitch: 1.5 },
      zoom: this.baseZoomByMode[initialMode],
      addressControl: false,
      linksControl: false,
      panControl: false,
      zoomControl: false,
      fullscreenControl: false,
      enableCloseButton: false,
      showRoadLabels: false,
      motionTracking: false,
      motionTrackingControl: false,
      clickToGo: false,
      scrollwheel: false,
      disableDefaultUI: true,
    };

    const pA = new maps.StreetViewPanorama(layerA, opts);
    const pB = new maps.StreetViewPanorama(layerB, opts);
    this.panoramas = [pA, pB];

    this.applySlotVisibility();
    this.attachDragLook(layerA);
    this.attachDragLook(layerB);

    // Initial spawn resolution
    void this.resolveAndShowPosition(this.currentPos, this.headingDeg, true);
  }

  private attachDragLook(el: HTMLElement): void {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pointerDragging = true;
      this.dragLastX = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.pointerDragging) return;
      const dx = e.clientX - this.dragLastX;
      this.dragLastX = e.clientX;
      this.headingDeg = normalizeHeading(this.headingDeg - dx * 0.22);
      this.syncActivePov();
    });
    window.addEventListener('pointerup', () => { this.pointerDragging = false; });
    window.addEventListener('pointercancel', () => { this.pointerDragging = false; });
  }

  private applySlotVisibility(): void {
    const active = this.layerEls[this.activeSlot];
    const standby = this.layerEls[1 - this.activeSlot];
    active.classList.add('sv-active');
    active.classList.remove('sv-standby');
    standby.classList.add('sv-standby');
    standby.classList.remove('sv-active');
  }

  private syncActivePov(): void {
    const baseZoom = this.baseZoomByMode[this.mode];
    const targetZoom = Math.max(0.5, Math.min(2.6, baseZoom + this.zoomBoost - this.zoomSnap));
    this.panoramas[this.activeSlot].setPov({ heading: this.headingDeg, pitch: 1.5 });
    this.panoramas[this.activeSlot].setZoom(targetZoom);
  }

  private async getPanoData(req: google.maps.StreetViewLocationRequest | google.maps.StreetViewPanoRequest): Promise<RawPanoramaData | null> {
    try {
      const res = await this.svService.getPanorama(req);
      return (res?.data as RawPanoramaData) ?? null;
    } catch {
      return null;
    }
  }

  private pickBestEraPanoFromTime(data: RawPanoramaData, era: EraMode): { panoId: string; dateStr: string; isPost2011Fallback: boolean } {
    const fallbackPano = data.location?.pano ?? '';
    const fallbackDate = formatYearMonth(data.imageDate);
    const timeArr = Array.isArray(data.time) ? data.time : [];

    if (timeArr.length === 0) {
      const fbMs = fallbackDate !== '----' ? new Date(`${fallbackDate}-01T00:00:00Z`).getTime() : NaN;
      const post2011 = era === '2010' && !Number.isNaN(fbMs) && fbMs >= TORNADO_CUTOFF_MS;
      return { panoId: fallbackPano, dateStr: fallbackDate, isPost2011Fallback: post2011 };
    }

    if (era === '2026') {
      // Pick newest available capture
      let best: PanoTimeEntry | null = null;
      let bestMs = -Infinity;
      for (const entry of timeArr) {
        if (!entry?.pano) continue;
        const ms = getTimeEntryMs(entry);
        if (ms !== null && ms >= bestMs) {
          bestMs = ms;
          best = entry;
        }
      }
      if (best) {
        const dStr = bestMs > -Infinity ? formatYearMonth(new Date(bestMs)) : fallbackDate;
        return { panoId: best.pano, dateStr: dStr, isPost2011Fallback: false };
      }
      return { panoId: fallbackPano, dateStr: fallbackDate, isPost2011Fallback: false };
    }

    // Era 2010: prioritize pre-May 22, 2011 closest to 2010-06!
    let bestPre: PanoTimeEntry | null = null;
    let bestPreDelta = Infinity;
    let bestPreMs = 0;

    let bestAny: PanoTimeEntry | null = null;
    let bestAnyMs = Infinity;

    for (const entry of timeArr) {
      if (!entry?.pano) continue;
      const ms = getTimeEntryMs(entry);
      if (ms === null) continue;
      if (ms < TORNADO_CUTOFF_MS) {
        const delta = Math.abs(ms - TARGET_2010_MS);
        if (delta < bestPreDelta) {
          bestPreDelta = delta;
          bestPre = entry;
          bestPreMs = ms;
        }
      }
      if (ms < bestAnyMs) {
        bestAnyMs = ms;
        bestAny = entry;
      }
    }

    if (bestPre) {
      return {
        panoId: bestPre.pano,
        dateStr: formatYearMonth(new Date(bestPreMs)),
        isPost2011Fallback: false,
      };
    }
    if (bestAny) {
      return {
        panoId: bestAny.pano,
        dateStr: formatYearMonth(new Date(bestAnyMs)),
        isPost2011Fallback: bestAnyMs >= TORNADO_CUTOFF_MS,
      };
    }
    return { panoId: fallbackPano, dateStr: fallbackDate, isPost2011Fallback: false };
  }

  private async resolveByPanoId(panoId: string, era: EraMode): Promise<ResolvedEraPano | null> {
    const cacheKey = `${era}:${panoId}`;
    const cached = this.eraCache.get(cacheKey);
    if (cached) return cached;

    const baseData = await this.getPanoData({ pano: panoId });
    if (!baseData?.location?.latLng) return null;

    const pick = this.pickBestEraPanoFromTime(baseData, era);
    let chosenData: RawPanoramaData = baseData;
    if (pick.panoId && pick.panoId !== baseData.location.pano) {
      const histData = await this.getPanoData({ pano: pick.panoId });
      if (histData?.location?.latLng) chosenData = histData;
    }

    const ll = chosenData.location!.latLng!;
    const links = (chosenData.links ?? [])
      .filter((l): l is google.maps.StreetViewLink & { pano: string; heading: number } => Boolean(l?.pano && typeof l.heading === 'number'))
      .map((l) => ({ pano: l.pano, heading: l.heading }));

    const resolved: ResolvedEraPano = {
      pano: chosenData.location?.pano || pick.panoId || panoId,
      lat: ll.lat(),
      lng: ll.lng(),
      dateStr: formatYearMonth(chosenData.imageDate) !== '----' ? formatYearMonth(chosenData.imageDate) : pick.dateStr,
      isPost2011Fallback: pick.isPost2011Fallback,
      streetName: extractStreetName(chosenData),
      links,
    };

    if (this.eraCache.size > 400) {
      const firstKey = this.eraCache.keys().next().value;
      if (firstKey) this.eraCache.delete(firstKey);
    }
    this.eraCache.set(cacheKey, resolved);
    return resolved;
  }

  private async resolveAndShowPosition(pos: LatLngLiteral, headingDeg?: number, instant = false): Promise<void> {
    const clamped = clampToJoplin(pos);
    const nearData = await this.getPanoData({
      location: clamped,
      radius: 110,
      preference: this.maps.StreetViewPreference.NEAREST,
      source: this.maps.StreetViewSource.OUTDOOR,
    });
    if (!nearData?.location?.pano) return;

    const resolved = await this.resolveByPanoId(nearData.location.pano, this.era);
    if (!resolved) return;

    if (typeof headingDeg === 'number') this.headingDeg = normalizeHeading(headingDeg);
    this.commitPanorama(resolved, instant);
  }

  private pickBestLink(links: Array<{ pano: string; heading: number }>, targetHeading: number): { pano: string; heading: number } | null {
    if (links.length === 0) return null;
    let best = links[0];
    let bestDiff = angularDiffDeg(best.heading, targetHeading);
    for (const l of links) {
      const d = angularDiffDeg(l.heading, targetHeading);
      if (d < bestDiff) {
        bestDiff = d;
        best = l;
      }
    }
    return bestDiff <= 98 ? best : null;
  }

  private async prefetchAhead(headingDeg: number, skipTwo: boolean): Promise<void> {
    const link1 = this.pickBestLink(this.currentLinks, headingDeg);
    if (!link1) {
      this.prefetchedKey = '';
      this.prefetchedData = null;
      return;
    }
    const key = `${this.era}:${link1.pano}:${skipTwo ? 2 : 1}`;
    if (this.prefetchedKey === key && this.prefetchedData) return;
    if (this.prefetchInFlight) return;

    this.prefetchInFlight = true;
    try {
      let next = await this.resolveByPanoId(link1.pano, this.era);
      if (next && skipTwo) {
        const link2 = this.pickBestLink(next.links, headingDeg);
        if (link2 && link2.pano !== this.currentPanoId) {
          const hop2 = await this.resolveByPanoId(link2.pano, this.era);
          if (hop2) next = hop2;
        }
      }
      if (next) {
        this.prefetchedKey = key;
        this.prefetchedData = next;
        // Pre-warm standby Street View panorama in the background so swap is instant!
        const standby = this.panoramas[1 - this.activeSlot];
        standby.setPov({ heading: this.headingDeg, pitch: 1.5 });
        standby.setZoom(this.baseZoomByMode[this.mode]);
        standby.setPano(next.pano);
      }
    } finally {
      this.prefetchInFlight = false;
    }
  }

  private commitPanorama(resolved: ResolvedEraPano, instant = false): void {
    const prevPos = { ...this.currentPos };
    const dist = this.currentPanoId ? haversineMeters(prevPos, { lat: resolved.lat, lng: resolved.lng }) : 0;
    this.lastHopDist = dist < 240 ? dist : 0;

    this.currentPanoId = resolved.pano;
    this.currentPos = { lat: resolved.lat, lng: resolved.lng };
    this.currentLinks = resolved.links;
    this.currentDateStr = resolved.dateStr;
    this.isPost2011Fallback = resolved.isPost2011Fallback;
    this.streetName = resolved.streetName;
    this.prefetchedKey = '';
    this.prefetchedData = null;

    if (instant) {
      const slot = this.panoramas[this.activeSlot];
      slot.setPov({ heading: this.headingDeg, pitch: 1.5 });
      slot.setZoom(this.baseZoomByMode[this.mode]);
      slot.setPano(resolved.pano);
      this.zoomSnap = 0;
      void this.prefetchAhead(this.headingDeg, false);
      return;
    }

    // Smooth dual-buffer A/B crossfade: wait briefly for standby pano tiles to settle
    // BEFORE swapping layers so fast boosting never flashes blank grey!
    const nextSlot: 0 | 1 = this.activeSlot === 0 ? 1 : 0;
    const nextPano = this.panoramas[nextSlot];
    const alreadyWarmed = nextPano.getPano() === resolved.pano;
    nextPano.setPov({ heading: this.headingDeg, pitch: 1.5 });
    nextPano.setZoom(this.baseZoomByMode[this.mode]);
    if (!alreadyWarmed) {
      nextPano.setPano(resolved.pano);
    }

    this.transitioning = true;
    const performSwap = (): void => {
      this.activeSlot = nextSlot;
      this.zoomSnap = 0.24; // crisp forward snap settle after crossfade
      this.applySlotVisibility();
      window.setTimeout(() => {
        this.transitioning = false;
        void this.prefetchAhead(this.headingDeg, false);
      }, 190);
    };

    if (alreadyWarmed) {
      performSwap();
    } else {
      window.setTimeout(performSwap, 180);
    }
  }

  private async advanceStep(reverse: boolean, skipTwo: boolean): Promise<void> {
    if (this.transitioning || this.currentLinks.length === 0) return;
    const desiredHeading = reverse ? normalizeHeading(this.headingDeg + 180) : this.headingDeg;
    const link1 = this.pickBestLink(this.currentLinks, desiredHeading);
    if (!link1) return;

    this.transitioning = true;
    try {
      const key = `${this.era}:${link1.pano}:${skipTwo ? 2 : 1}`;
      let next: ResolvedEraPano | null =
        !reverse && this.prefetchedKey === key && this.prefetchedData ? this.prefetchedData : null;

      if (!next) {
        next = await this.resolveByPanoId(link1.pano, this.era);
        if (next && skipTwo && !reverse) {
          const link2 = this.pickBestLink(next.links, desiredHeading);
          if (link2 && link2.pano !== this.currentPanoId) {
            const hop2 = await this.resolveByPanoId(link2.pano, this.era);
            if (hop2) next = hop2;
          }
        }
      }

      if (next && next.pano !== this.currentPanoId) {
        this.transitioning = false;
        this.commitPanorama(next, false);
        return;
      }
    } finally {
      if (this.transitioning) this.transitioning = false;
    }
  }

  public setEra(era: EraMode): void {
    if (this.era === era) return;
    this.era = era;
    this.prefetchedKey = '';
    this.prefetchedData = null;
    if (this.currentPanoId) {
      void this.resolveByPanoId(this.currentPanoId, era).then((res) => {
        if (res) this.commitPanorama(res, false);
        else void this.resolveAndShowPosition(this.currentPos, this.headingDeg, false);
      });
    } else {
      void this.resolveAndShowPosition(this.currentPos, this.headingDeg, true);
    }
  }

  public setMode(mode: TraversalModeId): void {
    this.mode = mode;
    this.syncActivePov();
  }

  public teleportTo(lat: number, lng: number, headingDeg?: number): void {
    this.forwardSpeed = 0;
    this.jumpY = 0;
    this.jumpVy = 0;
    this.zoomBoost = 0;
    this.stepAccum = 0;
    void this.resolveAndShowPosition({ lat, lng }, headingDeg, true);
  }

  public step(dtSec: number, input: HyperlapseInput): VehicleVisualFrame {
    const cfg = TRAVERSAL_MODES[this.mode];

    // Nitro recharge/drain for Rocket Van
    const wantsBoost = this.mode === 'van' && input.boost;
    const isVanBoost = wantsBoost && this.nitro > 2;
    if (isVanBoost) this.nitro = Math.max(0, this.nitro - dtSec * 25);
    else this.nitro = Math.min(100, this.nitro + dtSec * 19);
    const isBoosting = this.mode === 'van' ? isVanBoost : input.boost && input.forward;

    // Continuous 60 FPS A/D steering rotating Street View heading smoothly!
    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const degTurnRate = (cfg.turnRate * 180) / Math.PI;
    const turnScale = this.mode === 'walk' ? 0.58 : this.mode === 'van' ? 0.55 : 0.62;
    if (steerInput !== 0) {
      this.headingDeg = normalizeHeading(this.headingDeg + steerInput * degTurnRate * turnScale * dtSec);
    }

    // Smooth virtual arcade velocity for vehicle lean, wheel spin, speedometer & hyperlapse cadence
    const accelInput = (input.forward || isVanBoost ? 1 : 0) - (input.backward ? 1 : 0);
    const topSpeed = isBoosting ? cfg.boostMaxSpeed : cfg.maxSpeed;
    if (input.forward || isVanBoost) {
      this.forwardSpeed = Math.min(topSpeed, this.forwardSpeed + cfg.acceleration * (isVanBoost ? 1.85 : 1) * dtSec);
    } else if (input.backward) {
      if (this.forwardSpeed > 1) this.forwardSpeed = Math.max(0, this.forwardSpeed - cfg.acceleration * 2.1 * dtSec);
      else this.forwardSpeed = Math.max(-cfg.reverseSpeed, this.forwardSpeed - cfg.acceleration * 0.9 * dtSec);
    } else {
      const drag = cfg.deceleration * dtSec;
      if (Math.abs(this.forwardSpeed) <= drag) this.forwardSpeed = 0;
      else this.forwardSpeed -= Math.sign(this.forwardSpeed) * drag;
    }

    // Jump hop for Walk / Scooter / Bike
    const wasAirborne = this.jumpY > 0.08;
    if (input.space && !wasAirborne && cfg.jumpVelocity > 0) {
      this.jumpVy = cfg.jumpVelocity;
      this.onJump?.();
    }
    this.jumpVy -= 24 * dtSec;
    this.jumpY += this.jumpVy * dtSec;
    if (this.jumpY <= 0) {
      this.jumpY = 0;
      this.jumpVy = 0;
    }

    // Smooth forward FOV zoom rush while holding W/Up (or Shift Boost!)
    const speedRatio = Math.min(1, Math.abs(this.forwardSpeed) / Math.max(1, cfg.boostMaxSpeed));
    const targetZoomBoost = input.forward || isVanBoost ? speedRatio * (isVanBoost ? 1.15 : 0.65) : 0;
    this.zoomBoost += (targetZoomBoost - this.zoomBoost) * Math.min(1, dtSec * 4.5);
    this.zoomSnap *= Math.max(0, 1 - dtSec * 7.5);
    this.syncActivePov();

    // Trigger hyperlapse hops ahead on Street View proportional to vehicle speed
    const isMoving = Math.abs(this.forwardSpeed) > 0.8;
    if (isMoving) {
      const hopInterval =
        this.mode === 'van'
          ? isVanBoost ? 0.28 : 0.42
          : this.mode === 'bike' ? 0.56 : this.mode === 'scooter' ? 0.72 : 0.98;
      this.stepAccum += dtSec * (0.45 + speedRatio * 0.85);
      if (this.stepAccum >= hopInterval) {
        this.stepAccum = 0;
        void this.advanceStep(this.forwardSpeed < -0.5, isVanBoost);
      } else if (!this.transitioning && !this.prefetchedData && this.forwardSpeed > 0.5) {
        void this.prefetchAhead(this.headingDeg, isVanBoost);
      }
    } else {
      this.stepAccum = 0;
    }

    const isDrifting = this.mode === 'van' && input.space && Math.abs(this.forwardSpeed) > 12;
    const movedMeters = this.lastHopDist;
    this.lastHopDist = 0;

    return {
      steerInput,
      accelInput,
      forwardSpeed: this.forwardSpeed,
      isBoosting: isVanBoost,
      isDrifting,
      isAirborne: this.jumpY > 0.08,
      jumpOffsetY: this.jumpY * 0.14,
      shakeX: isVanBoost ? (Math.random() - 0.5) * 0.045 : 0,
      shakeY: isVanBoost ? (Math.random() - 0.5) * 0.032 : 0,
      movedMeters,
      hud: {
        lat: this.currentPos.lat,
        lng: this.currentPos.lng,
        headingDeg: this.headingDeg,
        speedMph: Math.abs(this.forwardSpeed) * 2.23694,
        isMoving,
        isBoosting: isVanBoost,
        isDrifting,
        isAirborne: this.jumpY > 0.08,
        isSlowMo: false,
        nitro: this.nitro,
        streetName: this.streetName,
        captureDate: this.currentDateStr,
        isPost2011Fallback: this.isPost2011Fallback,
        osmLoaded: false,
      },
    };
  }
}
