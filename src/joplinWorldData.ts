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
  facing?: 'n' | 's' | 'e' | 'w';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  facadeIdx: number;
  steppedParapet?: boolean;
  neonLabel?: string;
}

export interface ParkingLotDef {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface OverheadSignDef {
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  label: string;
  roadWidth: number;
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
  parkingLots: ParkingLotDef[];
  overheadSigns: OverheadSignDef[];
  ramps: StuntRampDef[];
  parks: Array<{ x: number; z: number; width: number; depth: number; name: string }>;
  sidewalkWalkers: Array<{ startX: number; startZ: number; endX: number; endZ: number }>;
}

const AUTHENTIC_JOPLIN_SIGNS = [
  "FRED & RED'S",
  'PEARL BROTHERS',
  'BOOKHOUSE CINEMA',
  'CANDY HOUSE',
  'SPIVA ARTS',
  'ROUTE 66 COFFEE',
  'MAIN ST ANTIQUES',
  'JOPLIN HARDWARE',
];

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

export function buildJoplinWorldLayout(era: '2010' | '2026'): JoplinWorldLayout {
  const roads: RoadSegment[] = [
    // Major North-South corridors
    makeRoad('Main St', 37.108, -94.5133, 37.032, -94.5133, 18.0, true),
    makeRoad('Joplin Ave', 37.098, -94.5150, 37.055, -94.5150, 12.0, false),
    makeRoad('Virginia Ave', 37.098, -94.5116, 37.055, -94.5116, 12.0, false),
    makeRoad('Wall Ave', 37.098, -94.5166, 37.055, -94.5166, 11.5, false),
    makeRoad('Maiden Ln', 37.104, -94.5256, 37.046, -94.5256, 14.5, true),
    makeRoad('Schifferdecker Ave', 37.108, -94.5444, 37.035, -94.5444, 15.0, true),
    makeRoad('Rangeline Rd', 37.114, -94.4773, 37.038, -94.4773, 19.0, true),
    makeRoad('Duquesne Rd', 37.110, -94.4586, 37.048, -94.4586, 14.5, true),

    // Major East-West corridors
    makeRoad('Newman Rd', 37.0947, -94.558, 37.0947, -94.442, 14.5, true),
    makeRoad('Broadway St', 37.0879, -94.532, 37.0879, -94.492, 13.5, true),
    makeRoad('4th St', 37.0842, -94.558, 37.0842, -94.442, 14.5, true),
    makeRoad('6th St', 37.0834, -94.532, 37.0834, -94.492, 12.0, false),
    makeRoad('7th St (Route 66)', 37.0826, -94.568, 37.0826, -94.442, 16.5, true),
    makeRoad('15th St', 37.0758, -94.558, 37.0758, -94.445, 13.5, true),
    makeRoad('20th St', 37.0714, -94.562, 37.0714, -94.442, 15.0, true),
    makeRoad('26th St', 37.0642, -94.562, 37.0642, -94.442, 14.5, true),
    makeRoad('32nd St', 37.0566, -94.568, 37.0566, -94.442, 16.5, true),
    makeRoad('Shoal Creek Dr', 37.0378, -94.562, 37.0378, -94.510, 12.5, true),
  ];

  // Key hero landmark exclusion zones so generic boxes NEVER overwrite our hand-built landmarks!
  const cunn = latLngToWorld(37.0642, -94.5256);
  const sch = latLngToWorld(37.0897, -94.5444);
  const mural = latLngToWorld(37.0826, -94.5133);
  const cityHall = latLngToWorld(37.0834, -94.5133);
  const depot = latLngToWorld(37.0879, -94.5133);
  const mssu = latLngToWorld(37.0947, -94.4586);
  const rlX = latLngToWorld(37.0806, -94.4773).x;
  const r7 = mural.z;
  const z4 = latLngToWorld(37.0842, -94.5133).z;
  const z20 = latLngToWorld(37.0714, -94.5133).z;
  const z26 = latLngToWorld(37.0642, -94.5133).z;
  const z32 = latLngToWorld(37.0566, -94.5133).z;
  const maidenX = latLngToWorld(37.0642, -94.5256).x;

  const cunnTowerOrigin = latLngToWorld(37.0642, -94.5252);
  const reservedZones = [
    { x: mural.x - 36, z: mural.z + 32, r: 44 }, // Route 66 Mural Park
    { x: cityHall.x + 34, z: cityHall.z - 22, r: 40 }, // Joplin City Hall / Newman Bldg
    { x: depot.x - 42, z: depot.z - 12, r: 58 }, // Historic Union Depot
    { x: mssu.x, z: mssu.z - 30, r: 66 }, // MSSU clocktower
    { x: cunnTowerOrigin.x + 92, z: cunnTowerOrigin.z + 18, r: 54 }, // St John's (2010) / Mercy (2026) skyline slot
  ];

  const parks = [
    { x: cunn.x, z: cunn.z, width: 170, depth: 150, name: 'Cunningham Park' },
    { x: sch.x, z: sch.z, width: 210, depth: 180, name: 'Schifferdecker Park' },
    { x: mural.x - 34, z: mural.z + 30, width: 52, depth: 46, name: 'Route 66 Mural Park' },
  ];

  const buildings: BuildingFootprint[] = [];
  const parkingLots: ParkingLotDef[] = [];
  let id = 1;
  let signIdx = 0;

  const isReserved = (x: number, z: number, pad: number): boolean => {
    for (const rz of reservedZones) {
      if (Math.hypot(x - rz.x, z - rz.z) < rz.r + pad) return true;
    }
    return false;
  };

  const addIfClearOfRoads = (b: BuildingFootprint): boolean => {
    if (isReserved(b.x, b.z, Math.max(b.width, b.depth) * 0.35)) return false;
    for (const r of roads) {
      const rx = r.endX - r.startX;
      const rz = r.endZ - r.startZ;
      const lenSq = rx * rx + rz * rz;
      const t = Math.max(0, Math.min(1, ((b.x - r.startX) * rx + (b.z - r.startZ) * rz) / lenSq));
      const px = r.startX + t * rx;
      const pz = r.startZ + t * rz;
      const d = Math.hypot(b.x - px, b.z - pz);
      const minClear = r.width * 0.5 + Math.max(b.width, b.depth) * 0.45 + 5.5;
      if (d < minClear) return false;
    }
    for (const pk of parks) {
      if (Math.abs(b.x - pk.x) < pk.width * 0.5 + 10 && Math.abs(b.z - pk.z) < pk.depth * 0.5 + 10) {
        return false;
      }
    }
    buildings.push(b);
    return true;
  };

  // Hand-crafted Downtown Main St (4th St to 7th St) with authentic transom signs & alley gaps!
  const heroMainSlots: Array<{ z: number; side: -1 | 1; stories: number; label: string; facade: number; stepped?: boolean }> = [
    { z: 18, side: -1, stories: 3, label: "FRED & RED'S", facade: 0, stepped: true },
    { z: 54, side: -1, stories: 2, label: 'PEARL BROTHERS', facade: 3, stepped: false },
    { z: 112, side: -1, stories: 4, label: 'BOOKHOUSE CINEMA', facade: 4, stepped: true },
    { z: 146, side: -1, stories: 2, label: 'CANDY HOUSE', facade: 1, stepped: true },
    { z: 22, side: 1, stories: 3, label: 'SPIVA ARTS', facade: 1, stepped: true },
    { z: 58, side: 1, stories: 2, label: 'ROUTE 66 COFFEE', facade: 0, stepped: false },
    { z: 116, side: 1, stories: 3, label: 'MAIN ST ANTIQUES', facade: 5, stepped: true },
    { z: 148, side: 1, stories: 2, label: 'JOPLIN HARDWARE', facade: 3, stepped: false },
  ];
  for (const hs of heroMainSlots) {
    addIfClearOfRoads({
      id: id++,
      kind: 'downtown',
      facing: hs.side < 0 ? 'e' : 'w',
      x: hs.side * 31,
      z: hs.z,
      width: 22,
      depth: 24,
      height: hs.stories * 4.2 + 2.2,
      facadeIdx: hs.facade,
      steppedParapet: hs.stepped,
      neonLabel: hs.label,
    });
  }

  // Remaining Downtown Main St: varied 1-4 story Midwest silhouettes + open gravel/asphalt parking lots!
  for (let z = -340; z <= 560; z += 46) {
    if (z >= 0 && z <= 170) continue; // preserve hand-crafted 4th–7th St hero blocks
    for (const side of [-1, 1]) {
      const lotRoll = hash(z * 1.9 + side * 37);
      const bx = side * 42;
      if (isReserved(bx, z, 18)) continue;

      if (lotRoll < 0.2) {
        parkingLots.push({ x: bx, z, width: 32, depth: 34 });
        continue;
      }

      const stories = 1 + Math.floor(hash(z * 2.7 + side * 11) * 4); // 1 to 4 stories!
      const bw = 24 + hash(z + side * 13) * 14;
      const bd = 26 + hash(z * 1.7 + side) * 12;
      const bh = stories * 4.2 + 2.2;
      addIfClearOfRoads({
        id: id++,
        kind: 'downtown',
        facing: side < 0 ? 'e' : 'w',
        x: bx,
        z,
        width: bw,
        depth: bd,
        height: bh,
        facadeIdx: Math.abs(Math.round(z / 46 + (side > 0 ? 3 : 0))) % 6,
        steppedParapet: hash(z + side * 41) > 0.48,
        neonLabel: hash(z + side * 29) > 0.45 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
      });
    }
  }

  // 7th St (Historic Route 66) storefronts + open lots
  for (let x = -1100; x <= 2900; x += 72) {
    if (Math.abs(x) < 100) continue;
    for (const side of [-1, 1]) {
      const bx = x;
      const bz = r7 + side * 36;
      if (hash(x * 0.7 + side * 19) < 0.18) {
        parkingLots.push({ x: bx, z: bz, width: 38, depth: 26 });
        continue;
      }
      const stories = Math.abs(x) < 420 ? 1 + Math.floor(hash(x * 1.3 + side) * 3) : 1;
      addIfClearOfRoads({
        id: id++,
        kind: Math.abs(x) < 420 ? 'downtown' : 'commercial',
        facing: side < 0 ? 's' : 'n',
        x: bx,
        z: bz,
        width: 34 + hash(x + side) * 18,
        depth: 22 + hash(x * 0.7 + side) * 10,
        height: stories * 4.2 + 2.8,
        facadeIdx: id % 6,
        steppedParapet: Math.abs(x) < 420 && hash(x + side * 23) > 0.5,
        neonLabel: hash(x + side * 17) > 0.58 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
      });
    }
  }

  // Rangeline Road Midwest strip-mall plazas with wide paved parking lots!
  for (let z = -1200; z <= 1800; z += 92) {
    for (const side of [-1, 1]) {
      const px = rlX + side * 24;
      parkingLots.push({ x: px, z, width: 22, depth: 62 });
      addIfClearOfRoads({
        id: id++,
        kind: 'commercial',
        x: rlX + side * 52,
        z,
        width: 30,
        depth: 58,
        height: 7.4 + hash(z + side * 3) * 4.5,
        facadeIdx: (id + 2) % 6,
        neonLabel: hash(z + side * 11) > 0.48 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
      });
    }
  }

  // 20th / 26th St corridor — visibly denser classic blocks in 2010 mode!
  const stepX = era === '2010' ? 50 : 88;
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
          height: era === '2010' ? 6.2 + hash(x + bandZ) * 4.5 : 7.5 + hash(x + bandZ) * 5,
          facadeIdx: id % 6,
        });
      }
    }
  }

  // Green overhead traffic-signal street signs at major Joplin intersections!
  const overheadSigns: OverheadSignDef[] = [
    { x: 0, z: z4, axis: 'ns', label: '4TH ST • MAIN ST', roadWidth: 18 },
    { x: 0, z: r7, axis: 'ns', label: '7TH ST • ROUTE 66', roadWidth: 18 },
    { x: 0, z: z20, axis: 'ns', label: '20TH ST • MAIN ST', roadWidth: 18 },
    { x: 0, z: z26, axis: 'ns', label: '26TH ST • MAIN ST', roadWidth: 18 },
    { x: 0, z: z32, axis: 'ns', label: '32ND ST • MAIN ST', roadWidth: 18 },
    { x: rlX, z: r7, axis: 'ns', label: 'RANGELINE RD • 7TH', roadWidth: 19 },
    { x: rlX, z: z20, axis: 'ns', label: '20TH ST • RANGELINE', roadWidth: 19 },
    { x: rlX, z: z32, axis: 'ns', label: '32ND ST • RANGELINE', roadWidth: 19 },
    { x: maidenX, z: z26, axis: 'ew', label: 'MAIDEN LN • 26TH ST', roadWidth: 14.5 },
    { x: 0, z: depot.z, axis: 'ns', label: 'MAIN ST • BROADWAY', roadWidth: 18 },
  ];

  // Glowing Route 66 Stunt Ramps
  const ramps: StuntRampDef[] = [
    { x: 0, z: 120, headingRad: Math.PI, width: 9.5, length: 14, height: 3.1 },
    { x: 0, z: -130, headingRad: 0, width: 9.5, length: 14, height: 3.1 },
    { x: 240, z: r7, headingRad: Math.PI / 2, width: 9.5, length: 14, height: 3.2 },
    { x: rlX, z: r7 + 260, headingRad: 0, width: 10.5, length: 15, height: 3.4 },
  ];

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

  return { roads, buildings, parkingLots, overheadSigns, ramps, parks, sidewalkWalkers };
}
