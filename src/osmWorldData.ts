import { CHUNK_SIZE_METERS, JOPLIN_BOUNDS } from './constants';
import { latLngToWorld, worldToLatLng } from './geo';
import type { LatLngLiteral } from './types';

export interface OsmRoad {
  id: number;
  name: string;
  width: number;
  isMajor: boolean;
  points: Array<{ x: number; z: number }>;
}

export interface OsmBuilding {
  id: number;
  kind: 'downtown' | 'commercial' | 'house';
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  name?: string;
  shop?: string;
  amenity?: string;
  levels?: number;
  street?: string;
}

export interface OsmPark {
  id: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  name?: string;
}

export interface OsmWater {
  id: number;
  points: Array<{ x: number; z: number }>;
  width: number;
}

export interface OsmPoiSign {
  id: number;
  name: string;
  kind: 'shop' | 'amenity';
  x: number;
  z: number;
}

export interface ChunkData {
  key: string;
  cx: number;
  cz: number;
  source: 'osm' | 'fallback';
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  parks: OsmPark[];
  water: OsmWater[];
  pois: OsmPoiSign[];
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const CACHE_PREFIX = 'soj:osm:v2:';
const memoryCache = new Map<string, ChunkData>();
const inflight = new Map<string, Promise<ChunkData | null>>();

function hash2(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function worldToChunk(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor((x + CHUNK_SIZE_METERS / 2) / CHUNK_SIZE_METERS),
    cz: Math.floor((z + CHUNK_SIZE_METERS / 2) / CHUNK_SIZE_METERS),
  };
}

export function getChunkBoundsWorld(cx: number, cz: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const centerX = cx * CHUNK_SIZE_METERS;
  const centerZ = cz * CHUNK_SIZE_METERS;
  const half = CHUNK_SIZE_METERS / 2;
  return {
    minX: centerX - half,
    maxX: centerX + half,
    minZ: centerZ - half,
    maxZ: centerZ + half,
  };
}

export function getChunkBoundsLatLng(cx: number, cz: number): { south: number; west: number; north: number; east: number } {
  const b = getChunkBoundsWorld(cx, cz);
  const nw = worldToLatLng(b.minX, b.minZ);
  const se = worldToLatLng(b.maxX, b.maxZ);
  return {
    south: Math.max(JOPLIN_BOUNDS.south - 0.005, Math.min(nw.lat, se.lat)),
    north: Math.min(JOPLIN_BOUNDS.north + 0.005, Math.max(nw.lat, se.lat)),
    west: Math.max(JOPLIN_BOUNDS.west - 0.005, Math.min(nw.lng, se.lng)),
    east: Math.min(JOPLIN_BOUNDS.east + 0.005, Math.max(nw.lng, se.lng)),
  };
}

function highwayWidth(hw: string | undefined): number {
  switch (hw) {
    case 'motorway':
    case 'trunk':
      return 16;
    case 'primary':
      return 13.5;
    case 'secondary':
      return 11.5;
    case 'tertiary':
      return 9.8;
    case 'residential':
    case 'unclassified':
      return 8.0;
    case 'service':
      return 5.4;
    default:
      return 7.5;
  }
}

function isMajorHighway(hw: string | undefined, name: string | undefined): boolean {
  if (hw === 'motorway' || hw === 'trunk' || hw === 'primary' || hw === 'secondary' || hw === 'tertiary') {
    return true;
  }
  if (!name) return false;
  return /(main st|7th st|4th st|20th st|26th st|32nd st|rangeline|maiden|schifferdecker|newman|duquesne)/i.test(name);
}

function isPointInRange(p: { x: number; z: number }, b: { minX: number; maxX: number; minZ: number; maxZ: number }, pad = 120): boolean {
  return p.x >= b.minX - pad && p.x <= b.maxX + pad && p.z >= b.minZ - pad && p.z <= b.maxZ + pad;
}

/**
 * Generates an instant built-in Joplin street grid fallback matching real named
 * corridors & landmarks so the city loads immediately while Overpass streams real OSM data.
 */
export function buildFallbackChunk(cx: number, cz: number): ChunkData {
  const key = chunkKey(cx, cz);
  const wb = getChunkBoundsWorld(cx, cz);
  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const parks: OsmPark[] = [];
  const water: OsmWater[] = [];
  const pois: OsmPoiSign[] = [];

  const majorNS: Array<{ name: string; lng: number; width: number }> = [
    { name: 'Schifferdecker Ave', lng: -94.5444, width: 11.5 },
    { name: 'Maiden Ln', lng: -94.5256, width: 11.5 },
    { name: 'Main St', lng: -94.5133, width: 13.5 },
    { name: 'Rangeline Rd', lng: -94.4773, width: 15.0 },
    { name: 'Duquesne Rd', lng: -94.4586, width: 11.5 },
  ];

  const majorEW: Array<{ name: string; lat: number; width: number }> = [
    { name: 'Newman Rd', lat: 37.0947, width: 12.0 },
    { name: '4th St', lat: 37.0842, width: 11.5 },
    { name: '7th St', lat: 37.0826, width: 13.0 },
    { name: '20th St', lat: 37.0714, width: 12.0 },
    { name: '26th St', lat: 37.0642, width: 11.5 },
    { name: '32nd St', lat: 37.0566, width: 13.5 },
    { name: 'Shoal Creek Dr', lat: 37.0378, width: 10.0 },
  ];

  let rid = 1;
  const startX = Math.floor(wb.minX / 100) * 100;
  const startZ = Math.floor(wb.minZ / 100) * 100;

  // Real major named Joplin arterials clipped into this chunk
  for (const r of majorNS) {
    const p = latLngToWorld(37.0842, r.lng);
    if (p.x >= wb.minX - 40 && p.x <= wb.maxX + 40) {
      roads.push({
        id: rid++,
        name: r.name,
        width: r.width,
        isMajor: true,
        points: [
          { x: p.x, z: wb.minZ - 25 },
          { x: p.x, z: wb.maxZ + 25 },
        ],
      });
    }
  }
  for (const r of majorEW) {
    const p = latLngToWorld(r.lat, -94.5133);
    if (p.z >= wb.minZ - 40 && p.z <= wb.maxZ + 40) {
      roads.push({
        id: rid++,
        name: r.name,
        width: r.width,
        isMajor: true,
        points: [
          { x: wb.minX - 25, z: p.z },
          { x: wb.maxX + 25, z: p.z },
        ],
      });
    }
  }

  let bid = 1;
  const nearDowntown = Math.hypot(cx, cz) <= 1.2;
  const rangelineX = latLngToWorld(37.0806, -94.4773).x;
  const cunningham = latLngToWorld(37.0642, -94.5256);
  const schifferdecker = latLngToWorld(37.0897, -94.5444);
  const grandFalls = latLngToWorld(37.0378, -94.5425);

  const downtownNames = ['Main St Mercantile', 'Route 66 Diner', 'Joplin Depot', 'Pearl Bros', '4th St Arcade', 'Bookhouse Cinema'];
  const commercialNames = ['Northpark Plaza', 'Rangeline Market', 'Route 66 Auto', 'Joplin Grill', 'Midwest Outfitters', 'Neon Bowling'];

  for (let gx = startX; gx < wb.maxX; gx += 100) {
    for (let gz = startZ; gz < wb.maxZ; gz += 100) {
      const bx = gx + 50;
      const bz = gz + 50;
      if (!isPointInRange({ x: bx, z: bz }, wb, -10)) continue;

      if (Math.hypot(bx - cunningham.x, bz - cunningham.z) < 155) {
        parks.push({ id: bid++, centerX: bx, centerZ: bz, width: 76, depth: 76, name: 'Cunningham Park' });
        continue;
      }
      if (Math.hypot(bx - schifferdecker.x, bz - schifferdecker.z) < 185) {
        parks.push({ id: bid++, centerX: bx, centerZ: bz, width: 76, depth: 76, name: 'Schifferdecker Park' });
        continue;
      }
      if (Math.hypot(bx - grandFalls.x, bz - grandFalls.z) < 175) {
        continue;
      }

      const h = hash2(bx * 0.013, bz * 0.017);
      const isRangeline = Math.abs(bx - rangelineX) < 340;
      const kind: OsmBuilding['kind'] = nearDowntown ? 'downtown' : isRangeline ? 'commercial' : 'house';

      if (kind === 'downtown' && h > 0.25) {
        const bHeight = 9 + hash2(bx + 7, bz - 5) * 14;
        buildings.push({
          id: bid++,
          kind,
          centerX: bx,
          centerZ: bz,
          width: 30,
          depth: 28,
          height: bHeight,
          rotationY: 0,
          levels: Math.round(bHeight / 3.5),
          name: h > 0.62 ? downtownNames[bid % downtownNames.length] : undefined,
        });
      } else if (kind === 'commercial' && h > 0.35) {
        buildings.push({
          id: bid++,
          kind,
          centerX: bx,
          centerZ: bz,
          width: 44,
          depth: 22,
          height: 6.5,
          rotationY: 0,
          levels: 1,
          name: h > 0.6 ? commercialNames[bid % commercialNames.length] : undefined,
        });
      } else if (kind === 'house' && h > 0.45) {
        buildings.push({
          id: bid++,
          kind: 'house',
          centerX: bx,
          centerZ: bz,
          width: 13,
          depth: 11,
          height: 4.8,
          rotationY: 0,
          levels: 1,
        });
      }
    }
  }

  return { key, cx, cz, source: 'fallback', roads, buildings, parks, water, pois };
}

interface OverpassElement {
  type: 'way' | 'node';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: Array<{ lat: number; lon: number }>;
}

function parseOverpassChunk(cx: number, cz: number, elements: OverpassElement[]): ChunkData {
  const key = chunkKey(cx, cz);
  const wb = getChunkBoundsWorld(cx, cz);
  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const parks: OsmPark[] = [];
  const water: OsmWater[] = [];
  const pois: OsmPoiSign[] = [];

  const rangelineX = latLngToWorld(37.0806, -94.4773).x;

  for (const el of elements) {
    const tags = el.tags ?? {};

    // Named shop/amenity POI nodes for real Joplin business signs!
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number' && tags.name) {
      if (tags.shop || tags.amenity) {
        const pt = latLngToWorld(el.lat, el.lon);
        if (isPointInRange(pt, wb, 10)) {
          pois.push({
            id: el.id,
            name: tags.name,
            kind: tags.shop ? 'shop' : 'amenity',
            x: pt.x,
            z: pt.z,
          });
        }
      }
      continue;
    }

    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const pts = el.geometry.map((g) => latLngToWorld(g.lat, g.lon));

    if (tags.highway) {
      const roadName = tags.name ?? tags.ref ?? '';
      roads.push({
        id: el.id,
        name: roadName || 'Joplin St',
        width: highwayWidth(tags.highway),
        isMajor: isMajorHighway(tags.highway, roadName),
        points: pts,
      });
      continue;
    }

    if (tags.waterway || tags.natural === 'water') {
      water.push({
        id: el.id,
        width: tags.waterway === 'river' ? 24 : tags.waterway === 'stream' ? 10 : 20,
        points: pts,
      });
      continue;
    }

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
    const centerX = (minX + maxX) * 0.5;
    const centerZ = (minZ + maxZ) * 0.5;
    const width = Math.max(4, Math.min(92, maxX - minX));
    const depth = Math.max(4, Math.min(92, maxZ - minZ));

    if (!isPointInRange({ x: centerX, z: centerZ }, wb, 35)) continue;

    if (tags.leisure === 'park') {
      parks.push({ id: el.id, centerX, centerZ, width, depth, name: tags.name });
      continue;
    }

    if (tags.building) {
      const levelsNum = Number(tags['building:levels']);
      const parsedHeight = Number(tags.height);
      const isDowntown = Math.hypot(centerX, centerZ) < 620;
      const isCommercial =
        tags.building === 'commercial' ||
        tags.building === 'retail' ||
        Boolean(tags.shop) ||
        Boolean(tags.amenity) ||
        Math.abs(centerX - rangelineX) < 420;

      let levels = Number.isFinite(levelsNum) && levelsNum >= 1 && levelsNum <= 14 ? Math.round(levelsNum) : undefined;
      let height = 5.0 + hash2(el.id, centerX) * 2.4;

      if (Number.isFinite(parsedHeight) && parsedHeight >= 3 && parsedHeight <= 56) {
        height = parsedHeight;
        if (!levels) levels = Math.max(1, Math.round(height / 3.5));
      } else if (levels !== undefined) {
        height = levels * 3.6 + 0.8;
      } else if (isDowntown) {
        levels = 2 + (Math.abs(el.id) % 3); // 2-4 story historic brick storefronts!
        height = levels * 3.8 + 0.8;
      } else if (isCommercial) {
        levels = 1;
        height = 5.8 + hash2(el.id, centerX) * 2.8;
      } else {
        levels = 1;
        height = 4.4 + hash2(el.id, centerZ) * 2.0;
      }

      buildings.push({
        id: el.id,
        kind: isDowntown ? 'downtown' : isCommercial ? 'commercial' : 'house',
        centerX,
        centerZ,
        width: Math.max(5, width),
        depth: Math.max(5, depth),
        height,
        rotationY: 0,
        name: tags.name,
        shop: tags.shop,
        amenity: tags.amenity,
        levels,
        street: tags['addr:street'],
      });
    }
  }

  return {
    key,
    cx,
    cz,
    source: 'osm',
    roads: roads.length > 0 ? roads : buildFallbackChunk(cx, cz).roads,
    buildings: buildings.length > 0 ? buildings : buildFallbackChunk(cx, cz).buildings,
    parks,
    water,
    pois,
  };
}

export function getCachedOrFallbackChunk(cx: number, cz: number): ChunkData {
  const key = chunkKey(cx, cz);
  const mem = memoryCache.get(key);
  if (mem) return mem;

  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw) as ChunkData;
      if (parsed && parsed.key === key && Array.isArray(parsed.roads)) {
        memoryCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore storage read issues.
  }

  return buildFallbackChunk(cx, cz);
}

/**
 * Fetches real OpenStreetMap roads, buildings (with name/shop/amenity/levels/addr:street),
 * named POI nodes, parks, and waterways for a Joplin chunk via public Overpass API.
 */
export function fetchOsmChunkAsync(cx: number, cz: number): Promise<ChunkData | null> {
  const key = chunkKey(cx, cz);
  const existing = memoryCache.get(key);
  if (existing?.source === 'osm') {
    return Promise.resolve(existing);
  }
  const pending = inflight.get(key);
  if (pending) return pending;

  const b = getChunkBoundsLatLng(cx, cz);
  const bbox = `${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)}`;
  const query = `[out:json][timeout:12];(way["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|service"](${bbox});way["building"](${bbox});way["leisure"="park"](${bbox});way["waterway"~"river|stream"](${bbox});node["shop"]["name"](${bbox});node["amenity"]["name"](${bbox}););out geom;`;

  const promise = (async (): Promise<ChunkData | null> => {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 11000);
        const res = await fetch(endpoint, {
          method: 'POST',
          body: `data=${encodeURIComponent(query)}`,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        if (!res.ok) continue;
        const json = (await res.json()) as { elements?: OverpassElement[] };
        if (!Array.isArray(json.elements) || json.elements.length === 0) continue;

        const chunk = parseOverpassChunk(cx, cz, json.elements);
        memoryCache.set(key, chunk);
        try {
          window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(chunk));
        } catch {
          // Quota full — memory cache still holds it.
        }
        return chunk;
      } catch {
        // Try next mirror silently.
      }
    }
    return null;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, promise);
  return promise;
}

export function findNearestRoadName(x: number, z: number, chunks: Iterable<ChunkData>): string {
  let bestDist = 42;
  let bestName = 'Joplin, MO';

  for (const chunk of chunks) {
    for (const road of chunk.roads) {
      if (!road.name || road.name === 'Joplin St') continue;
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const lenSq = vx * vx + vz * vz;
        const t = lenSq > 0.001 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq)) : 0;
        const px = a.x + t * vx;
        const pz = a.z + t * vz;
        const d = Math.hypot(x - px, z - pz);
        if (d < bestDist) {
          bestDist = d;
          bestName = road.name;
        }
      }
    }
  }
  return bestName;
}

export function findMajorIntersections(roads: OsmRoad[]): Array<{ x: number; z: number; roadA: string; roadB: string }> {
  const major = roads.filter((r) => r.isMajor && r.name && r.name !== 'Joplin St');
  const results: Array<{ x: number; z: number; roadA: string; roadB: string }> = [];
  const seenKey = new Set<string>();

  for (let i = 0; i < major.length; i++) {
    const rA = major[i];
    for (let j = i + 1; j < major.length; j++) {
      const rB = major[j];
      if (rA.name === rB.name) continue;
      const pairKey = [rA.name, rB.name].sort().join('|');
      if (seenKey.has(pairKey)) continue;

      outer: for (let ai = 0; ai < rA.points.length - 1; ai++) {
        const a1 = rA.points[ai];
        const a2 = rA.points[ai + 1];
        for (let bi = 0; bi < rB.points.length - 1; bi++) {
          const b1 = rB.points[bi];
          const b2 = rB.points[bi + 1];
          const denom = (a1.x - a2.x) * (b1.z - b2.z) - (a1.z - a2.z) * (b1.x - b2.x);
          if (Math.abs(denom) < 0.01) continue;
          const t = ((a1.x - b1.x) * (b1.z - b2.z) - (a1.z - b1.z) * (b1.x - b2.x)) / denom;
          const u = -((a1.x - a2.x) * (a1.z - b1.z) - (a1.z - a2.z) * (a1.x - b1.x)) / denom;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            const ix = a1.x + t * (a2.x - a1.x);
            const iz = a1.z + t * (a2.z - a1.z);
            results.push({ x: ix, z: iz, roadA: rA.name, roadB: rB.name });
            seenKey.add(pairKey);
            break outer;
          }
        }
      }
    }
  }
  return results.slice(0, 12);
}

export function getLatLngForDebug(x: number, z: number): LatLngLiteral {
  return worldToLatLng(x, z);
}
