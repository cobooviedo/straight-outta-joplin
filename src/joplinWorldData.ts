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
  facing: 'n' | 's' | 'e' | 'w';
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
  'JOPLIN, MO • EST. 1873',
  'HISTORIC ROUTE 66',
  "FRED & RED'S CHILI",
  'BOOKHOUSE CINEMA',
  'CANDY HOUSE GOURMET',
  'PEARL BROTHERS',
  'SPIVA ARTS',
  'FOUR STATE AREA',
  'SHOW-ME STATE',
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

  // Key hero landmark coordinates & exclusion zones
  const cunn = latLngToWorld(37.0642, -94.5256);
  const sch = latLngToWorld(37.0897, -94.5444);
  const mural = latLngToWorld(37.0826, -94.5133);
  const cityHall = latLngToWorld(37.0834, -94.5133);
  const depot = latLngToWorld(37.0879, -94.5133);
  const mssu = latLngToWorld(37.0947, -94.4586);
  const rlX = latLngToWorld(37.0806, -94.4773).x;
  const joplinAveX = latLngToWorld(37.0842, -94.5150).x;
  const virginiaAveX = latLngToWorld(37.0842, -94.5116).x;
  const wallAveX = latLngToWorld(37.0842, -94.5166).x;
  const maidenX = cunn.x;
  const schiffX = sch.x;

  const rNewman = latLngToWorld(37.0947, -94.5133).z;
  const r4 = latLngToWorld(37.0842, -94.5133).z;
  const r7 = mural.z;
  const r15 = latLngToWorld(37.0758, -94.5133).z;
  const r20 = latLngToWorld(37.0714, -94.5133).z;
  const r26 = latLngToWorld(37.0642, -94.5133).z;
  const r32 = latLngToWorld(37.0566, -94.5133).z;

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

  const isClearOfRoadsAndParks = (x: number, z: number, width: number, depth: number, roadPad = 4.5): boolean => {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    if (isReserved(x, z, Math.max(hw, hd) * 0.6)) return false;
    for (const r of roads) {
      const rx = r.endX - r.startX;
      const rz = r.endZ - r.startZ;
      const lenSq = rx * rx + rz * rz;
      const t = Math.max(0, Math.min(1, ((x - r.startX) * rx + (z - r.startZ) * rz) / lenSq));
      const px = r.startX + t * rx;
      const pz = r.startZ + t * rz;
      const isNS = Math.abs(r.dirZ) > Math.abs(r.dirX);
      const ext = isNS ? hw : hd;
      if (Math.hypot(x - px, z - pz) < r.width * 0.5 + ext + roadPad) return false;
    }
    for (const pk of parks) {
      if (Math.abs(x - pk.x) < pk.width * 0.5 + hw + 6 && Math.abs(z - pk.z) < pk.depth * 0.5 + hd + 6) {
        return false;
      }
    }
    return true;
  };

  const addIfClear = (b: BuildingFootprint, roadPad = 4.5): boolean => {
    if (!isClearOfRoadsAndParks(b.x, b.z, b.width, b.depth, roadPad)) return false;
    // Prevent overlapping previously placed buildings
    for (const o of buildings) {
      if (
        Math.abs(b.x - o.x) < (b.width + o.width) * 0.5 + 1.8 &&
        Math.abs(b.z - o.z) < (b.depth + o.depth) * 0.5 + 1.8
      ) {
        return false;
      }
    }
    buildings.push(b);
    return true;
  };

  const addLotIfClear = (x: number, z: number, width: number, depth: number): void => {
    if (!isClearOfRoadsAndParks(x, z, width, depth, 2.5)) return;
    parkingLots.push({ x, z, width, depth });
  };

  // ========== 1. DENSE DOWNTOWN MAIN ST (varied 1–4 story brick storefronts!) ==========
  for (let z = -540; z <= 940; z += 38) {
    for (const side of [-1, 1]) {
      const lotRoll = hash(z * 1.9 + side * 37);
      const bx = side * 32;
      if (lotRoll < 0.14) {
        addLotIfClear(bx, z, 24, 30);
        continue;
      }
      const stories = 1 + Math.floor(hash(z * 2.7 + side * 11) * 4);
      const bw = 20 + hash(z + side * 13) * 8;
      const bd = 26 + hash(z * 1.7 + side) * 8;
      addIfClear({
        id: id++,
        kind: 'downtown',
        facing: side < 0 ? 'e' : 'w',
        x: bx,
        z,
        width: bw,
        depth: bd,
        height: stories * 4.2 + 2.2,
        facadeIdx: Math.abs(Math.round(z / 38 + (side > 0 ? 3 : 0))) % 6,
        steppedParapet: hash(z + side * 41) > 0.44,
        neonLabel: hash(z + side * 29) > 0.42 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
      });
    }
  }

  // ========== 2. DOWNTOWN SIDE STREETS (Joplin Ave, Virginia Ave, Wall Ave) ==========
  for (const ax of [joplinAveX, virginiaAveX, wallAveX]) {
    for (let z = -340; z <= 580; z += 44) {
      for (const side of [-1, 1]) {
        const bx = ax + side * 24;
        const isHouse = z > 220;
        addIfClear({
          id: id++,
          kind: isHouse ? 'house' : 'downtown',
          facing: side < 0 ? 'e' : 'w',
          x: bx,
          z,
          width: isHouse ? 14 : 18,
          depth: isHouse ? 12 : 24,
          height: isHouse ? 5.2 : 8.5 + Math.floor(hash(z + ax + side) * 3) * 4.0,
          facadeIdx: id % 6,
          steppedParapet: !isHouse && hash(z + side * 19) > 0.5,
          neonLabel: !isHouse && hash(z + ax) > 0.7 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
        });
      }
    }
  }

  // ========== 3. 7TH ST (HISTORIC ROUTE 66) & 4TH ST ==========
  for (const [corZ, kindMain, stepX] of [[r7, 'downtown', 46], [r4, 'downtown', 52]] as const) {
    for (let x = -1150; x <= 2500; x += stepX) {
      if (Math.abs(x) < 75) continue;
      for (const side of [-1, 1]) {
        const bz = corZ + side * 28;
        if (hash(x * 0.7 + side * 19 + corZ) < 0.14) {
          addLotIfClear(x, bz, 30, 20);
          continue;
        }
        const isCore = Math.abs(x) < 480;
        const isEastCommercial = x > 480;
        const bKind = isCore ? kindMain : isEastCommercial ? 'commercial' : 'house';
        addIfClear({
          id: id++,
          kind: bKind,
          facing: side < 0 ? 's' : 'n',
          x,
          z: bz,
          width: bKind === 'house' ? 14 : 28 + hash(x + side) * 10,
          depth: bKind === 'house' ? 12 : 20,
          height: bKind === 'house' ? 5.2 : (isCore ? 8.5 + Math.floor(hash(x * 1.3 + side) * 3) * 4.0 : 7.6),
          facadeIdx: id % 6,
          steppedParapet: bKind === 'downtown' && hash(x + side * 23) > 0.45,
          neonLabel: bKind !== 'house' && hash(x + side * 17) > 0.56 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
        });
      }
    }
  }

  // ========== 4. RANGELINE ROAD COMMERCIAL STRIP PLAZAS + PARKING LOTS ==========
  for (let z = -1200; z <= 1800; z += 76) {
    for (const side of [-1, 1]) {
      const px = rlX + side * 24;
      addLotIfClear(px, z, 20, 56);
      addIfClear({
        id: id++,
        kind: 'commercial',
        facing: side < 0 ? 'e' : 'w',
        x: rlX + side * 52,
        z,
        width: 28,
        depth: 54,
        height: 7.4 + hash(z + side * 3) * 3.8,
        facadeIdx: (id + 2) % 6,
        neonLabel: hash(z + side * 11) > 0.4 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
      });
    }
  }

  // ========== 5. 15TH ST & 32ND ST COMMERCIAL / WAREHOUSE CORRIDORS ==========
  for (const corZ of [r15, r32]) {
    for (let x = -1350; x <= 2600; x += 68) {
      for (const side of [-1, 1]) {
        const bz = corZ + side * 34;
        if (hash(x * 0.5 + corZ + side) < 0.2) {
          addLotIfClear(x, corZ + side * 24, 34, 18);
          continue;
        }
        addIfClear({
          id: id++,
          kind: 'commercial',
          facing: side < 0 ? 's' : 'n',
          x,
          z: bz,
          width: 34 + hash(x + corZ) * 14,
          depth: 22,
          height: 7.0 + hash(x * 0.9 + side) * 3.5,
          facadeIdx: (id + 3) % 6,
          neonLabel: hash(x + side * 7) > 0.62 ? AUTHENTIC_JOPLIN_SIGNS[signIdx++ % AUTHENTIC_JOPLIN_SIGNS.length] : undefined,
        });
      }
    }
  }

  // ========== 6. RESIDENTIAL MIDWEST HOUSES (20th St, 26th St, Maiden Ln, Schifferdecker, Newman Rd) ==========
  const ewStep = era === '2010' ? 32 : 42;
  for (const bandZ of [r20, r26, rNewman]) {
    for (let x = -1650; x <= 2500; x += ewStep) {
      for (const side of [-1, 1]) {
        if (era === '2026' && bandZ !== rNewman && Math.hypot(x - cunn.x, bandZ + side * 26 - cunn.z) < 195) continue;
        addIfClear({
          id: id++,
          kind: 'house',
          facing: side < 0 ? 's' : 'n',
          x,
          z: bandZ + side * 26,
          width: 13 + hash(x + bandZ) * 4,
          depth: 11 + hash(x * 1.1 + side) * 3,
          height: 5.0 + hash(x + side * 5) * 1.4,
          facadeIdx: id % 6,
        }, 6.0);
      }
    }
  }
  for (const corX of [maidenX, schiffX]) {
    for (let z = -900; z <= 1350; z += 40) {
      for (const side of [-1, 1]) {
        addIfClear({
          id: id++,
          kind: 'house',
          facing: side < 0 ? 'e' : 'w',
          x: corX + side * 26,
          z,
          width: 12 + hash(z + corX) * 3,
          depth: 14 + hash(z * 1.2 + side) * 3,
          height: 5.0 + hash(z + side * 3) * 1.2,
          facadeIdx: id % 6,
        }, 6.0);
      }
    }
  }

  // Green overhead traffic-signal street signs at major Joplin intersections!
  const overheadSigns: OverheadSignDef[] = [
    { x: 0, z: r4, axis: 'ns', label: '4TH ST • MAIN ST', roadWidth: 18 },
    { x: 0, z: r7, axis: 'ns', label: '7TH ST • ROUTE 66', roadWidth: 18 },
    { x: 0, z: r20, axis: 'ns', label: '20TH ST • MAIN ST', roadWidth: 18 },
    { x: 0, z: r26, axis: 'ns', label: '26TH ST • MAIN ST', roadWidth: 18 },
    { x: 0, z: r32, axis: 'ns', label: '32ND ST • MAIN ST', roadWidth: 18 },
    { x: rlX, z: r7, axis: 'ns', label: 'RANGELINE RD • 7TH', roadWidth: 19 },
    { x: rlX, z: r20, axis: 'ns', label: '20TH ST • RANGELINE', roadWidth: 19 },
    { x: rlX, z: r32, axis: 'ns', label: '32ND ST • RANGELINE', roadWidth: 19 },
    { x: maidenX, z: r26, axis: 'ew', label: 'MAIDEN LN • 26TH ST', roadWidth: 14.5 },
    { x: 0, z: depot.z, axis: 'ns', label: 'MAIN ST • BROADWAY', roadWidth: 18 },
  ];

  // Route 66 Stunt Ramps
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
