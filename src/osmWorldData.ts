import { CHUNK_SIZE_METERS, JOPLIN_BOUNDS } from './constants';
import { latLngToWorld, worldToLatLng } from './geo';
import type { LatLngLiteral } from './types';

export interface OsmRoad {
  id: number;
  name: string;
  width: number;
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
}

export interface OsmPark {
  id: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
}

export interface OsmWater {
  id: number;
  points: Array<{ x: number; z: number }>;
  width: number;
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
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const CACHE_PREFIX = 'soj:osm:v1:';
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

function getChunkBoundsWorld(cx: number, cz: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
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

function getChunkBoundsLatLng(cx: number, cz: number): { south: number; west: number; north: number; east: number } {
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

function isPointInRange(p: { x: number; z: number }, b: { minX: number; maxX: number; minZ: number; maxZ: number }, pad = 120): boolean {
  return p.x >= b.minX - pad && p.x <= b.maxX + pad && p.z >= b.minZ - pad && p.z <= b.maxZ + pad;
}

/**
 * Generates an instant, rich Joplin Missouri street grid fallback matching real key
 * corridors (Main St, Rangeline, 4th/7th/20th/26th/32nd St, Maiden Ln, Schifferdecker,
 * Newman Rd, Shoal Creek) so the 3D city loads instantly even offline or rate-limited.
 */
export function buildFallbackChunk(cx: number, cz: number): ChunkData {
  const key = chunkKey(cx, cz);
  const wb = getChunkBoundsWorld(cx, cz);
  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const parks: OsmPark[] = [];
  const water: OsmWater[] = [];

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
    { name: 'Shoal Creek Rd', lat: 37.0378, width: 10.0 },
  ];

  let rid = 1;
  // Local grid spacing every ~100m
  const startX = Math.floor(wb.minX / 100) * 100;
  const startZ = Math.floor(wb.minZ / 100) * 100;

  for (let gx = startX; gx <= wb.maxX; gx += 100) {
    roads.push({
      id: rid++,
      name: Math.abs(gx) < 50 ? 'Main St' : gx > 2500 ? 'Rangeline Corridor' : `${Math.round(Math.abs(gx / 100))}th Ave`,
      width: Math.abs(gx) < 50 ? 13 : 8.2,
      points: [
        { x: gx, z: wb.minZ - 20 },
        { x: gx, z: wb.maxZ + 20 },
      ],
    });
  }
  for (let gz = startZ; gz <= wb.maxZ; gz += 100) {
    roads.push({
      id: rid++,
      name: Math.abs(gz) < 50 ? '4th St' : gz > 140 && gz < 260 ? '7th St' : `${4 + Math.round(gz / 75)}th St`,
      width: Math.abs(gz) < 50 ? 11.5 : 8.2,
      points: [
        { x: wb.minX - 20, z: gz },
        { x: wb.maxX + 20, z: gz },
      ],
    });
  }

  // Real major named Joplin arterials clipped into this chunk
  for (const r of majorNS) {
    const p = latLngToWorld(37.0842, r.lng);
    if (p.x >= wb.minX - 40 && p.x <= wb.maxX + 40) {
      roads.push({
        id: rid++,
        name: r.name,
        width: r.width,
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
        points: [
          { x: wb.minX - 25, z: p.z },
          { x: wb.maxX + 25, z: p.z },
        ],
      });
    }
  }

  // Populate low-poly city blocks between grid roads
  let bid = 1;
  const nearDowntown = Math.hypot(cx, cz) <= 1.2;
  const rangelineX = latLngToWorld(37.0806, -94.4773).x;
  const cunningham = latLngToWorld(37.0642, -94.5256);
  const schifferdecker = latLngToWorld(37.0897, -94.5444);
  const grandFalls = latLngToWorld(37.0378, -94.5425);

  for (let gx = startX; gx < wb.maxX; gx += 100) {
    for (let gz = startZ; gz < wb.maxZ; gz += 100) {
      const bx = gx + 50;
      const bz = gz + 50;
      if (!isPointInRange({ x: bx, z: bz }, wb, -10)) continue;

      // Leave parks open for Cunningham, Schifferdecker, Grand Falls
      if (Math.hypot(bx - cunningham.x, bz - cunningham.z) < 170) {
        parks.push({ id: bid++, centerX: bx, centerZ: bz, width: 82, depth: 82 });
        continue;
      }
      if (Math.hypot(bx - schifferdecker.x, bz - schifferdecker.z) < 200) {
        parks.push({ id: bid++, centerX: bx, centerZ: bz, width: 82, depth: 82 });
        continue;
      }
      if (Math.hypot(bx - grandFalls.x, bz - grandFalls.z) < 190) {
        parks.push({ id: bid++, centerX: bx, centerZ: bz, width: 84, depth: 84 });
        continue;
      }

      const h = hash2(bx * 0.013, bz * 0.017);
      if (h < 0.14) {
        parks.push({ id: bid++, centerX: bx, centerZ: bz, width: 78, depth: 78 });
        continue;
      }

      const isRangeline = Math.abs(bx - rangelineX) < 340;
      const kind: OsmBuilding['kind'] = nearDowntown ? 'downtown' : isRangeline ? 'commercial' : 'house';

      if (kind === 'downtown') {
        for (let sx = -1; sx <= 1; sx += 2) {
          const ox = bx + sx * 20;
          const bDepth = 26 + hash2(ox, bz) * 26;
          const bWidth = 24 + hash2(bz, ox) * 14;
          const bHeight = 9 + hash2(ox + 7, bz - 5) * 16;
          buildings.push({
            id: bid++,
            kind,
            centerX: ox,
            centerZ: bz + (hash2(ox, bz + 3) - 0.5) * 14,
            width: bWidth,
            depth: bDepth,
            height: bHeight,
            rotationY: 0,
          });
        }
      } else if (kind === 'commercial') {
        buildings.push({
          id: bid++,
          kind,
          centerX: bx,
          centerZ: bz,
          width: 44 + h * 18,
          depth: 22 + hash2(bx, bz) * 14,
          height: 6.5 + hash2(bz, bx) * 5.5,
          rotationY: 0,
        });
      } else {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sz = -1; sz <= 1; sz += 2) {
            const ox = bx + sx * 19;
            const oz = bz + sz * 19;
            buildings.push({
              id: bid++,
              kind: 'house',
              centerX: ox,
              centerZ: oz,
              width: 11 + hash2(ox, oz) * 5,
              depth: 10 + hash2(oz, ox) * 5,
              height: 4.5 + hash2(ox + 3, oz + 9) * 3.2,
              rotationY: 0,
            });
          }
        }
      }
    }
  }

  // Shoal Creek / Grand Falls water channel near south Joplin
  if (grandFalls.z >= wb.minZ - 120 && grandFalls.z <= wb.maxZ + 120) {
    water.push({
      id: 9001,
      width: 46,
      points: [
        { x: wb.minX - 60, z: grandFalls.z + 24 },
        { x: grandFalls.x - 90, z: grandFalls.z + 10 },
        { x: grandFalls.x, z: grandFalls.z + 6 },
        { x: grandFalls.x + 110, z: grandFalls.z - 8 },
        { x: wb.maxX + 60, z: grandFalls.z - 22 },
      ],
    });
  }

  return { key, cx, cz, source: 'fallback', roads, buildings, parks, water };
}

interface OverpassElement {
  type: 'way';
  id: number;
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

  const rangelineX = latLngToWorld(37.0806, -94.4773).x;

  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const tags = el.tags ?? {};
    const pts = el.geometry.map((g) => latLngToWorld(g.lat, g.lon));

    if (tags.highway) {
      roads.push({
        id: el.id,
        name: tags.name ?? tags.ref ?? 'Joplin St',
        width: highwayWidth(tags.highway),
        points: pts,
      });
      continue;
    }

    if (tags.waterway || tags.natural === 'water') {
      water.push({
        id: el.id,
        width: tags.waterway === 'river' ? 28 : tags.waterway === 'stream' ? 12 : 26,
        points: pts,
      });
      continue;
    }

    // Bounding box for buildings / parks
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
    const width = Math.max(4, Math.min(90, maxX - minX));
    const depth = Math.max(4, Math.min(90, maxZ - minZ));

    if (!isPointInRange({ x: centerX, z: centerZ }, wb, 40)) continue;

    if (tags.leisure === 'park' || tags.landuse === 'grass' || tags.landuse === 'recreation_ground') {
      parks.push({ id: el.id, centerX, centerZ, width, depth });
      continue;
    }

    if (tags.building) {
      const levels = Number(tags['building:levels']);
      const parsedHeight = Number(tags.height);
      const isDowntown = Math.hypot(centerX, centerZ) < 620;
      const isCommercial =
        tags.building === 'commercial' ||
        tags.building === 'retail' ||
        Math.abs(centerX - rangelineX) < 380;

      let height = 5.5 + hash2(el.id, centerX) * 3.5;
      if (Number.isFinite(parsedHeight) && parsedHeight >= 3 && parsedHeight <= 55) {
        height = parsedHeight;
      } else if (Number.isFinite(levels) && levels >= 1 && levels <= 14) {
        height = levels * 3.6;
      } else if (isDowntown) {
        height = 9 + hash2(el.id, centerZ) * 14;
      } else if (isCommercial) {
        height = 6.5 + hash2(el.id, centerX) * 4.5;
      }

      // Compute primary edge orientation for crisp rotated box
      const p0 = pts[0];
      const p1 = pts[1];
      const rot = Math.atan2(p1.x - p0.x, p1.z - p0.z);

      buildings.push({
        id: el.id,
        kind: isDowntown ? 'downtown' : isCommercial ? 'commercial' : 'house',
        centerX,
        centerZ,
        width: Math.max(5, width),
        depth: Math.max(5, depth),
        height,
        rotationY: Number.isFinite(rot) ? rot * 0.0 : 0, // AABB axis-aligned prevents messy skewed overlaps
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
 * Fetches real OpenStreetMap roads, buildings, parks, and waterways for a Joplin chunk
 * via public Overpass API, caching results in memory + localStorage.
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
  const query = `[out:json][timeout:10];(way["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|service"](${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)});way["building"](${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)});way["leisure"="park"](${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)});way["waterway"~"river|stream"](${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)}););out geom;`;

  const promise = (async (): Promise<ChunkData | null> => {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 9000);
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
          // Keep storage lightweight — store up to ~20 chunks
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

export function getLatLngForDebug(x: number, z: number): LatLngLiteral {
  return worldToLatLng(x, z);
}
