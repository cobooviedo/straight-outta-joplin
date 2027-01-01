import * as THREE from 'three';
import { HIGHVIEW_HOUSE_ANCHOR } from './constants';
import { latLngToWorld } from './geo';
import type { JoplinWorldLayout } from './joplinWorldData';
import {
  fetchOsmCellForWorld,
  getCachedOsmCell,
  type OsmBuilding,
  type OsmCellData,
  type OsmStreetSign,
} from './osmChunkFetcher';
import { createNeonSignTexture, createSidingPbrMaps, createStreetBladeTexture } from './pbrTextures';
import { loadChunkSatelliteTexture } from './satelliteTiles';

export interface ChunkCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface StreamedChunk {
  cx: number;
  cz: number;
  group: THREE.Group;
  buildingsGroup: THREE.Group;
  satMat: THREE.MeshStandardMaterial;
  satTex: THREE.CanvasTexture | null;
  hasRealOsm: boolean;
  colliders: ChunkCollider[];
  disposed: boolean;
}

const CHUNK_SIZE = 160;
const CHUNK_RADIUS = 2; // 5x5 active grid = 800m x 800m around the player!

function chunkHash(a: number, b: number, c: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Scales `THREE.ExtrudeGeometry` world-meter UVs to realistic facade/siding tile sizes
 * so brick mortar, window bays, and clapboard siding never micro-tile every 1 meter!
 */
function scaleExtrudeUvs(geo: THREE.BufferGeometry, uMeters: number, vMeters: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / uMeters, uv.getY(i) / vMeters);
  }
  uv.needsUpdate = true;
}

/**
 * Step 4 Hybrid Real-Joplin Chunk Streamer (`160m x 160m`, `5x5` grid):
 * - Drapes crisp Esri World Imagery satellite tiles (LinearMipmapLinearFilter + anisotropy)
 *   directly onto each chunk's ground plane (`y = 0.015`) so real Joplin parking lots,
 *   driveways, yards, baseball fields, alleys, and Shoal Creek show under 3D shadows!
 * - Queries Overpass API (localStorage cached + rate-limit backoff) for real Joplin OSM
 *   building footprints, `name` business signs, and intersecting named street-name poles.
 * - Falls back seamlessly to procedural Midwest blocks while OSM loads or if throttled.
 * - Keeps hand-built landmarks and Downtown Main St taking strict priority (never double-stacks!).
 */
export class JoplinChunkStreamer {
  public readonly root = new THREE.Group();
  private readonly chunks = new Map<string, StreamedChunk>();
  private layout: JoplinWorldLayout | null = null;
  private staticColliders: ChunkCollider[] = [];
  private reservedZones: Array<{ x: number; z: number; r: number }> = [];
  private lastCx = 99999;
  private lastCz = 99999;
  private era: '2010' | '2026' = '2026';

  // Shared materials (zero GPU churn on eviction)
  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly sidewalkMat: THREE.MeshStandardMaterial;
  private readonly facadeMats: THREE.MeshStandardMaterial[];
  private readonly curbMat = new THREE.MeshStandardMaterial({ color: 0x9b9b94, roughness: 0.92, metalness: 0.02 });
  private readonly woodPoleMat = new THREE.MeshStandardMaterial({ color: 0x4f3d2d, roughness: 0.94, metalness: 0.02 });
  private readonly steelPoleMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.55, metalness: 0.68 });
  private readonly trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2b, roughness: 0.94 });
  private readonly foliageMats = [
    new THREE.MeshStandardMaterial({ color: 0x3f5734, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x4c6139, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x5d5a34, roughness: 0.92, flatShading: true }),
  ];
  private readonly sidingMats: THREE.MeshStandardMaterial[];
  private readonly roofMats = [0x3d3a37, 0x4b423a, 0x363b40, 0x563f38].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, metalness: 0.02 }),
  );
  private readonly awningMats = [0x6e3430, 0x344d5e, 0x3e5740, 0x8a6f35, 0x5c463b].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.08 }),
  );
  private readonly stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0x9e978a, roughness: 0.88, metalness: 0.04 });
  private readonly corniceMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.84, metalness: 0.1 });
  private readonly hvacMat = new THREE.MeshStandardMaterial({ color: 0x767b80, roughness: 0.65, metalness: 0.48 });
  private readonly glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1a2634, roughness: 0.08, metalness: 0.82, clearcoat: 1.0 });
  private readonly doorMat = new THREE.MeshStandardMaterial({ color: 0x3f2e24, roughness: 0.76, metalness: 0.12 });
  private readonly porchWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c7264, roughness: 0.9 });
  private readonly chimneyMat = new THREE.MeshStandardMaterial({ color: 0x6e3d33, roughness: 0.9 });
  private readonly fallbackSatMat = new THREE.MeshStandardMaterial({ color: 0x4b5344, roughness: 0.96, metalness: 0.01 });

  private readonly signMatCache = new Map<string, THREE.MeshBasicMaterial>();
  private readonly bladeMatCache = new Map<string, THREE.MeshBasicMaterial>();

  // Shared geometries
  private readonly satPlaneGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE);
  private readonly poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 10.2, 5);
  private readonly crossGeo = new THREE.BoxGeometry(0.16, 0.16, 2.4);
  private readonly streetPoleGeo = new THREE.CylinderGeometry(0.08, 0.11, 3.8, 6);
  private readonly bladeGeo = new THREE.BoxGeometry(2.6, 0.48, 0.08);
  private readonly trunkGeo = new THREE.CylinderGeometry(0.32, 0.46, 4.0, 5);
  private readonly crownGeo = new THREE.DodecahedronGeometry(3.4, 0);
  private readonly roadStripNSGeo = new THREE.PlaneGeometry(9.2, CHUNK_SIZE);
  private readonly roadStripEWGeo = new THREE.PlaneGeometry(CHUNK_SIZE, 9.2);
  private readonly swStripNSGeo = new THREE.PlaneGeometry(13.6, CHUNK_SIZE);
  private readonly swStripEWGeo = new THREE.PlaneGeometry(CHUNK_SIZE, 13.6);
  private readonly curbStripNSGeo = new THREE.BoxGeometry(0.34, 0.14, CHUNK_SIZE);
  private readonly curbStripEWGeo = new THREE.BoxGeometry(CHUNK_SIZE, 0.14, 0.34);
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly gableRoofGeo: THREE.BufferGeometry;

  constructor(
    roadMat: THREE.MeshStandardMaterial,
    sidewalkMat: THREE.MeshStandardMaterial,
    facadeMats: THREE.MeshStandardMaterial[],
  ) {
    this.roadMat = roadMat;
    this.sidewalkMat = sidewalkMat;
    this.facadeMats = facadeMats;

    const sidingPalette: Array<[string, string]> = [
      ['#b4aea2', '#dfd8c8'],
      ['#98a29c', '#d8dbd2'],
      ['#8c8478', '#cfc7b8'],
      ['#a6907c', '#e0d6c6'],
      ['#7e8991', '#d2d6d8'],
      ['#967262', '#ddd4c8'],
    ];
    this.sidingMats = sidingPalette.map(([base, trim], idx) => {
      const m = createSidingPbrMaps(base, trim, idx);
      return new THREE.MeshStandardMaterial({
        map: m.map,
        normalMap: m.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: m.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      });
    });

    const shape = new THREE.Shape();
    shape.moveTo(-0.56, 0);
    shape.lineTo(0, 1);
    shape.lineTo(0.56, 0);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 1.08, bevelEnabled: false });
    g.translate(0, 0, -0.54);
    this.gableRoofGeo = g;
  }

  private getBusinessSignMat(name: string): THREE.MeshBasicMaterial {
    const key = name.trim().toUpperCase().slice(0, 22);
    const cached = this.signMatCache.get(key);
    if (cached) return cached;
    const palette = ['#9c3c36', '#3b6d75', '#a88438', '#8c5236', '#4a6b85'];
    const mat = new THREE.MeshBasicMaterial({
      map: createNeonSignTexture(key, palette[key.length % palette.length]),
    });
    this.signMatCache.set(key, mat);
    return mat;
  }

  private getBladeMat(streetName: string): THREE.MeshBasicMaterial {
    const key = streetName.trim().toUpperCase();
    const cached = this.bladeMatCache.get(key);
    if (cached) return cached;
    const mat = new THREE.MeshBasicMaterial({ map: createStreetBladeTexture(streetName) });
    this.bladeMatCache.set(key, mat);
    return mat;
  }

  public configure(
    era: '2010' | '2026',
    layout: JoplinWorldLayout,
    staticColliders: ChunkCollider[],
    playerX: number,
    playerZ: number,
  ): void {
    this.era = era;
    this.layout = layout;
    this.staticColliders = staticColliders;

    const mural = latLngToWorld(37.0826, -94.5133);
    const cityHall = latLngToWorld(37.0834, -94.5133);
    const depot = latLngToWorld(37.0879, -94.5133);
    const mssu = latLngToWorld(37.0947, -94.4586);
    const cunnTower = latLngToWorld(37.0642, -94.5252);
    const grandFalls = latLngToWorld(37.0378, -94.5425);
    const highview = latLngToWorld(HIGHVIEW_HOUSE_ANCHOR.lat, HIGHVIEW_HOUSE_ANCHOR.lng);
    this.reservedZones = [
      { x: mural.x - 36, z: mural.z + 32, r: 52 },
      { x: cityHall.x + 34, z: cityHall.z - 22, r: 46 },
      { x: depot.x - 42, z: depot.z - 12, r: 64 },
      { x: mssu.x, z: mssu.z - 30, r: 78 },
      { x: cunnTower.x + 92, z: cunnTower.z + 18, r: 60 },
      { x: grandFalls.x, z: grandFalls.z + 22, r: 95 },
      { x: highview.x, z: highview.z + 4, r: 34 }, // 2020 S Highview Ave house, yard & driveway!
    ];

    this.clearAll();
    this.lastCx = 99999;
    this.lastCz = 99999;
    this.update(playerX, playerZ);
  }

  public clearAll(): void {
    for (const chunk of this.chunks.values()) {
      chunk.disposed = true;
      chunk.satMat.dispose();
      if (chunk.satTex) chunk.satTex.dispose();
      this.root.remove(chunk.group);
    }
    this.chunks.clear();
  }

  public update(playerX: number, playerZ: number): void {
    if (!this.layout) return;
    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);
    if (cx === this.lastCx && cz === this.lastCz) return;
    this.lastCx = cx;
    this.lastCz = cz;

    const needed = new Set<string>();
    for (let dz = -CHUNK_RADIUS; dz <= CHUNK_RADIUS; dz++) {
      for (let dx = -CHUNK_RADIUS; dx <= CHUNK_RADIUS; dx++) {
        const key = `${cx + dx},${cz + dz}`;
        needed.add(key);
        if (!this.chunks.has(key)) {
          const chunk = this.buildChunk(cx + dx, cz + dz);
          this.chunks.set(key, chunk);
          this.root.add(chunk.group);
        }
      }
    }

    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        chunk.disposed = true;
        chunk.satMat.dispose();
        if (chunk.satTex) chunk.satTex.dispose();
        this.root.remove(chunk.group);
        this.chunks.delete(key);
      }
    }
  }

  public checkCollisions(x: number, z: number, radius: number, cb: (c: ChunkCollider) => void): void {
    for (const chunk of this.chunks.values()) {
      const minCX = chunk.cx * CHUNK_SIZE - 24;
      const maxCX = (chunk.cx + 1) * CHUNK_SIZE + 24;
      const minCZ = chunk.cz * CHUNK_SIZE - 24;
      const maxCZ = (chunk.cz + 1) * CHUNK_SIZE + 24;
      if (x + radius < minCX || x - radius > maxCX || z + radius < minCZ || z - radius > maxCZ) continue;
      for (const c of chunk.colliders) {
        if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
          cb(c);
        }
      }
    }
  }

  private isInsidePark(x: number, z: number, pad = 6): boolean {
    if (!this.layout) return false;
    for (const pk of this.layout.parks) {
      if (Math.abs(x - pk.x) < pk.width * 0.5 + pad && Math.abs(z - pk.z) < pk.depth * 0.5 + pad) {
        return true;
      }
    }
    return false;
  }

  private isInsideReserved(x: number, z: number, pad = 0): boolean {
    for (const rz of this.reservedZones) {
      if (Math.hypot(x - rz.x, z - rz.z) < rz.r + pad) return true;
    }
    return false;
  }

  private isNearRoad(x: number, z: number, margin: number): { hit: boolean; isArterial: boolean; dist: number; roadX: number; roadZ: number } {
    if (!this.layout) return { hit: false, isArterial: false, dist: 9999, roadX: x, roadZ: z };
    let bestD = 9999;
    let bestArterial = false;
    let bestPx = x;
    let bestPz = z;
    for (const r of this.layout.roads) {
      const rx = r.endX - r.startX;
      const rz = r.endZ - r.startZ;
      const lenSq = rx * rx + rz * rz;
      const t = Math.max(0, Math.min(1, ((x - r.startX) * rx + (z - r.startZ) * rz) / lenSq));
      const px = r.startX + t * rx;
      const pz = r.startZ + t * rz;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestD) {
        bestD = d;
        bestArterial = r.isArterial;
        bestPx = px;
        bestPz = pz;
      }
      if (d < r.width * 0.5 + margin) {
        return { hit: true, isArterial: r.isArterial, dist: d, roadX: px, roadZ: pz };
      }
    }
    return { hit: false, isArterial: bestArterial, dist: bestD, roadX: bestPx, roadZ: bestPz };
  }

  private overlapsStaticBuilding(x: number, z: number, hw: number, hd: number): boolean {
    for (const c of this.staticColliders) {
      if (x + hw + 2.0 > c.minX && x - hw - 2.0 < c.maxX && z + hd + 2.0 > c.minZ && z - hd - 2.0 < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private buildChunk(cx: number, cz: number): StreamedChunk {
    const group = new THREE.Group();
    const buildingsGroup = new THREE.Group();
    group.add(buildingsGroup);

    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const midX = baseX + CHUNK_SIZE * 0.5;
    const midZ = baseZ + CHUNK_SIZE * 0.5;

    // 1. Real Esri World Imagery satellite ground plane draped at y=0.018 (high-res linear mipmap!)
    // Use a fresh textured MeshStandardMaterial swap on load so Three.js always binds the map shader cleanly!
    const satMat = this.fallbackSatMat.clone();
    const satPlane = new THREE.Mesh(this.satPlaneGeo, satMat);
    satPlane.rotation.x = -Math.PI / 2;
    satPlane.position.set(midX, 0.018, midZ);
    satPlane.receiveShadow = true;
    group.add(satPlane);

    const chunk: StreamedChunk = {
      cx,
      cz,
      group,
      buildingsGroup,
      satMat,
      satTex: null,
      hasRealOsm: false,
      colliders: [],
      disposed: false,
    };

    void loadChunkSatelliteTexture(baseX, baseZ, CHUNK_SIZE).then((tex) => {
      if (!tex || chunk.disposed) {
        tex?.dispose();
        return;
      }
      chunk.satTex = tex;
      const texturedMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: this.era === '2010' ? 0xe0d3bd : 0xffffff,
        roughness: 0.94,
        metalness: 0.01,
      });
      chunk.satMat.dispose();
      chunk.satMat = texturedMat;
      satPlane.material = texturedMat;
    });

    // 2. Populate local chunk immediately (cached OSM if ready, else procedural fallback — zero void!)
    const cachedOsm = getCachedOsmCell(midX, midZ);
    if (cachedOsm && cachedOsm.buildings.length > 0) {
      this.populateFromOsm(chunk, cachedOsm, baseX, baseZ);
    } else {
      this.populateProceduralFallback(chunk, cx, cz, baseX, baseZ, midX, midZ);
      void fetchOsmCellForWorld(midX, midZ).then((osm) => {
        if (!osm || chunk.disposed || chunk.hasRealOsm || osm.buildings.length === 0) return;
        this.populateFromOsm(chunk, osm, baseX, baseZ);
      });
    }

    return chunk;
  }

  private populateFromOsm(
    chunk: StreamedChunk,
    osm: OsmCellData,
    baseX: number,
    baseZ: number,
  ): void {
    chunk.buildingsGroup.clear();
    chunk.colliders = [];
    chunk.hasRealOsm = true;

    const minX = baseX;
    const maxX = baseX + CHUNK_SIZE;
    const minZ = baseZ;
    const maxZ = baseZ + CHUNK_SIZE;

    // Extrude real OSM building footprints strictly within this chunk (skipping hero/Downtown overlaps!)
    for (const b of osm.buildings) {
      if (b.cx < minX || b.cx >= maxX || b.cz < minZ || b.cz >= maxZ) continue;
      if (this.isInsidePark(b.cx, b.cz, 6) || this.isInsideReserved(b.cx, b.cz, 8)) continue;
      if (this.overlapsStaticBuilding(b.cx, b.cz, b.width * 0.42, b.depth * 0.42)) continue;
      // Never spawn a building directly across an arterial road centerline
      if (this.isNearRoad(b.cx, b.cz, 5.5).hit) continue;

      chunk.colliders.push({
        minX: b.cx - b.width * 0.44,
        maxX: b.cx + b.width * 0.44,
        minZ: b.cz - b.depth * 0.44,
        maxZ: b.cz + b.depth * 0.44,
      });

      if (b.kind === 'house') {
        this.addOsmHouse(chunk.buildingsGroup, b);
      } else {
        this.addOsmCommercial(chunk.buildingsGroup, b);
      }
    }

    // Add real OSM green/white street-name poles at intersections (skipping hero gantries)
    for (const ss of osm.streetSigns) {
      if (ss.x < minX || ss.x >= maxX || ss.z < minZ || ss.z >= maxZ) continue;
      if (this.layout?.overheadSigns.some((os) => Math.hypot(os.x - ss.x, os.z - ss.z) < 28)) continue;
      this.addStreetNamePole(chunk.buildingsGroup, ss);
    }
  }

  private addOsmCommercial(group: THREE.Group, b: OsmBuilding): void {
    const shape = new THREE.Shape();
    b.points.forEach((p, idx) => {
      // Shape XY maps to world XZ after rotateX(Math.PI/2) with y -> z
      if (idx === 0) shape.moveTo(p.x - b.cx, p.z - b.cz);
      else shape.lineTo(p.x - b.cx, p.z - b.cz);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
    scaleExtrudeUvs(geo, 14, 14);
    geo.rotateX(Math.PI / 2);
    geo.translate(b.cx, b.height, b.cz);

    const facadeMat = this.facadeMats[Math.abs(b.id) % this.facadeMats.length];
    const mesh = new THREE.Mesh(geo, facadeMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Exact polygon roof parapet cap matching the real OSM footprint!
    const capGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.45, bevelEnabled: false });
    capGeo.rotateX(Math.PI / 2);
    capGeo.translate(b.cx, b.height + 0.42, b.cz);
    const cap = new THREE.Mesh(capGeo, this.corniceMat);
    group.add(cap);

    // Street-facing awning + real Joplin business/church/school storefront sign!
    const roadInfo = this.isNearRoad(b.cx, b.cz, 0);
    const dx = roadInfo.roadX - b.cx;
    const dz = roadInfo.roadZ - b.cz;
    const ang = Math.atan2(dx, dz);
    const faceDist = Math.min(b.width, b.depth) * 0.5 + 0.15;

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(12, Math.max(5.5, b.width * 0.52)), 0.3, 1.9),
      this.awningMats[Math.abs(b.id) % this.awningMats.length],
    );
    awning.position.set(b.cx + Math.sin(ang) * (faceDist + 0.65), Math.min(b.height - 1.4, 3.6), b.cz + Math.cos(ang) * (faceDist + 0.65));
    awning.rotation.set(0.2, ang, 0, 'YXZ');
    group.add(awning);

    if (b.name) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(11, Math.max(5.5, b.width * 0.55)), 1.9, 0.3),
        this.getBusinessSignMat(b.name),
      );
      sign.position.set(b.cx + Math.sin(ang) * (faceDist + 0.25), Math.min(b.height - 0.9, 5.15), b.cz + Math.cos(ang) * (faceDist + 0.25));
      sign.rotation.y = ang;
      group.add(sign);
    }
  }

  private addOsmHouse(group: THREE.Group, b: OsmBuilding): void {
    const idx = Math.abs(b.id);
    const wallMat = this.sidingMats[idx % this.sidingMats.length];
    const roofMat = this.roofMats[idx % this.roofMats.length];
    const wallH = Math.min(5.2, Math.max(3.6, b.height));
    const roofH = 2.6 + (idx % 3) * 0.35;

    // Extrude real footprint for siding wall body with realistic UV scale
    const shape = new THREE.Shape();
    b.points.forEach((p, i) => {
      if (i === 0) shape.moveTo(p.x - b.cx, p.z - b.cz);
      else shape.lineTo(p.x - b.cx, p.z - b.cz);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: wallH, bevelEnabled: false });
    scaleExtrudeUvs(geo, 10, 5.5);
    geo.rotateX(Math.PI / 2);
    geo.translate(b.cx, wallH, b.cz);
    const body = new THREE.Mesh(geo, wallMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Pitched gabled roof sized cleanly over the house's dominant axis
    const roof = new THREE.Mesh(this.gableRoofGeo, roofMat);
    const wideX = b.width >= b.depth;
    if (wideX) {
      roof.scale.set(b.depth * 1.02, roofH, b.width * 0.98);
      roof.rotation.y = Math.PI / 2;
    } else {
      roof.scale.set(b.width * 1.02, roofH, b.depth * 0.98);
    }
    roof.position.set(b.cx, wallH - 0.12, b.cz);
    roof.castShadow = true;
    group.add(roof);

    if (b.name) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 1.3, 0.25),
        this.getBusinessSignMat(b.name),
      );
      sign.position.set(b.cx, 3.2, b.cz + b.depth * 0.54);
      group.add(sign);
    }
  }

  private addStreetNamePole(group: THREE.Group, ss: OsmStreetSign): void {
    const pole = new THREE.Mesh(this.streetPoleGeo, this.steelPoleMat);
    pole.position.set(ss.x + 6.5, 1.9, ss.z + 6.5);
    const bladeA = new THREE.Mesh(this.bladeGeo, this.getBladeMat(ss.streetA));
    bladeA.position.set(ss.x + 6.5, 3.55, ss.z + 6.5);
    const bladeB = new THREE.Mesh(this.bladeGeo, this.getBladeMat(ss.streetB));
    bladeB.position.set(ss.x + 6.5, 3.1, ss.z + 6.5);
    bladeB.rotation.y = Math.PI / 2;
    group.add(pole, bladeA, bladeB);
  }

  private populateProceduralFallback(
    chunk: StreamedChunk,
    cx: number,
    cz: number,
    baseX: number,
    baseZ: number,
    midX: number,
    midZ: number,
  ): void {
    const group = chunk.buildingsGroup;

    // Continuous local neighborhood roads ONLY where not overlapping parks/landmarks/arterials
    const showNS = !this.isInsidePark(baseX, midZ, 2) && !this.isInsideReserved(baseX, midZ, -10) && !this.isNearRoad(baseX, midZ, 12).hit;
    const showEW = !this.isInsidePark(midX, baseZ, 2) && !this.isInsideReserved(midX, baseZ, -10) && !this.isNearRoad(midX, baseZ, 12).hit;

    if (showNS) {
      const sw = new THREE.Mesh(this.swStripNSGeo, this.sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(baseX, 0.026, midZ);
      const rd = new THREE.Mesh(this.roadStripNSGeo, this.roadMat);
      rd.rotation.x = -Math.PI / 2;
      rd.position.set(baseX, 0.044, midZ);
      rd.receiveShadow = true;
      const cL = new THREE.Mesh(this.curbStripNSGeo, this.curbMat);
      cL.position.set(baseX - 4.7, 0.07, midZ);
      const cR = cL.clone();
      cR.position.x = baseX + 4.7;
      group.add(sw, rd, cL, cR);

      for (const pzOff of [42, 118]) {
        const pz = baseZ + pzOff;
        if (this.isNearRoad(baseX - 6.6, pz, 4).hit || this.isInsidePark(baseX - 6.6, pz, 4)) continue;
        const pole = new THREE.Mesh(this.poleGeo, this.woodPoleMat);
        pole.position.set(baseX - 6.6, 5.1, pz);
        const cross = new THREE.Mesh(this.crossGeo, this.woodPoleMat);
        cross.position.set(baseX - 6.6, 9.4, pz);
        cross.rotation.y = Math.PI / 2;
        group.add(pole, cross);
      }
    }

    if (showEW) {
      const sw = new THREE.Mesh(this.swStripEWGeo, this.sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(midX, 0.025, baseZ);
      const rd = new THREE.Mesh(this.roadStripEWGeo, this.roadMat);
      rd.rotation.x = -Math.PI / 2;
      rd.position.set(midX, 0.042, baseZ);
      rd.receiveShadow = true;
      const cN = new THREE.Mesh(this.curbStripEWGeo, this.curbMat);
      cN.position.set(midX, 0.07, baseZ - 4.7);
      const cS = cN.clone();
      cS.position.z = baseZ + 4.7;
      group.add(sw, rd, cN, cS);
    }

    const slotOffsets = [28, 62, 98, 132];
    const placedLocal: ChunkCollider[] = [];

    for (let zi = 0; zi < slotOffsets.length; zi++) {
      for (let xi = 0; xi < slotOffsets.length; xi++) {
        const lx = baseX + slotOffsets[xi];
        const lz = baseZ + slotOffsets[zi];
        const seed = chunkHash(cx * 4 + xi, cz * 4 + zi, this.era === '2010' ? 1 : 2);

        if (seed < 0.09) {
          if (!this.isNearRoad(lx, lz, 8).hit && !this.isInsideReserved(lx, lz, 4)) {
            this.addTree(group, lx, lz, seed * 10);
          }
          continue;
        }
        if (this.isInsidePark(lx, lz, 14) || this.isInsideReserved(lx, lz, 14)) continue;
        const roadCheck = this.isNearRoad(lx, lz, 12.5);
        if (roadCheck.hit) continue;

        const isCommercial = roadCheck.isArterial && roadCheck.dist < 56;
        const bw = isCommercial ? 18 + seed * 7 : 11 + seed * 3.5;
        const bd = isCommercial ? 16 + chunkHash(xi, zi, cx) * 7 : 10.5 + chunkHash(cz, xi, zi) * 3;
        const hw = bw * 0.5;
        const hd = bd * 0.5;

        if (this.isNearRoad(lx, lz, Math.max(hw, hd) + 3.5).hit) continue;
        if (this.overlapsStaticBuilding(lx, lz, hw, hd)) continue;
        if (placedLocal.some((p) => lx + hw + 2 > p.minX && lx - hw - 2 < p.maxX && lz + hd + 2 > p.minZ && lz - hd - 2 < p.maxZ)) {
          continue;
        }

        const col = { minX: lx - hw, maxX: lx + hw, minZ: lz - hd, maxZ: lz + hd };
        placedLocal.push(col);
        chunk.colliders.push(col);

        const idx = Math.floor(seed * 997);
        if (isCommercial) {
          const h = (1 + (idx % 3)) * 4.0 + 2.2;
          this.addCommercialBuilding(group, lx, lz, bw, bd, h, idx, zi <= 1 ? 'n' : 's');
        } else {
          // Real satellite yards & driveways show cleanly right underneath each fallback house!
          this.addResidentialHouse(group, lx, lz, bw, bd, idx, xi === 0 ? 'w' : xi === 3 ? 'e' : zi <= 1 ? 'n' : 's');
          if (seed > 0.36) {
            const tx = lx + (xi % 2 === 0 ? hw + 3.8 : -(hw + 3.8));
            const tz = lz + (zi % 2 === 0 ? -3.0 : 3.0);
            if (!this.isNearRoad(tx, tz, 4).hit && !this.overlapsStaticBuilding(tx, tz, 2, 2)) {
              this.addTree(group, tx, tz, idx + 3);
            }
          }
        }
      }
    }
  }

  private addTree(group: THREE.Group, x: number, z: number, seedIdx: number): void {
    const s = 0.85 + (Math.abs(Math.floor(seedIdx)) % 4) * 0.14;
    const trunk = new THREE.Mesh(this.trunkGeo, this.trunkMat);
    trunk.position.set(x, 2.0 * s, z);
    trunk.scale.setScalar(s);
    const crown = new THREE.Mesh(this.crownGeo, this.foliageMats[Math.abs(Math.floor(seedIdx)) % this.foliageMats.length]);
    crown.position.set(x, 5.8 * s, z);
    crown.scale.setScalar(s);
    group.add(trunk, crown);
  }

  private addCommercialBuilding(
    group: THREE.Group,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    idx: number,
    facing: 'n' | 's',
  ): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (facing === 'n') g.rotation.y = Math.PI;

    const body = new THREE.Mesh(this.unitBoxGeo, this.facadeMats[idx % this.facadeMats.length]);
    body.scale.set(w, h, d);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    const wt = new THREE.Mesh(this.unitBoxGeo, this.stoneTrimMat);
    wt.scale.set(w + 0.45, 0.85, d + 0.45);
    wt.position.y = 0.42;

    const cornice = new THREE.Mesh(this.unitBoxGeo, this.corniceMat);
    cornice.scale.set(w + 0.85, 0.75, d + 0.85);
    cornice.position.y = h + 0.35;

    const awning = new THREE.Mesh(this.unitBoxGeo, this.awningMats[idx % this.awningMats.length]);
    awning.scale.set(w * 0.82, 0.34, 2.1);
    awning.position.set(0, 3.85, d * 0.5 + 0.95);
    awning.rotation.x = 0.22;

    const glass = new THREE.Mesh(this.unitBoxGeo, this.glassMat);
    glass.scale.set(w * 0.78, 2.8, 0.22);
    glass.position.set(0, 1.8, d * 0.5 + 0.04);

    const hvac = new THREE.Mesh(this.unitBoxGeo, this.hvacMat);
    hvac.scale.set(2.8, 1.25, 2.2);
    hvac.position.set((idx % 2 === 0 ? -1 : 1) * w * 0.2, h + 1.3, 0);

    g.add(body, wt, cornice, awning, glass, hvac);
    group.add(g);
  }

  private addResidentialHouse(
    group: THREE.Group,
    x: number,
    z: number,
    w: number,
    d: number,
    idx: number,
    facing: 'n' | 's' | 'e' | 'w',
  ): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (facing === 'n') g.rotation.y = Math.PI;
    else if (facing === 'e') g.rotation.y = Math.PI / 2;
    else if (facing === 'w') g.rotation.y = -Math.PI / 2;

    const isRot = facing === 'e' || facing === 'w';
    const fw = isRot ? d : w;
    const fd = isRot ? w : d;
    const wallH = 4.5 + (idx % 2) * 0.8;
    const roofH = 2.9 + (idx % 3) * 0.35;
    const roofMat = this.roofMats[idx % this.roofMats.length];

    const body = new THREE.Mesh(this.unitBoxGeo, this.sidingMats[idx % this.sidingMats.length]);
    body.scale.set(fw, wallH, fd);
    body.position.y = wallH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(this.gableRoofGeo, roofMat);
    roof.scale.set(fw, roofH, fd);
    roof.position.y = wallH - 0.1;
    roof.castShadow = true;

    const chimney = new THREE.Mesh(this.unitBoxGeo, this.chimneyMat);
    chimney.scale.set(1.0, 2.4, 1.0);
    chimney.position.set(idx % 2 === 0 ? fw * 0.24 : -fw * 0.24, wallH + roofH * 0.72, -fd * 0.12);

    const porchDeck = new THREE.Mesh(this.unitBoxGeo, this.porchWoodMat);
    porchDeck.scale.set(fw * 0.58, 0.34, 2.2);
    porchDeck.position.set(0, 0.2, fd * 0.5 + 1.0);
    const porchRoof = new THREE.Mesh(this.unitBoxGeo, roofMat);
    porchRoof.scale.set(fw * 0.62, 0.22, 2.4);
    porchRoof.position.set(0, 2.95, fd * 0.5 + 1.1);
    porchRoof.rotation.x = 0.2;

    const door = new THREE.Mesh(this.unitBoxGeo, this.doorMat);
    door.scale.set(1.15, 2.2, 0.16);
    door.position.set(0, 1.35, fd * 0.5 + 0.06);

    g.add(body, roof, chimney, porchDeck, porchRoof, door);
    group.add(g);
  }
}
