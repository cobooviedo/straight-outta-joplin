import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { buildFacadeImageData, buildRoofImageData, FACADE_SPECS } from './buildingTextures';
import { JOPLIN_BOUNDS, LANDMARKS, SPAWN_LOCATION, TRAVERSAL_MODES } from './constants';
import { clampToJoplinBounds, normalizeHeading, toRadians } from './geo';
import type { EraMode, MapHudState, MapStyleMode, TraversalModeId } from './types';

// Wire MapLibre GL JS v6 worker URL explicitly for Vite + GitHub Pages subpath builds
const resolvedWorkerUrl = new URL(maplibreWorkerUrl, window.location.href).href;
maplibregl.setWorkerUrl(resolvedWorkerUrl);

export interface InputSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  space: boolean;
}

const METERS_PER_DEG_LAT = 111320;
const COS_ORIGIN = Math.cos(toRadians(SPAWN_LOCATION.lat));
const METERS_PER_DEG_LNG = METERS_PER_DEG_LAT * COS_ORIGIN;

/**
 * Tilted 60 FPS 3D arcade map engine powered by MapLibre GL JS + OpenFreeMap Liberty
 * (100% free, zero API keys, zero Overpass timeouts!).
 */
export class JoplinMapEngine {
  private readonly map: maplibregl.Map;
  private styleLoaded = false;

  private lat: number = SPAWN_LOCATION.lat;
  private lng: number = SPAWN_LOCATION.lng;
  private headingDeg: number = SPAWN_LOCATION.heading;
  private vx = 0; // m/s East
  private vz = 0; // m/s South (+Z = South)
  private jumpY = 0;
  private jumpVy = 0;
  private nitro = 100;
  private steerVisual = 0;
  private slipAngleDeg = 0;
  private currentZoom = TRAVERSAL_MODES.van.baseZoom;
  private streetName = 'Main St';
  private streetQueryTimer = 0;
  private lastBuildingHashLat = 0;
  private lastBuildingHashLng = 0;
  private buildingHashInitialized = false;

  private mode: TraversalModeId;
  private era: EraMode;
  private mapStyle: MapStyleMode;
  private readonly onReady?: () => void;

  constructor(
    container: HTMLElement,
    initialEra: EraMode,
    initialMapStyle: MapStyleMode,
    initialMode: TraversalModeId,
    onReady?: () => void,
  ) {
    this.era = initialEra;
    this.mapStyle = initialMapStyle;
    this.mode = initialMode;
    this.onReady = onReady;
    this.currentZoom = TRAVERSAL_MODES[initialMode].baseZoom;

    this.map = new maplibregl.Map({
      container,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [this.lng, this.lat],
      zoom: this.currentZoom,
      pitch: TRAVERSAL_MODES[initialMode].pitch,
      maxPitch: 85,
      maxZoom: 22,
      bearing: this.headingDeg,
      maxBounds: [
        [JOPLIN_BOUNDS.west - 0.015, JOPLIN_BOUNDS.south - 0.015],
        [JOPLIN_BOUNDS.east + 0.015, JOPLIN_BOUNDS.north + 0.015],
      ],
      interactive: false, // Driven directly by our 60 FPS arcade physics!
      attributionControl: { compact: true },
      fadeDuration: 0,
    });

    this.map.on('error', (ev) => {
      console.error('[MapLibre error]', ev.error ?? ev);
    });

    this.map.on('load', () => {
      this.styleLoaded = true;
      this.map.resize();
      this.applyArcadeMapStyling();
      this.applySkyAtmosphere();
      this.applyMapStyleMode();
      this.updateEraMarkers();
      this.refreshVariedBuildings(true);
      this.onReady?.();
    });

    this.map.on('idle', () => {
      if (!this.buildingHashInitialized) {
        this.refreshVariedBuildings(false);
      }
    });
  }

  private applyArcadeMapStyling(): void {
    const style = this.map.getStyle();
    if (!style?.layers) return;

    // 0. Register procedural realistic brick/limestone/concrete window facade patterns + roof gravel texture
    for (const spec of FACADE_SPECS) {
      if (!this.map.hasImage(spec.id)) {
        this.map.addImage(spec.id, buildFacadeImageData(spec));
      }
    }
    if (!this.map.hasImage('roof-gravel')) {
      this.map.addImage('roof-gravel', buildRoofImageData());
    }

    // 1. Insert Esri World Imagery raster source underneath buildings & labels for SAT + 3D
    if (!this.map.getSource('esri-satellite')) {
      this.map.addSource('esri-satellite', {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Esri',
      });
    }

    // Place satellite right above background / landuse but BELOW roads/extruded buildings/labels
    const firstExtrusionOrRoad = style.layers.find(
      (l: maplibregl.LayerSpecification) => l.type === 'fill-extrusion' || l.id.includes('highway') || l.id.includes('road'),
    );
    if (!this.map.getLayer('esri-satellite-layer')) {
      this.map.addLayer(
        {
          id: 'esri-satellite-layer',
          type: 'raster',
          source: 'esri-satellite',
          layout: {
            visibility: this.mapStyle === 'satellite' ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': 1,
            'raster-saturation': 0.16,
            'raster-contrast': 0.14,
          },
        },
        firstExtrusionOrRoad?.id,
      );
    }

    // 2. Restyle OpenFreeMap Liberty into a crisp GTA: Chinatown Wars / Micro Machines cartoon palette!
    for (const layer of style.layers) {
      const id = layer.id.toLowerCase();

      if (layer.type === 'background') {
        this.safePaint(layer.id, 'background-color', '#e9edd8');
      }

      if (layer.type === 'fill') {
        if (id.includes('park') || id.includes('grass') || id.includes('wood') || id.includes('forest')) {
          this.safePaint(layer.id, 'fill-color', '#47b84f');
          this.safePaint(layer.id, 'fill-opacity', 0.9);
        } else if (id.includes('water')) {
          this.safePaint(layer.id, 'fill-color', '#00b4d8');
        } else if (id.includes('commercial') || id.includes('retail')) {
          this.safePaint(layer.id, 'fill-color', '#ffe2cc');
        } else if (id.includes('residential')) {
          this.safePaint(layer.id, 'fill-color', '#f4ebd9');
        }
      }

      if (layer.type === 'line') {
        // Wide readable street-level asphalt
        if (id.includes('motorway') || id.includes('trunk') || id.includes('primary')) {
          if (id.includes('casing')) {
            this.safePaint(layer.id, 'line-color', '#181c24');
          } else {
            this.safePaint(layer.id, 'line-color', '#3a404d');
            this.safePaint(layer.id, 'line-width', 18);
          }
        } else if (id.includes('secondary') || id.includes('tertiary')) {
          if (id.includes('casing')) {
            this.safePaint(layer.id, 'line-color', '#1e2430');
          } else {
            this.safePaint(layer.id, 'line-color', '#4c5363');
            this.safePaint(layer.id, 'line-width', 13);
          }
        } else if (id.includes('street') || id.includes('road') || id.includes('minor')) {
          if (id.includes('casing')) {
            this.safePaint(layer.id, 'line-color', '#2d3340');
          } else {
            this.safePaint(layer.id, 'line-color', '#687082');
          }
        } else if (id.includes('waterway')) {
          this.safePaint(layer.id, 'line-color', '#0096c7');
        }
      }

      // Tall realistic Joplin 3D buildings with varied brick/limestone/concrete window facades!
      if (layer.type === 'fill-extrusion') {
        this.safePaint(layer.id, 'fill-extrusion-pattern', [
          'step',
          ['coalesce', ['get', 'render_height'], 5],
          'facade-brick-red',
          5.1, 'facade-sandstone',
          6.5, 'facade-limestone',
          8.5, 'facade-dark-brick',
          11, 'facade-concrete',
          16, 'facade-stucco',
        ]);
        this.safePaint(layer.id, 'fill-extrusion-opacity', 1);
        this.safePaint(layer.id, 'fill-extrusion-height', [
          '*',
          1.35,
          ['max', 6, ['coalesce', ['get', 'render_height'], 8]],
        ]);
        this.safePaint(layer.id, 'fill-extrusion-vertical-gradient', true);
      }

      // Hide cluttering POI icons, repeating highway shields, and ALL city/town labels & dots at street level!
      if (layer.type === 'symbol') {
        if (
          id.startsWith('poi_') ||
          id.includes('poi') ||
          id.includes('highway_shield') ||
          id.includes('road_shield') ||
          id.includes('shield') ||
          id.startsWith('label_city') ||
          id.startsWith('label_town') ||
          id.startsWith('label_village') ||
          id.startsWith('label_other') ||
          id.startsWith('label_state') ||
          id.startsWith('place_city') ||
          id.includes('place_city') ||
          id.includes('label_city')
        ) {
          try {
            this.map.setLayoutProperty(layer.id, 'visibility', 'none');
          } catch {
            // ignore
          }
        } else if (id.includes('road') || id.includes('highway') || id.includes('street')) {
          this.safePaint(layer.id, 'text-halo-color', '#0a0c14');
          this.safePaint(layer.id, 'text-halo-width', 2.4);
          this.safePaint(layer.id, 'text-color', '#ffffff');
        }
      }
    }

    // Add 3D extruded buildings explicitly if Liberty style didn't include one at our zoom
    const hasExtrusion = style.layers.some((l: maplibregl.LayerSpecification) => l.type === 'fill-extrusion');
    if (!hasExtrusion && this.map.getSource('openmaptiles')) {
      const firstSymbol = style.layers.find((l: maplibregl.LayerSpecification) => l.type === 'symbol');
      this.map.addLayer(
        {
          id: 'joplin-3d-buildings',
          type: 'fill-extrusion',
          source: 'openmaptiles',
          'source-layer': 'building',
          minzoom: 14,
          paint: {
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], 8],
              0, '#f4a261',
              8, '#e76f51',
              16, '#ff006e',
              28, '#8338ec',
            ],
            'fill-extrusion-height': ['max', 6, ['coalesce', ['get', 'render_height'], 8]],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.9,
          },
        },
        firstSymbol?.id,
      );
    }

    // Deterministic per-building GeoJSON layer so adjacent 1-story Joplin buildings
    // truly mix all 6 architectural facades (even when OpenMapTiles lacks feature IDs!).
    const firstRoadLabel = style.layers.find((l: maplibregl.LayerSpecification) => l.type === 'symbol');
    if (!this.map.getSource('joplin-varied-buildings')) {
      this.map.addSource('joplin-varied-buildings', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!this.map.getLayer('joplin-varied-3d-walls')) {
      this.map.addLayer(
        {
          id: 'joplin-varied-3d-walls',
          type: 'fill-extrusion',
          source: 'joplin-varied-buildings',
          paint: {
            'fill-extrusion-pattern': [
              'match',
              ['get', 'facade'],
              0, 'facade-brick-red',
              1, 'facade-sandstone',
              2, 'facade-limestone',
              3, 'facade-dark-brick',
              4, 'facade-concrete',
              'facade-stucco',
            ],
            'fill-extrusion-height': ['get', 'h'],
            'fill-extrusion-base': ['get', 'b'],
            'fill-extrusion-opacity': 1,
            'fill-extrusion-vertical-gradient': true,
          },
        },
        firstRoadLabel?.id,
      );
    }
    if (!this.map.getLayer('joplin-varied-3d-roofs')) {
      this.map.addLayer(
        {
          id: 'joplin-varied-3d-roofs',
          type: 'fill-extrusion',
          source: 'joplin-varied-buildings',
          paint: {
            'fill-extrusion-pattern': 'roof-gravel',
            'fill-extrusion-base': ['get', 'h'],
            'fill-extrusion-height': ['+', ['get', 'h'], 0.55],
            'fill-extrusion-opacity': 1,
          },
        },
        firstRoadLabel?.id,
      );
    }

    // Add Joplin Era Highlight Markers (2010 pre-tornado corridor vs 2026 memorial/mural!)
    if (!this.map.getSource('era-markers')) {
      this.map.addSource('era-markers', {
        type: 'geojson',
        data: this.buildEraMarkersGeoJson(),
      });
    }
    if (!this.map.getLayer('era-markers-circle')) {
      this.map.addLayer({
        id: 'era-markers-circle',
        type: 'circle',
        source: 'era-markers',
        paint: {
          'circle-radius': ['coalesce', ['get', 'radius'], 12],
          'circle-color': ['coalesce', ['get', 'color'], '#ffbe0b'],
          'circle-stroke-color': '#0a0c14',
          'circle-stroke-width': 3,
          'circle-opacity': 0.9,
        },
      });
    }
    if (!this.map.getLayer('era-markers-label')) {
      this.map.addLayer({
        id: 'era-markers-label',
        type: 'symbol',
        source: 'era-markers',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 12,
          'text-offset': [0, -1.8],
          'text-anchor': 'bottom',
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#0a0c14',
          'text-halo-width': 2.5,
        },
      });
    }

    // Landmark pins always visible in-world (excluding downtown-main dot right under spawn bumper!)
    if (!this.map.getSource('joplin-landmarks')) {
      this.map.addSource('joplin-landmarks', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: LANDMARKS.filter((lm) => lm.id !== 'downtown-main').map((lm) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [lm.lng, lm.lat] },
            properties: { label: lm.shortName, color: lm.color },
          })),
        },
      });
    }
    if (!this.map.getLayer('joplin-landmarks-ring')) {
      this.map.addLayer({
        id: 'joplin-landmarks-ring',
        type: 'circle',
        source: 'joplin-landmarks',
        paint: {
          'circle-radius': 8,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      });
    }
  }

  private buildEraMarkersGeoJson(): GeoJSON.FeatureCollection {
    if (this.era === '2010') {
      return {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-94.5256, 37.0642] },
            properties: { label: '2010: Pre-Tornado Cunningham Park', color: '#fb5607', radius: 14 },
          },
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-94.531, 37.0685] },
            properties: { label: '2010: Historic 20th St Corridor', color: '#ffbe0b', radius: 11 },
          },
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-94.5133, 37.0826] },
            properties: { label: '2010: 7th & Main Classic Block', color: '#ffbe0b', radius: 10 },
          },
        ],
      };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-94.5256, 37.0642] },
          properties: { label: '2026: Butterfly Memorial Plaza', color: '#00f5d4', radius: 14 },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-94.5133, 37.0826] },
          properties: { label: '2026: Route 66 Mural Park', color: '#ff006e', radius: 12 },
        },
      ],
    };
  }

  private updateEraMarkers(): void {
    const src = this.map.getSource('era-markers') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(this.buildEraMarkersGeoJson());
    }
  }

  private safePaint(layerId: string, prop: string, value: unknown): void {
    if (!this.map.getLayer(layerId)) return;
    try {
      this.map.setPaintProperty(layerId, prop as never, value as never);
    } catch {
      // Layer property not applicable for this style layer.
    }
  }

  private applyMapStyleMode(): void {
    if (!this.styleLoaded) return;
    if (this.map.getLayer('esri-satellite-layer')) {
      this.map.setLayoutProperty(
        'esri-satellite-layer',
        'visibility',
        this.mapStyle === 'satellite' ? 'visible' : 'none',
      );
    }
  }

  private applySkyAtmosphere(): void {
    if (!this.styleLoaded) return;
    try {
      if (this.era === '2010') {
        // Warm golden-afternoon sky & dusty horizon haze
        this.map.setSky({
          'sky-color': '#4d7cb8',
          'horizon-color': '#f5cb8c',
          'fog-color': '#e8cca0',
          'sky-horizon-blend': 0.55,
          'horizon-fog-blend': 0.8,
          'fog-ground-blend': 0.82,
          'atmosphere-blend': 0.9,
        });
      } else {
        // Crisp sunny Joplin daylight blue sky & clean atmospheric fog
        this.map.setSky({
          'sky-color': '#2577dc',
          'horizon-color': '#b7e2ff',
          'fog-color': '#cfe8f8',
          'sky-horizon-blend': 0.52,
          'horizon-fog-blend': 0.82,
          'fog-ground-blend': 0.84,
          'atmosphere-blend': 0.9,
        });
      }
    } catch {
      // Fallback safely if sky API unavailable on older GL drivers.
    }
  }

  /**
   * Samples loaded OpenMapTiles building footprints and assigns each real building a
   * deterministic spatial hash (0..5) from its (lng, lat) coordinates so adjacent 1-story
   * Joplin buildings display a natural mix of brick, sandstone, limestone, dark brick,
   * concrete, and stucco facades.
   */
  private refreshVariedBuildings(force: boolean): void {
    if (!this.styleLoaded) return;
    if (!force && Math.hypot(this.lat - this.lastBuildingHashLat, this.lng - this.lastBuildingHashLng) < 0.0011) {
      return;
    }

    const src = this.map.getSource('joplin-varied-buildings') as maplibregl.GeoJSONSource | undefined;
    if (!src || !this.map.getSource('openmaptiles')) return;

    let raw: maplibregl.GeoJSONFeature[] = [];
    try {
      raw = this.map.querySourceFeatures('openmaptiles', {
        sourceLayer: 'building',
        filter: ['!', ['has', 'hide_3d']],
      });
    } catch {
      return;
    }

    if (raw.length === 0) return;

    const seen = new Set<string>();
    const out: GeoJSON.Feature[] = [];

    for (const f of raw) {
      if (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon') continue;
      const firstRing =
        f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0]?.[0];
      if (!firstRing || firstRing.length < 3) continue;

      let sumLng = 0;
      let sumLat = 0;
      for (const pt of firstRing) {
        sumLng += pt[0];
        sumLat += pt[1];
      }
      const cLng = sumLng / firstRing.length;
      const cLat = sumLat / firstRing.length;

      // Skip buildings far outside current driving area for crisp 60 FPS
      if (Math.abs(cLng - this.lng) > 0.018 || Math.abs(cLat - this.lat) > 0.018) continue;

      const dedupeKey = `${cLng.toFixed(5)},${cLat.toFixed(5)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const rawH = Number(f.properties?.render_height ?? 6);
      const rawB = Number(f.properties?.render_min_height ?? 0);
      const h = Math.max(6, Number.isFinite(rawH) ? rawH : 6) * 1.35 + 0.04;
      const b = (Number.isFinite(rawB) ? rawB : 0) * 1.35;

      // Deterministic spatial hash across all 6 realistic architectural facades
      const hash = Math.abs(Math.floor(Math.sin(cLng * 12713.3 + cLat * 31179.7) * 43758.5453));
      const facade = hash % 6;

      out.push({
        type: 'Feature',
        geometry: f.geometry,
        properties: { facade, h, b },
      });
    }

    if (out.length > 0) {
      src.setData({ type: 'FeatureCollection', features: out });
      // Hide uniform base extrusion so zero z-fighting occurs
      if (this.map.getLayer('building-3d')) {
        try {
          this.map.setLayoutProperty('building-3d', 'visibility', 'none');
        } catch {
          // ignore
        }
      }
      this.buildingHashInitialized = true;
      this.lastBuildingHashLat = this.lat;
      this.lastBuildingHashLng = this.lng;
    }
  }

  public setEra(era: EraMode): void {
    if (this.era === era) return;
    this.era = era;
    if (this.styleLoaded) {
      this.applySkyAtmosphere();
      this.updateEraMarkers();
    }
  }

  public setMapStyle(style: MapStyleMode): void {
    if (this.mapStyle === style) return;
    this.mapStyle = style;
    this.applyMapStyleMode();
  }

  public setMode(mode: TraversalModeId): void {
    this.mode = mode;
  }

  public teleportTo(lat: number, lng: number, headingDeg?: number): void {
    const c = clampToJoplinBounds({ lat, lng });
    this.lat = c.lat;
    this.lng = c.lng;
    this.vx = 0;
    this.vz = 0;
    this.jumpY = 0;
    this.jumpVy = 0;
    if (typeof headingDeg === 'number') {
      this.headingDeg = normalizeHeading(headingDeg);
    }
    this.map.jumpTo({
      center: [this.lng, this.lat],
      bearing: this.headingDeg,
      zoom: TRAVERSAL_MODES[this.mode].baseZoom,
      pitch: TRAVERSAL_MODES[this.mode].pitch,
      padding: { top: Math.round(window.innerHeight * 0.42), bottom: 0, left: 0, right: 0 },
    });
    this.refreshVariedBuildings(true);
  }

  public step(dtSec: number, input: InputSnapshot): { hud: MapHudState; movedMeters: number; jumped: boolean } {
    const cfg = TRAVERSAL_MODES[this.mode];

    // Nitro bar drain / recharge
    const wantsBoost = this.mode === 'van' && input.boost;
    const isVanBoost = wantsBoost && this.nitro > 2;
    if (isVanBoost) {
      this.nitro = Math.max(0, this.nitro - dtSec * 28);
    } else {
      this.nitro = Math.min(100, this.nitro + dtSec * 19);
    }
    const isBoosting = this.mode === 'van' ? isVanBoost : input.boost && input.forward;

    const hRad = toRadians(this.headingDeg);
    const fwdX = Math.sin(hRad);
    const fwdZ = -Math.cos(hRad);
    const rightX = Math.cos(hRad);
    const rightZ = Math.sin(hRad);

    let forwardSpeed = this.vx * fwdX + this.vz * fwdZ;
    let lateralSpeed = this.vx * rightX + this.vz * rightZ;

    // Arcade steering
    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.steerVisual += (steerInput - this.steerVisual) * Math.min(1, dtSec * 12);

    const speedTurnFactor =
      this.mode === 'walk'
        ? 1.0
        : Math.min(1.0, Math.abs(forwardSpeed) / 3.5 + 0.28) * (forwardSpeed < -0.5 ? -1 : 1);
    const driftTurnMul = this.mode === 'van' && input.space ? 1.5 : 1.0;
    this.headingDeg = normalizeHeading(
      this.headingDeg + steerInput * cfg.turnRate * speedTurnFactor * driftTurnMul * dtSec,
    );

    // Throttle / Brake / Reverse
    const topSpeed = isBoosting ? cfg.boostMaxSpeed : cfg.maxSpeed;
    if (input.forward || isVanBoost) {
      const accelMul = isVanBoost ? 1.95 : 1.0;
      forwardSpeed = Math.min(topSpeed, forwardSpeed + cfg.acceleration * accelMul * dtSec);
    } else if (input.backward) {
      if (forwardSpeed > 1) forwardSpeed = Math.max(0, forwardSpeed - cfg.acceleration * 2.0 * dtSec);
      else forwardSpeed = Math.max(-cfg.reverseSpeed, forwardSpeed - cfg.acceleration * 0.9 * dtSec);
    } else {
      const drag = cfg.deceleration * dtSec;
      if (Math.abs(forwardSpeed) <= drag) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * drag;
    }

    const isDrifting =
      this.mode === 'van' &&
      (input.space || (Math.abs(steerInput) > 0.12 && Math.abs(forwardSpeed) > 19));
    const grip = isDrifting ? cfg.driftGrip * 0.42 : cfg.driftGrip;
    lateralSpeed *= Math.max(0, 1 - grip * dtSec);

    const nRad = toRadians(this.headingDeg);
    this.vx = Math.sin(nRad) * forwardSpeed + Math.cos(nRad) * lateralSpeed;
    this.vz = -Math.cos(nRad) * forwardSpeed + Math.sin(nRad) * lateralSpeed;

    // Visual drift slip angle
    const targetSlip = isDrifting ? steerInput * 18 : lateralSpeed * 0.9;
    this.slipAngleDeg += (targetSlip - this.slipAngleDeg) * Math.min(1, dtSec * 10);

    // Hop / Jump physics
    let jumped = false;
    const isAirborne = this.jumpY > 0.01 || this.jumpVy > 0.01;
    if (input.space && !isAirborne && cfg.jumpVelocity > 0) {
      this.jumpVy = cfg.jumpVelocity;
      jumped = true;
    }
    this.jumpVy -= 24 * dtSec;
    this.jumpY += this.jumpVy * dtSec;
    if (this.jumpY <= 0) {
      this.jumpY = 0;
      this.jumpVy = 0;
    }

    // Integrate lat/lng clamped cleanly to Joplin bounds
    const dEast = this.vx * dtSec;
    const dSouth = this.vz * dtSec;
    const prevLat = this.lat;
    const prevLng = this.lng;

    const next = clampToJoplinBounds({
      lat: this.lat - dSouth / METERS_PER_DEG_LAT,
      lng: this.lng + dEast / METERS_PER_DEG_LNG,
    });
    this.lat = next.lat;
    this.lng = next.lng;
    const movedMeters = Math.hypot((this.lng - prevLng) * METERS_PER_DEG_LNG, (this.lat - prevLat) * METERS_PER_DEG_LAT);

    // Smooth tilted 3D camera chase zoom (pulls back subtly on Rocket Boost!)
    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / Math.max(1, cfg.boostMaxSpeed));
    const targetZoom = cfg.baseZoom + (isVanBoost ? cfg.boostZoomDelta : -speedRatio * 0.25);
    this.currentZoom += (targetZoom - this.currentZoom) * Math.min(1, dtSec * 6.5);

    this.map.jumpTo({
      center: [this.lng, this.lat],
      bearing: this.headingDeg,
      zoom: this.currentZoom,
      pitch: cfg.pitch,
      padding: { top: Math.round(window.innerHeight * 0.42), bottom: 0, left: 0, right: 0 },
    });

    this.refreshVariedBuildings(false);

    // Query real Joplin street name directly under the player's wheels (~3 Hz)
    this.streetQueryTimer += dtSec;
    if (this.styleLoaded && this.streetQueryTimer >= 0.33) {
      this.streetQueryTimer = 0;
      try {
        const pt = this.map.project([this.lng, this.lat]);
        const features = this.map.queryRenderedFeatures(
          [
            [pt.x - 28, pt.y - 28],
            [pt.x + 28, pt.y + 28],
          ],
        );
        for (const f of features) {
          if (f.layer.type === 'line' || f.layer.type === 'symbol') {
            const name = f.properties?.name || f.properties?.['name:en'] || f.properties?.ref;
            if (typeof name === 'string' && name.trim().length > 1) {
              this.streetName = name.trim();
              break;
            }
          }
        }
      } catch {
        // Ignore transient query errors while tiles stream.
      }
    }

    return {
      movedMeters,
      jumped,
      hud: {
        lat: this.lat,
        lng: this.lng,
        headingDeg: this.headingDeg,
        speedMph: Math.abs(forwardSpeed) * 2.23694,
        isMoving: Math.abs(forwardSpeed) > 0.6,
        isBoosting: isVanBoost,
        isDrifting,
        isAirborne: this.jumpY > 0.05,
        jumpHeight: Math.min(1, this.jumpY / 1.4),
        nitro: this.nitro,
        steerNormalized: this.steerVisual,
        slipAngleDeg: this.slipAngleDeg,
        streetName: this.streetName,
      },
    };
  }
}
