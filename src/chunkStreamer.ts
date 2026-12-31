import * as THREE from 'three';
import { latLngToWorld } from './geo';
import type { JoplinWorldLayout } from './joplinWorldData';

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
  colliders: ChunkCollider[];
}

const CHUNK_SIZE = 160;
const CHUNK_RADIUS = 2; // 5x5 active grid = 800m x 800m around the player at all times!

function chunkHash(a: number, b: number, c: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Dynamic 5x5 Joplin world chunk streamer (`160m x 160m` chunks).
 * Streams continuous weathered roads, sidewalks, curbs, wooden utility poles,
 * Missouri oak/maple trees, 1-3 story arterial commercial buildings, and
 * pitched-roof residential houses everywhere outside hand-built downtown/landmark zones.
 * Evicts distant chunks outside the 5x5 grid so FPS stays locked at 60!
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

  // Shared materials (never disposed per chunk — zero GPU churn!)
  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly sidewalkMat: THREE.MeshStandardMaterial;
  private readonly curbMat = new THREE.MeshStandardMaterial({ color: 0x9b9b94, roughness: 0.92, metalness: 0.02 });
  private readonly yardMat = new THREE.MeshStandardMaterial({ color: 0x4c583b, roughness: 0.96, metalness: 0.01 });
  private readonly woodPoleMat = new THREE.MeshStandardMaterial({ color: 0x4f3d2d, roughness: 0.94, metalness: 0.02 });
  private readonly trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2b, roughness: 0.94 });
  private readonly foliageMats = [
    new THREE.MeshStandardMaterial({ color: 0x3f5734, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x4c6139, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x5d5a34, roughness: 0.92, flatShading: true }),
  ];
  private readonly sidingMats = [0xb4aea2, 0x9aa39e, 0x8c877c, 0xa89480, 0x7f8a92, 0x9c7b6c].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0.02 }),
  );
  private readonly roofMats = [0x3d3a37, 0x4b423a, 0x363b40, 0x563f38].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, metalness: 0.02 }),
  );
  private readonly awningMats = [0x6e3430, 0x344d5e, 0x3e5740, 0x8a6f35, 0x5c463b].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.08 }),
  );
  private readonly facadeMats: THREE.MeshStandardMaterial[];
  private readonly stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0x9e978a, roughness: 0.88, metalness: 0.04 });
  private readonly corniceMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.84, metalness: 0.1 });
  private readonly hvacMat = new THREE.MeshStandardMaterial({ color: 0x767b80, roughness: 0.65, metalness: 0.48 });
  private readonly glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1f2d3a, roughness: 0.16, metalness: 0.25, clearcoat: 0.8 });
  private readonly doorMat = new THREE.MeshStandardMaterial({ color: 0x3f2e24, roughness: 0.76, metalness: 0.12 });
  private readonly porchWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c7264, roughness: 0.9 });
  private readonly drivewayMat = new THREE.MeshStandardMaterial({ color: 0x737470, roughness: 0.94 });
  private readonly chimneyMat = new THREE.MeshStandardMaterial({ color: 0x6e3d33, roughness: 0.9 });

  // Shared unit/common geometries for fast zero-allocation chunk swaps
  private readonly poleGeo = new THREE.CylinderGeometry(0.16, 0.22, 10.6, 5);
  private readonly crossGeo = new THREE.BoxGeometry(0.18, 0.18, 2.6);
  private readonly trunkGeo = new THREE.CylinderGeometry(0.32, 0.46, 4.0, 5);
  private readonly crownGeo = new THREE.DodecahedronGeometry(3.4, 0);
  private readonly roadStripNSGeo = new THREE.PlaneGeometry(9.4, CHUNK_SIZE);
  private readonly roadStripEWGeo = new THREE.PlaneGeometry(CHUNK_SIZE, 9.4);
  private readonly swStripNSGeo = new THREE.PlaneGeometry(14.8, CHUNK_SIZE);
  private readonly swStripEWGeo = new THREE.PlaneGeometry(CHUNK_SIZE, 14.8);
  private readonly curbStripNSGeo = new THREE.BoxGeometry(0.36, 0.18, CHUNK_SIZE);
  private readonly curbStripEWGeo = new THREE.BoxGeometry(CHUNK_SIZE, 0.18, 0.36);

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

    // Unit pitched gable roof prism (width=1, height=1, depth=1) centered in X/Z, base at y=0
    const shape = new THREE.Shape();
    shape.moveTo(-0.56, 0);
    shape.lineTo(0, 1);
    shape.lineTo(0.56, 0);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 1.08, bevelEnabled: false });
    g.translate(0, 0, -0.54);
    this.gableRoofGeo = g;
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
    this.reservedZones = [
      { x: mural.x - 36, z: mural.z + 32, r: 52 },
      { x: cityHall.x + 34, z: cityHall.z - 22, r: 46 },
      { x: depot.x - 42, z: depot.z - 12, r: 64 },
      { x: mssu.x, z: mssu.z - 30, r: 78 },
      { x: cunnTower.x + 92, z: cunnTower.z + 18, r: 60 },
      { x: grandFalls.x, z: grandFalls.z + 22, r: 95 },
    ];

    this.clearAll();
    this.lastCx = 99999;
    this.lastCz = 99999;
    this.update(playerX, playerZ);
  }

  public clearAll(): void {
    for (const chunk of this.chunks.values()) {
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

    // Recycle chunks outside the 5x5 grid
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.root.remove(chunk.group);
        this.chunks.delete(key);
      }
    }
  }

  public checkCollisions(
    x: number,
    z: number,
    radius: number,
    cb: (c: ChunkCollider) => void,
  ): void {
    for (const chunk of this.chunks.values()) {
      // Fast chunk bounds reject
      const minCX = chunk.cx * CHUNK_SIZE - 12;
      const maxCX = (chunk.cx + 1) * CHUNK_SIZE + 12;
      const minCZ = chunk.cz * CHUNK_SIZE - 12;
      const maxCZ = (chunk.cz + 1) * CHUNK_SIZE + 12;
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

  private isNearRoad(x: number, z: number, margin: number): { hit: boolean; isArterial: boolean; dist: number } {
    if (!this.layout) return { hit: false, isArterial: false, dist: 9999 };
    let bestD = 9999;
    let bestArterial = false;
    for (const r of this.layout.roads) {
      const rx = r.endX - r.startX;
      const rz = r.endZ - r.startZ;
      const lenSq = rx * rx + rz * rz;
      const t = Math.max(0, Math.min(1, ((x - r.startX) * rx + (z - r.startZ) * rz) / lenSq));
      const d = Math.hypot(x - (r.startX + t * rx), z - (r.startZ + t * rz));
      if (d < bestD) {
        bestD = d;
        bestArterial = r.isArterial;
      }
      if (d < r.width * 0.5 + margin) {
        return { hit: true, isArterial: r.isArterial, dist: d };
      }
    }
    return { hit: false, isArterial: bestArterial, dist: bestD };
  }

  private overlapsStaticBuilding(x: number, z: number, hw: number, hd: number): boolean {
    for (const c of this.staticColliders) {
      if (x + hw + 2.5 > c.minX && x - hw - 2.5 < c.maxX && z + hd + 2.5 > c.minZ && z - hd - 2.5 < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private buildChunk(cx: number, cz: number): StreamedChunk {
    const group = new THREE.Group();
    const colliders: ChunkCollider[] = [];
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const midX = baseX + CHUNK_SIZE * 0.5;
    const midZ = baseZ + CHUNK_SIZE * 0.5;

    // 1. Continuous paved local neighborhood roads along chunk west/north borders (with sidewalks & curbs!)
    const showNS = !this.isInsidePark(baseX, midZ, 2) && !this.isInsideReserved(baseX, midZ, -10) && !this.isNearRoad(baseX, midZ, 12).hit;
    const showEW = !this.isInsidePark(midX, baseZ, 2) && !this.isInsideReserved(midX, baseZ, -10) && !this.isNearRoad(midX, baseZ, 12).hit;

    if (showNS) {
      const sw = new THREE.Mesh(this.swStripNSGeo, this.sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(baseX, 0.032, midZ);
      sw.receiveShadow = true;
      const rd = new THREE.Mesh(this.roadStripNSGeo, this.roadMat);
      rd.rotation.x = -Math.PI / 2;
      rd.position.set(baseX, 0.068, midZ);
      rd.receiveShadow = true;
      const cL = new THREE.Mesh(this.curbStripNSGeo, this.curbMat);
      cL.position.set(baseX - 4.85, 0.09, midZ);
      const cR = cL.clone();
      cR.position.x = baseX + 4.85;
      group.add(sw, rd, cL, cR);

      // Wooden utility poles cleanly on west curb verge
      for (const pzOff of [42, 118]) {
        const pz = baseZ + pzOff;
        if (this.isNearRoad(baseX - 6.6, pz, 4).hit || this.isInsidePark(baseX - 6.6, pz, 4)) continue;
        const pole = new THREE.Mesh(this.poleGeo, this.woodPoleMat);
        pole.position.set(baseX - 6.6, 5.3, pz);
        const cross = new THREE.Mesh(this.crossGeo, this.woodPoleMat);
        cross.position.set(baseX - 6.6, 9.7, pz);
        cross.rotation.y = Math.PI / 2;
        group.add(pole, cross);
      }
    }

    if (showEW) {
      const sw = new THREE.Mesh(this.swStripEWGeo, this.sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(midX, 0.03, baseZ);
      sw.receiveShadow = true;
      const rd = new THREE.Mesh(this.roadStripEWGeo, this.roadMat);
      rd.rotation.x = -Math.PI / 2;
      rd.position.set(midX, 0.066, baseZ);
      rd.receiveShadow = true;
      const cN = new THREE.Mesh(this.curbStripEWGeo, this.curbMat);
      cN.position.set(midX, 0.09, baseZ - 4.85);
      const cS = cN.clone();
      cS.position.z = baseZ + 4.85;
      group.add(sw, rd, cN, cS);
    }

    // 2. Populate a 4x4 grid of building lots across the chunk interior (`160m x 160m`)
    // so NO direction inside Joplin ever hits an empty green void!
    const slotOffsets = [28, 62, 98, 132];
    const placedLocal: ChunkCollider[] = [];

    for (let zi = 0; zi < slotOffsets.length; zi++) {
      for (let xi = 0; xi < slotOffsets.length; xi++) {
        const lx = baseX + slotOffsets[xi];
        const lz = baseZ + slotOffsets[zi];
        const seed = chunkHash(cx * 4 + xi, cz * 4 + zi, this.era === '2010' ? 1 : 2);

        // Small chance of a treed open yard/pocket lot for natural Midwest variety
        if (seed < 0.09) {
          if (!this.isNearRoad(lx, lz, 8).hit && !this.isInsideReserved(lx, lz, 4)) {
            this.addTree(group, lx, lz, seed * 10);
          }
          continue;
        }

        if (this.isInsidePark(lx, lz, 14) || this.isInsideReserved(lx, lz, 14)) continue;

        const roadCheck = this.isNearRoad(lx, lz, 12.5);
        if (roadCheck.hit) continue;

        // Commercial 1-3 story buildings near arterials; pitched-roof Midwest houses on side streets!
        const isCommercial = roadCheck.isArterial && roadCheck.dist < 56;
        const bw = isCommercial ? 18 + seed * 7 : 11 + seed * 3.5;
        const bd = isCommercial ? 16 + chunkHash(xi, zi, cx) * 7 : 10.5 + chunkHash(cz, xi, zi) * 3;
        const hw = bw * 0.5;
        const hd = bd * 0.5;

        if (this.isNearRoad(lx, lz, Math.max(hw, hd) + 3.5).hit) continue;
        if (this.overlapsStaticBuilding(lx, lz, hw, hd)) continue;

        let overlapsLocal = false;
        for (const p of placedLocal) {
          if (lx + hw + 2 > p.minX && lx - hw - 2 < p.maxX && lz + hd + 2 > p.minZ && lz - hd - 2 < p.maxZ) {
            overlapsLocal = true;
            break;
          }
        }
        if (overlapsLocal) continue;

        const col = { minX: lx - hw, maxX: lx + hw, minZ: lz - hd, maxZ: lz + hd };
        placedLocal.push(col);
        colliders.push(col);

        const idx = Math.floor(seed * 997);
        if (isCommercial) {
          const stories = 1 + (idx % 3);
          const h = stories * 4.0 + 2.2;
          this.addCommercialBuilding(group, lx, lz, bw, bd, h, idx, zi <= 1 ? 'n' : 's');
        } else {
          this.addResidentialHouse(group, lx, lz, bw, bd, idx, xi === 0 ? 'w' : xi === 3 ? 'e' : zi <= 1 ? 'n' : 's');
          // Yard tree alongside house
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

    return { cx, cz, group, colliders };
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

    // Grass yard pad slightly raised over ground plane
    const yard = new THREE.Mesh(this.unitBoxGeo, this.yardMat);
    yard.scale.set(fw + 9.5, 0.04, fd + 9.5);
    yard.position.y = 0.02;
    yard.receiveShadow = true;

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

    const drv = new THREE.Mesh(this.unitBoxGeo, this.drivewayMat);
    drv.scale.set(3.2, 0.05, 8.2);
    drv.position.set((idx % 2 === 0 ? 1 : -1) * fw * 0.24, 0.035, fd * 0.5 + 4.1);

    g.add(yard, body, roof, chimney, porchDeck, porchRoof, door, drv);
    group.add(g);
  }
}
