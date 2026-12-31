import { latLngToWorld, worldToLatLng } from './geo';

export interface OsmBuilding {
  id: number;
  points: Array<{ x: number; z: number }>;
  cx: number;
  cz: number;
  width: number;
  depth: number;
  height: number;
  kind: 'house' | 'commercial';
  name?: string;
  amenity?: string;
  shop?: string;
}

export interface OsmStreetSign {
  x: number;
  z: number;
  streetA: string;
  streetB: string;
}

export interface OsmCellData {
  buildings: OsmBuilding[];
  streetSigns: OsmStreetSign[];
  ts: number;
}

interface OverpassElement {
  type: 'node' | 'way';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: Array<{ lat: number; lon: number }>;
}

const CELL_SIZE = 480; // 3x3 game chunks per Overpass query
const CACHE_PREFIX = 'joplin:osm:v1:';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const memoryCache = new Map<string, OsmCellData>();
const inFlight = new Map<string, Promise<OsmCellData | null>>();
let rateLimitUntil = 0;
let requestChain: Promise<void> = Promise.resolve();
let lastRequestAt = 0;
const MIN_REQUEST_GAP_MS = 1400;

export function worldToOsmCell(worldX: number, worldZ: number): { cx: number; cz: number; key: string } {
  const cx = Math.floor(worldX / CELL_SIZE);
  const cz = Math.floor(worldZ / CELL_SIZE);
  return { cx, cz, key: `${cx},${cz}` };
}

function readLocalCache(key: string): OsmCellData | null {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OsmCellData;
    if (!parsed || !Array.isArray(parsed.buildings) || Date.now() - parsed.ts > CACHE_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalCache(key: string, data: OsmCellData): void {
  try {
    window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
  } catch {
    // Storage quota full — silently keep memory cache only.
  }
}

function classifyBuilding(tags: Record<string, string>, areaM2: number): 'house' | 'commercial' {
  const b = (tags.building || '').toLowerCase();
  if (
    b === 'house' ||
    b === 'residential' ||
    b === 'detached' ||
    b === 'semidetached_house' ||
    b === 'bungalow' ||
    b === 'garage' ||
    b === 'shed' ||
    b === 'duplex'
  ) {
    return 'house';
  }
  if (tags.shop || tags.office || b === 'commercial' || b === 'retail' || b === 'industrial' || b === 'warehouse' || b === 'school' || b === 'hospital' || b === 'church') {
    return 'commercial';
  }
  return areaM2 < 230 ? 'house' : 'commercial';
}

function estimateHeight(tags: Record<string, string>, kind: 'house' | 'commercial'): number {
  const lv = Number.parseFloat(tags['building:levels'] || '');
  if (Number.isFinite(lv) && lv >= 1 && lv <= 14) {
    return kind === 'house' ? Math.min(8.5, lv * 3.4 + 1.4) : lv * 3.9 + 1.2;
  }
  const h = Number.parseFloat(tags.height || '');
  if (Number.isFinite(h) && h >= 3 && h <= 60) return h;
  return kind === 'house' ? 4.8 : 7.8;
}

function parseOverpassResponse(elements: OverpassElement[]): OsmCellData {
  const buildings: OsmBuilding[] = [];
  const roadNodes = new Map<string, Set<string>>();
  const poiNodes: Array<{ x: number; z: number; name: string }> = [];

  for (const el of elements) {
    const tags = el.tags || {};
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number' && tags.name && (tags.shop || tags.amenity)) {
      const p = latLngToWorld(el.lat, el.lon);
      poiNodes.push({ x: p.x, z: p.z, name: tags.name });
      continue;
    }

    if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 3) continue;

    // Track named roads for real intersection street-name poles!
    if (tags.highway && tags.name) {
      for (const g of el.geometry) {
        const key = `${g.lat.toFixed(5)},${g.lon.toFixed(5)}`;
        let set = roadNodes.get(key);
        if (!set) {
          set = new Set<string>();
          roadNodes.set(key, set);
        }
        set.add(tags.name);
      }
      continue;
    }

    if (!tags.building) continue;

    const pts = el.geometry.map((g) => latLngToWorld(g.lat, g.lon));
    // Drop closing duplicate vertex if present
    if (pts.length > 3 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 0.2) {
      pts.pop();
    }
    if (pts.length < 3) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const width = maxX - minX;
    const depth = maxZ - minZ;
    if (width < 3 || depth < 3 || width > 190 || depth > 190) continue;

    const area = width * depth * 0.78;
    const kind = classifyBuilding(tags, area);
    buildings.push({
      id: el.id,
      points: pts,
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      width,
      depth,
      height: estimateHeight(tags, kind),
      kind,
      name: tags.name,
      amenity: tags.amenity,
      shop: tags.shop,
    });
  }

  // Attach nearby POI names to unnamed commercial buildings
  for (const poi of poiNodes) {
    let best: OsmBuilding | null = null;
    let bestD = 22;
    for (const b of buildings) {
      if (b.name || b.kind !== 'commercial') continue;
      const d = Math.hypot(b.cx - poi.x, b.cz - poi.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (best) best.name = poi.name;
  }

  // Extract real intersecting named road pairs (spaced apart cleanly)
  const streetSigns: OsmStreetSign[] = [];
  for (const [k, names] of roadNodes.entries()) {
    if (names.size < 2) continue;
    const [latS, lonS] = k.split(',');
    const wp = latLngToWorld(Number.parseFloat(latS), Number.parseFloat(lonS));
    if (streetSigns.some((s) => Math.hypot(s.x - wp.x, s.z - wp.z) < 42)) continue;
    const arr = Array.from(names);
    streetSigns.push({ x: wp.x, z: wp.z, streetA: arr[0], streetB: arr[1] });
  }

  return { buildings, streetSigns, ts: Date.now() };
}

export function getCachedOsmCell(worldX: number, worldZ: number): OsmCellData | null {
  const { key } = worldToOsmCell(worldX, worldZ);
  const mem = memoryCache.get(key);
  if (mem) return mem;
  const ls = readLocalCache(key);
  if (ls) {
    memoryCache.set(key, ls);
    return ls;
  }
  return null;
}

export function fetchOsmCellForWorld(worldX: number, worldZ: number): Promise<OsmCellData | null> {
  const { cx, cz, key } = worldToOsmCell(worldX, worldZ);
  const existing = getCachedOsmCell(worldX, worldZ);
  if (existing) return Promise.resolve(existing);

  const running = inFlight.get(key);
  if (running) return running;

  if (Date.now() < rateLimitUntil) {
    return Promise.resolve(null);
  }

  const nw = worldToLatLng(cx * CELL_SIZE, cz * CELL_SIZE);
  const se = worldToLatLng((cx + 1) * CELL_SIZE, (cz + 1) * CELL_SIZE);
  const south = Math.min(nw.lat, se.lat);
  const north = Math.max(nw.lat, se.lat);
  const west = Math.min(nw.lng, se.lng);
  const east = Math.max(nw.lng, se.lng);

  const query = `[out:json][timeout:10];(way["building"](${south},${west},${north},${east});way["highway"]["name"](${south},${west},${north},${east});node["name"]["shop"](${south},${west},${north},${east});node["name"]["amenity"](${south},${west},${north},${east}););out geom;`;

  const p = new Promise<OsmCellData | null>((resolve) => {
    requestChain = requestChain.then(async () => {
      if (Date.now() < rateLimitUntil) {
        resolve(null);
        return;
      }
      const wait = Math.max(0, lastRequestAt + MIN_REQUEST_GAP_MS - Date.now());
      if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
      lastRequestAt = Date.now();

      for (const endpoint of OVERPASS_ENDPOINTS) {
        if (Date.now() < rateLimitUntil) break;
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: `data=${encodeURIComponent(query)}`,
          });
          if (res.status === 429 || res.status >= 500) {
            rateLimitUntil = Date.now() + 25_000;
            continue;
          }
          if (!res.ok) continue;
          const json = (await res.json()) as { elements?: OverpassElement[] };
          if (!Array.isArray(json.elements)) continue;
          const parsed = parseOverpassResponse(json.elements);
          memoryCache.set(key, parsed);
          writeLocalCache(key, parsed);
          resolve(parsed);
          return;
        } catch {
          // Silent graceful fallback to procedural chunk generator (zero console errors!)
        }
      }
      resolve(null);
    });
  }).finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, p);
  return p;
}
