import { latLngToWorld } from './geo';

export interface RoadSegment {
  name: string;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  width: number;
  isArterial: boolean;
  dirX: number;
  dirZ: number;
  length: number;
}

export interface BuildingFootprint {
  id: number;
  kind: 'downtown' | 'commercial' | 'house';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  facadeIdx: number;
  neonLabel?: string;
}

export interface StuntRampDef {
  x: number;
  z: number;
  headingRad: number;
  width: number;
  length: number;
  height: number;
}

export interface JoplinWorldLayout {
  roads: RoadSegment[];
  buildings: BuildingFootprint[];
  ramps: StuntRampDef[];
  parks: Array<{ x: number; z: number; width: number; depth: number; name: string }>;
  sidewalkWalkers: Array<{ startX: number; startZ: number; endX: number; endZ: number }>;
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeRoad(name: string, lat1: number, lng1: number, lat2: number, lng2: number, width: number, isArterial = true): RoadSegment {
  const a = latLngToWorld(lat1, lng1);
  const b = latLngToWorld(lat2, lng2);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.max(1, Math.hypot(dx, dz));
  return {
    name,
    startX: a.x,
    startZ: a.z,
    endX: b.x,
    endZ: b.z,
    width,
    isArterial,
    dirX: dx / length,
    dirZ: dz / length,
    length,
  };
}

/**
 * Rich built-in real-coordinate Joplin Missouri road network & storefronts
 * covering Downtown Main St, 4th/6th/7th/20th/26th/32nd St, Rangeline Rd,
 * Maiden Ln, Schifferdecker Ave, Newman Rd, Grand Falls, and MSSU!
 */
export function buildJoplinWorldLayout(era: '2010' | '2026'): JoplinWorldLayout {
  const roads: RoadSegment[] = [
    // Major North-South corridors (real Joplin longitudes)
    makeRoad('Main St', 37.108, -94.5133, 37.032, -94.5133, 18.0, true),
    makeRoad('Joplin Ave', 37.098, -94.5150, 37.055, -94.5150, 12.0, false),
    makeRoad('Virginia Ave', 37.098, -94.5116, 37.055, -94.5116, 12.0, false),
    makeRoad('Wall Ave', 37.098, -94.5166, 37.055, -94.5166, 11.5, false),
    makeRoad('Maiden Ln', 37.104, -94.5256, 37.046, -94.5256, 14.5, true),
    makeRoad('Schifferdecker Ave', 37.108, -94.5444, 37.035, -94.5444, 15.0, true),
    makeRoad('Rangeline Rd', 37.114, -94.4773, 37.038, -94.4773, 19.0, true),
    makeRoad('Duquesne Rd', 37.110, -94.4586, 37.048, -94.4586, 14.5, true),

    // Major East-West corridors (real Joplin latitudes)
    makeRoad('Newman Rd', 37.0947, -94.558, 37.0947, -94.442, 14.5, true),
    makeRoad('4th St', 37.0842, -94.558, 37.0842, -94.442, 14.5, true),
    makeRoad('6th St', 37.0834, -94.532, 37.0834, -94.492, 12.0, false),
    makeRoad('7th St (Route 66)', 37.0826, -94.568, 37.0826, -94.442, 16.5, true),
    makeRoad('15th St', 37.0758, -94.558, 37.0758, -94.445, 13.5, true),
    makeRoad('20th St', 37.0714, -94.562, 37.0714, -94.442, 15.0, true),
    makeRoad('26th St', 37.0642, -94.562, 37.0642, -94.442, 14.5, true),
    makeRoad('32nd St', 37.0566, -94.568, 37.0566, -94.442, 16.5, true),
    makeRoad('Shoal Creek Dr', 37.0378, -94.562, 37.0378, -94.510, 12.5, true),
  ];

  // Parks (real Joplin centers)
  const cunn = latLngToWorld(37.0642, -94.5256);
  const sch = latLngToWorld(37.0897, -94.5444);
  const mural = latLngToWorld(37.0826, -94.5133);
  const parks = [
    { x: cunn.x, z: cunn.z, width: 170, depth: 150, name: 'Cunningham Park' },
    { x: sch.x, z: sch.z, width: 210, depth: 180, name: 'Schifferdecker Park' },
    { x: mural.x - 42, z: mural.z + 40, width: 68, depth: 56, name: 'Route 66 Mural Park' },
  ];

  // Detailed multi-part buildings lining Main St, 7th St, Rangeline, 20th/26th St!
  const buildings: BuildingFootprint[] = [];
  let id = 1;
  const neonLabels = ['ROUTE 66', 'MAIN ST', 'JOPLIN', 'DINER', 'ARCADE', 'RANGELINE', 'MOTEL', 'BOWL'];

  const addIfClearOfRoads = (b: BuildingFootprint): boolean => {
    for (const r of roads) {
      const rx = r.endX - r.startX;
      const rz = r.endZ - r.startZ;
      const lenSq = rx * rx + rz * rz;
      const t = Math.max(0, Math.min(1, ((b.x - r.startX) * rx + (b.z - r.startZ) * rz) / lenSq));
      const px = r.startX + t * rx;
      const pz = r.startZ + t * rz;
      const d = Math.hypot(b.x - px, b.z - pz);
      const minClear = r.width * 0.5 + Math.max(b.width, b.depth) * 0.45 + 5;
      if (d < minClear) return false;
    }
    for (const pk of parks) {
      if (
        Math.abs(b.x - pk.x) < pk.width * 0.5 + 10 &&
        Math.abs(b.z - pk.z) < pk.depth * 0.5 + 10
      ) {
        return false;
      }
    }
    buildings.push(b);
    return true;
  };

  // Downtown Main St canyon (dense 2-4 story historic brick & limestone storefronts!)
  for (let z = -340; z <= 560; z += 44) {
    for (const side of [-1, 1]) {
      const bw = 26 + hash(z + side * 13) * 14;
      const bd = 28 + hash(z * 1.7 + side) * 10;
      const bh = 12 + hash(z * 2.3 + side * 7) * 16;
      const bx = side * (29 + bw * 0.35);
      addIfClearOfRoads({
        id: id++,
        kind: 'downtown',
        x: bx,
        z,
        width: bw,
        depth: bd,
        height: bh,
        facadeIdx: Math.abs(Math.round(z / 44 + (side > 0 ? 3 : 0))) % 6,
        neonLabel: hash(z + side * 29) > 0.52 ? neonLabels[id % neonLabels.length] : undefined,
      });
    }
  }

  // 7th St (Route 66) storefronts extending east & west
  const r7 = latLngToWorld(37.0826, -94.5133).z;
  for (let x = -1100; x <= 2900; x += 72) {
    if (Math.abs(x) < 95) continue;
    for (const side of [-1, 1]) {
      const bw = 38 + hash(x + side) * 18;
      const bd = 24 + hash(x * 0.7 + side) * 10;
      const bh = Math.abs(x) < 420 ? 11 + hash(x * 2 + side) * 10 : 7 + hash(x + side * 5) * 6;
      addIfClearOfRoads({
        id: id++,
        kind: Math.abs(x) < 420 ? 'downtown' : 'commercial',
        x,
        z: r7 + side * 34,
        width: bw,
        depth: bd,
        height: bh,
        facadeIdx: id % 6,
        neonLabel: hash(x + side * 17) > 0.65 ? (Math.abs(x) > 2000 ? 'RANGELINE' : 'ROUTE 66') : undefined,
      });
    }
  }

  // Rangeline Road neon commercial strip
  const rlX = latLngToWorld(37.0806, -94.4773).x;
  for (let z = -1200; z <= 1800; z += 86) {
    for (const side of [-1, 1]) {
      addIfClearOfRoads({
        id: id++,
        kind: 'commercial',
        x: rlX + side * 42,
        z,
        width: 34,
        depth: 52,
        height: 8 + hash(z + side * 3) * 7,
        facadeIdx: (id + 2) % 6,
        neonLabel: hash(z + side * 11) > 0.5 ? neonLabels[(id + 5) % neonLabels.length] : undefined,
      });
    }
  }

  // 20th / 26th St corridor — denser classic pre-2011 neighborhood blocks in 2010 mode!
  const z20 = latLngToWorld(37.0714, -94.5133).z;
  const z26 = latLngToWorld(37.0642, -94.5133).z;
  const stepX = era === '2010' ? 54 : 88;
  for (const bandZ of [z20, z26]) {
    for (let x = -1600; x <= 2600; x += stepX) {
      for (const side of [-1, 1]) {
        if (era === '2026' && Math.hypot(x - cunn.x, bandZ + side * 38 - cunn.z) < 220) continue;
        addIfClearOfRoads({
          id: id++,
          kind: era === '2010' ? 'house' : 'commercial',
          x,
          z: bandZ + side * 34,
          width: era === '2010' ? 18 : 26,
          depth: era === '2010' ? 16 : 22,
          height: era === '2010' ? 6.5 + hash(x + bandZ) * 4 : 7.5 + hash(x + bandZ) * 5,
          facadeIdx: id % 6,
        });
      }
    }
  }

  // Glowing Route 66 Stunt Ramps around Downtown & Rangeline!
  const ramps: StuntRampDef[] = [
    { x: 0, z: 120, headingRad: Math.PI, width: 9.5, length: 14, height: 3.1 }, // Main St southbound just past 6th!
    { x: 0, z: -130, headingRad: 0, width: 9.5, length: 14, height: 3.1 }, // Main St northbound!
    { x: 240, z: r7, headingRad: Math.PI / 2, width: 9.5, length: 14, height: 3.2 }, // 7th St eastbound!
    { x: rlX, z: r7 + 260, headingRad: 0, width: 10.5, length: 15, height: 3.4 }, // Rangeline northbound!
  ];

  // Sidewalk pedestrian patrol lanes along Main St, 7th St, and Cunningham Park
  const sidewalkWalkers = [
    { startX: -12, startZ: -180, endX: -12, endZ: 280 },
    { startX: 12, startZ: 240, endX: 12, endZ: -210 },
    { startX: -12, startZ: 60, endX: -12, endZ: 340 },
    { startX: 12, startZ: -120, endX: 12, endZ: 180 },
    { startX: -180, startZ: r7 - 11, endX: 280, endZ: r7 - 11 },
    { startX: 260, startZ: r7 + 11, endX: -220, endZ: r7 + 11 },
    { startX: rlX - 13, startZ: r7 - 200, endX: rlX - 13, endZ: r7 + 240 },
    { startX: cunn.x - 45, startZ: cunn.z - 40, endX: cunn.x + 45, endZ: cunn.z - 40 },
  ];

  return { roads, buildings, ramps, parks, sidewalkWalkers };
}
