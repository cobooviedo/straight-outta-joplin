import * as THREE from 'three';
import { CHUNK_VIEW_RADIUS, SPAWN_LOCATION, TRAVERSAL_MODES } from './constants';
import { getJoplinWorldBounds, latLngToWorld, metersToMiles, normalizeHeading, worldToLatLng } from './geo';
import {
  chunkKey,
  fetchOsmChunkAsync,
  findMajorIntersections,
  findNearestRoadName,
  getCachedOrFallbackChunk,
  getChunkBoundsLatLng,
  worldToChunk,
  type ChunkData,
} from './osmWorldData';
import { createPlayerAvatarRig, type PlayerAvatarRig } from './playerModels';
import {
  applyPs1VertexSnap,
  createBrickFacadeTexture,
  createCommercialTexture,
  createGrassTexture,
  createGroundTexture,
  createMuralTexture,
  createRoadTexture,
  createRoute66RoadDecalTexture,
  createSidewalkTexture,
  createSkyTexture,
  createStorefrontSignTexture,
  createStreetSignTexture,
  createWaterTexture,
  crunchSatelliteImageToTexture,
} from './ps1Materials';
import type { CameraMode, EraMode, RenderQualityMode, TraversalModeId, WorldHudState } from './types';

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ActiveChunk {
  key: string;
  data: ChunkData;
  group: THREE.Group;
  colliders: ColliderBox[];
}

export interface InputSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  space: boolean;
}

export class Joplin3DGameEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly skyMesh: THREE.Mesh;
  private readonly skyMat: THREE.MeshBasicMaterial;
  private readonly cloudsGroup: THREE.Group;
  private readonly groundMesh: THREE.Mesh;
  private readonly avatar: PlayerAvatarRig;

  // Shared PS1 materials & textures
  private readonly roadTex: THREE.CanvasTexture;
  private readonly sidewalkTex: THREE.CanvasTexture;
  private readonly waterTex: THREE.CanvasTexture;
  private readonly groundTex2010: THREE.CanvasTexture;
  private readonly groundTex2026: THREE.CanvasTexture;
  private readonly grassTex2010: THREE.CanvasTexture;
  private readonly grassTex2026: THREE.CanvasTexture;
  private readonly skyTex2010: THREE.CanvasTexture;
  private readonly skyTex2026: THREE.CanvasTexture;

  private readonly roadMat: THREE.MeshLambertMaterial;
  private readonly sidewalkMat: THREE.MeshLambertMaterial;
  private readonly groundMat: THREE.MeshLambertMaterial;
  private readonly grassMat: THREE.MeshLambertMaterial;
  private readonly waterMat: THREE.MeshLambertMaterial;
  private readonly downtownMats: THREE.MeshLambertMaterial[];
  private readonly commercialMats: THREE.MeshLambertMaterial[];
  private readonly houseMats2010: THREE.MeshLambertMaterial[];
  private readonly houseMats2026: THREE.MeshLambertMaterial[];
  private readonly muralMat: THREE.MeshBasicMaterial;
  private readonly trunkMat: THREE.MeshLambertMaterial;
  private readonly foliageMat: THREE.MeshLambertMaterial;
  private readonly foliageAltMat: THREE.MeshLambertMaterial;
  private readonly roofDarkMat: THREE.MeshLambertMaterial;
  private readonly roofRedMat: THREE.MeshLambertMaterial;
  private readonly rockMat: THREE.MeshLambertMaterial;
  private readonly poleMat: THREE.MeshLambertMaterial;
  private readonly awningMats: THREE.MeshLambertMaterial[];
  private readonly route66DecalMat: THREE.MeshBasicMaterial;
  private readonly gableRoofGeo: THREE.BufferGeometry;
  private readonly satTileMatCache = new Map<string, THREE.MeshBasicMaterial>();
  private readonly satTilesRoot = new THREE.Group();
  private readonly loadedSatTileKeys = new Set<string>();
  private readonly signTexCache = new Map<string, THREE.CanvasTexture>();
  private readonly streetSignTexCache = new Map<string, THREE.CanvasTexture>();

  // Chunk streaming
  private readonly chunks = new Map<string, ActiveChunk>();
  private readonly chunksRoot = new THREE.Group();
  private lastCenterChunkKey = '';
  private osmChunksLoaded = 0;

  // Era-specific landmark groups
  private readonly landmarksGroup = new THREE.Group();
  private readonly era2010OnlyGroup = new THREE.Group();
  private readonly era2026OnlyGroup = new THREE.Group();

  // Player arcade physics state
  private px = 0;
  private py = 0;
  private pz = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private headingRad = Math.PI; // 180 deg (South down Main St!)
  private steerVisual = 0;
  private nitro = 100;
  private headBobPhase = 0;
  private camOrbitYaw = 0;
  private camOrbitPitch = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private era: EraMode = '2026';
  private quality: RenderQualityMode = 'ps1-320';
  private cameraMode: CameraMode = 'third-person';
  private mode: TraversalModeId = 'van';
  private readonly worldBounds = getJoplinWorldBounds();
  private smoothedCamPos = new THREE.Vector3(0, 6, -12);
  private smoothedLookTarget = new THREE.Vector3(0, 2, 0);

  private currentStreetName = 'Main St';
  private streetCheckTimer = 0;

  constructor(
    container: HTMLElement,
    initialEra: EraMode,
    initialQuality: RenderQualityMode,
    initialCamera: CameraMode,
    initialMode: TraversalModeId,
  ) {
    this.era = initialEra;
    this.quality = initialQuality;
    this.cameraMode = initialCamera;
    this.mode = initialMode;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'ps1-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x9ed8ff, 120, 740);

    this.camera = new THREE.PerspectiveCamera(68, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.35, 1600);

    // Bright daylight + warm PS1 Gouraud-style lighting
    this.hemiLight = new THREE.HemisphereLight(0xdcf4ff, 0x567d46, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6dd, 1.35);
    this.sunLight.position.set(160, 240, 140);
    this.scene.add(this.sunLight);

    // Build shared pixelated textures
    this.roadTex = createRoadTexture();
    this.sidewalkTex = createSidewalkTexture();
    this.waterTex = createWaterTexture();
    this.groundTex2010 = createGroundTexture('2010');
    this.groundTex2026 = createGroundTexture('2026');
    this.grassTex2010 = createGrassTexture('2010');
    this.grassTex2026 = createGrassTexture('2026');
    this.skyTex2010 = createSkyTexture('2010');
    this.skyTex2026 = createSkyTexture('2026');

    this.roadMat = new THREE.MeshLambertMaterial({ map: this.roadTex, transparent: true, opacity: 0.56 });
    this.sidewalkMat = new THREE.MeshLambertMaterial({ map: this.sidewalkTex });
    this.groundMat = new THREE.MeshLambertMaterial({ map: this.groundTex2026 });
    this.grassMat = new THREE.MeshLambertMaterial({ map: this.grassTex2026, transparent: true, opacity: 0.36 });
    this.waterMat = new THREE.MeshLambertMaterial({ map: this.waterTex, transparent: true, opacity: 0.88 });

    this.downtownMats = [
      new THREE.MeshLambertMaterial({ map: createBrickFacadeTexture('#b4533c', '#f5e6c8', '#fde68a') }),
      new THREE.MeshLambertMaterial({ map: createBrickFacadeTexture('#9a6b4f', '#e5e7eb', '#bae6fd') }),
      new THREE.MeshLambertMaterial({ map: createBrickFacadeTexture('#c27d52', '#fef3c7', '#fef08a') }),
      new THREE.MeshLambertMaterial({ map: createBrickFacadeTexture('#7f4f44', '#cbd5e1', '#fde68a') }),
    ];
    this.commercialMats = [
      new THREE.MeshLambertMaterial({ map: createCommercialTexture('#ff006e') }),
      new THREE.MeshLambertMaterial({ map: createCommercialTexture('#00bbf9') }),
      new THREE.MeshLambertMaterial({ map: createCommercialTexture('#ffbe0b') }),
      new THREE.MeshLambertMaterial({ map: createCommercialTexture('#fb5607') }),
    ];
    this.houseMats2010 = [
      new THREE.MeshLambertMaterial({ color: 0xd9c2a3, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xc2d1b2, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xe2c7b8, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xb7c4d0, flatShading: true }),
    ];
    this.houseMats2026 = [
      new THREE.MeshLambertMaterial({ color: 0xf1f5f9, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xdbeafe, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true }),
    ];
    this.muralMat = new THREE.MeshBasicMaterial({ map: createMuralTexture() });
    this.trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4423, flatShading: true });
    this.foliageMat = new THREE.MeshLambertMaterial({ color: 0x2d8a34, flatShading: true });
    this.foliageAltMat = new THREE.MeshLambertMaterial({ color: 0x45a83b, flatShading: true });
    this.roofDarkMat = new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true });
    this.roofRedMat = new THREE.MeshLambertMaterial({ color: 0x8b3a2e, flatShading: true });
    this.rockMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8, flatShading: true });
    this.poleMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1, flatShading: true });
    this.awningMats = [
      new THREE.MeshLambertMaterial({ color: 0xff006e, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0x00bbf9, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0xffbe0b, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0x38b000, flatShading: true }),
    ];
    this.route66DecalMat = new THREE.MeshBasicMaterial({
      map: createRoute66RoadDecalTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.gableRoofGeo = this.createGableRoofGeometry();

    // Subtle authentic PS1 vertex snapping on world materials (clean, never distorts UI or sky)
    for (const m of [...this.downtownMats, ...this.commercialMats, ...this.houseMats2010, ...this.houseMats2026]) {
      applyPs1VertexSnap(m, 140);
    }

    // Sky dome + chunky low-poly floating PS1 clouds
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTex2026,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1200, 16, 12), this.skyMat);
    this.scene.add(this.skyMesh);

    this.cloudsGroup = this.buildChunkyClouds();
    this.scene.add(this.cloudsGroup);

    // Wide fallback ground plane + real pixelated Esri satellite tile layer
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(4800, 4800), this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0;
    this.scene.add(this.groundMesh);
    this.scene.add(this.satTilesRoot);

    // Landmarks + chunks
    this.scene.add(this.chunksRoot);
    this.buildJoplinLandmarks();
    this.scene.add(this.landmarksGroup);

    // Player 3D rig (visible in third-person chase cam!)
    this.avatar = createPlayerAvatarRig();
    this.avatar.setMode(this.mode);
    this.avatar.root.visible = this.cameraMode === 'third-person';
    this.scene.add(this.avatar.root);

    this.applyEraVisuals();
    this.updateRenderResolution();
    this.streamChunksAround(this.px, this.pz, true);

    // Bind pointer look drag & resize
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.draggingLook) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.cameraMode === 'first-person') {
        this.headingRad += dx * 0.0045;
      } else {
        this.camOrbitYaw -= dx * 0.0065;
      }
      this.camOrbitPitch = Math.max(-0.28, Math.min(0.45, this.camOrbitPitch + dy * 0.0035));
    });
    window.addEventListener('pointerup', () => {
      this.draggingLook = false;
    });
    window.addEventListener('resize', () => this.updateRenderResolution());
  }

  private createGableRoofGeometry(): THREE.BufferGeometry {
    // Unit pitched gable roof centered on X/Z with base at y=0, ridge along X from -0.5..0.5 at y=1
    const shape = new THREE.Shape();
    shape.moveTo(-0.54, 0);
    shape.lineTo(0.54, 0);
    shape.lineTo(0, 1);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.06, bevelEnabled: false });
    geo.translate(0, 0, -0.53);
    geo.rotateY(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  private getSignTexture(label: string, bgHex: string): THREE.CanvasTexture {
    const key = `${bgHex}:${label.toUpperCase()}`;
    const cached = this.signTexCache.get(key);
    if (cached) return cached;
    const tex = createStorefrontSignTexture(label, bgHex);
    this.signTexCache.set(key, tex);
    return tex;
  }

  private getStreetSignTexture(roadName: string): THREE.CanvasTexture {
    const key = roadName.toUpperCase();
    const cached = this.streetSignTexCache.get(key);
    if (cached) return cached;
    const tex = createStreetSignTexture(roadName);
    this.streetSignTexCache.set(key, tex);
    return tex;
  }

  private buildStreetSignPole(x: number, z: number, roadA: string, roadB: string): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.4, 6), this.poleMat);
    pole.position.y = 2.2;
    g.add(pole);

    const bladeGeo = new THREE.BoxGeometry(3.2, 0.65, 0.12);
    const bladeAMat = new THREE.MeshBasicMaterial({ map: this.getStreetSignTexture(roadA) });
    const bladeA = new THREE.Mesh(bladeGeo, bladeAMat);
    bladeA.position.y = 4.25;
    const bladeBMat = new THREE.MeshBasicMaterial({ map: this.getStreetSignTexture(roadB) });
    const bladeB = new THREE.Mesh(bladeGeo, bladeBMat);
    bladeB.position.y = 3.62;
    bladeB.rotation.y = Math.PI / 2;
    g.add(bladeA, bladeB);
    return g;
  }

  private streamSatelliteTilesForChunk(cx: number, cz: number): void {
    const z = 16;
    const n = 2 ** z;
    const b = getChunkBoundsLatLng(cx, cz);

    const lngToTx = (lng: number): number => Math.floor(((lng + 180) / 360) * n);
    const latToTy = (lat: number): number => {
      const rad = (lat * Math.PI) / 180;
      return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    };
    const txToLng = (tx: number): number => (tx / n) * 360 - 180;
    const tyToLat = (ty: number): number => (Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n))) * 180) / Math.PI;

    const minTx = lngToTx(b.west);
    const maxTx = lngToTx(b.east);
    const minTy = latToTy(b.north);
    const maxTy = latToTy(b.south);

    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        const key = `${z}/${ty}/${tx}`;
        if (this.loadedSatTileKeys.has(key)) continue;
        this.loadedSatTileKeys.add(key);

        const nw = latLngToWorld(tyToLat(ty), txToLng(tx));
        const se = latLngToWorld(tyToLat(ty + 1), txToLng(tx + 1));
        const width = Math.abs(se.x - nw.x);
        const depth = Math.abs(se.z - nw.z);
        const centerX = (nw.x + se.x) * 0.5;
        const centerZ = (nw.z + se.z) * 0.5;

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const tex = crunchSatelliteImageToTexture(img);
          const mat = new THREE.MeshBasicMaterial({
            map: tex,
            color: this.era === '2010' ? 0xf3d49b : 0xffffff,
          });
          this.satTileMatCache.set(key, mat);
          const tileMesh = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.6, depth + 0.6), mat);
          tileMesh.rotation.x = -Math.PI / 2;
          tileMesh.position.set(centerX, 0.025, centerZ);
          this.satTilesRoot.add(tileMesh);
        };
        img.onerror = () => {
          // Graceful fallback: procedural ground stays visible underneath!
        };
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      }
    }
  }

  private buildChunkyClouds(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    for (let i = 0; i < 24; i++) {
      const cloud = new THREE.Group();
      const angle = (i / 24) * Math.PI * 2;
      const dist = 260 + (i % 4) * 160;
      cloud.position.set(Math.cos(angle) * dist, 155 + (i % 3) * 38, Math.sin(angle) * dist);
      const puffs = 2 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const w = 44 + ((i + p * 7) % 28);
        const h = 16 + (p % 2) * 10;
        const d = 28 + ((i * 3 + p) % 20);
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set((p - puffs * 0.4) * 26, (p % 2) * 7, ((p * 5) % 12) - 6);
        cloud.add(m);
      }
      g.add(cloud);
    }
    return g;
  }

  private buildTree(x: number, z: number, scale = 1): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.9 * scale, 3.6 * scale, 0.9 * scale), this.trunkMat);
    trunk.position.y = 1.8 * scale;
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(3.1 * scale, 5.8 * scale, 6),
      (Math.abs(Math.round(x + z)) % 2 === 0 ? this.foliageMat : this.foliageAltMat),
    );
    crown.position.y = 5.4 * scale;
    g.add(trunk, crown);
    return g;
  }

  private buildJoplinLandmarks(): void {
    // 1. Downtown Main St (4th & Main) — retro marquee & welcome arch
    const dtArch = new THREE.Group();
    dtArch.position.set(0, 0, 14);
    const archMat = new THREE.MeshLambertMaterial({ color: 0xffbe0b, flatShading: true });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10, 0.9), archMat);
    postL.position.set(-10, 5, 0);
    const postR = postL.clone();
    postR.position.x = 10;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, 1.4), new THREE.MeshBasicMaterial({ color: 0xff006e }));
    beam.position.set(0, 10.2, 0);
    dtArch.add(postL, postR, beam);
    this.landmarksGroup.add(dtArch);

    // 2. Route 66 Mural Park (7th & Main) — vibrant pop-art walls in 2026 vs classic brick in 2010
    const muralPos = latLngToWorld(37.0826, -94.5133);
    const mural2026 = new THREE.Group();
    mural2026.position.set(muralPos.x + 18, 0, muralPos.z);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11, 24), this.muralMat);
    wall.position.y = 5.5;
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.22, 32), this.sidewalkMat);
    plaza.position.set(-8, 0.11, 0);
    mural2026.add(wall, plaza);
    this.era2026OnlyGroup.add(mural2026);

    const mural2010 = new THREE.Group();
    mural2010.position.set(muralPos.x + 18, 0, muralPos.z);
    const oldBrick = new THREE.Mesh(new THREE.BoxGeometry(2.2, 9.5, 24), this.downtownMats[0]);
    oldBrick.position.y = 4.75;
    mural2010.add(oldBrick);
    this.era2010OnlyGroup.add(mural2010);

    // 3. Cunningham Park (26th & Maiden Ln)
    const cunn = latLngToWorld(37.0642, -94.5256);
    // 2026 Memorial Butterfly Plaza + modern medical tower nearby
    const mem2026 = new THREE.Group();
    mem2026.position.set(cunn.x, 0, cunn.z);
    const memPad = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 0.35, 12), this.sidewalkMat);
    memPad.position.y = 0.18;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.42, 12), this.waterMat);
    pool.position.y = 0.24;
    const wingMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 9, 0.5), wingMat);
    wingL.position.set(-2.6, 5.2, 0);
    wingL.rotation.z = 0.32;
    wingL.rotation.y = 0.25;
    const wingR = wingL.clone();
    wingR.position.x = 2.6;
    wingR.rotation.z = -0.32;
    wingR.rotation.y = -0.25;
    const mercyTower = new THREE.Mesh(
      new THREE.BoxGeometry(36, 42, 22),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true }),
    );
    mercyTower.position.set(-140, 21, -85);
    const mercyCross = new THREE.Mesh(
      new THREE.BoxGeometry(8, 2.2, 1),
      new THREE.MeshBasicMaterial({ color: 0x00bbf9 }),
    );
    mercyCross.position.set(-140, 39, -73.5);
    mem2026.add(memPad, pool, wingL, wingR, mercyTower, mercyCross);
    this.era2026OnlyGroup.add(mem2026);

    // 2010 dense pre-tornado neighborhood blocks + classic wood pavilion around Cunningham
    const pre2010 = new THREE.Group();
    pre2010.position.set(cunn.x, 0, cunn.z);
    const oldPav = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 0.3, 8), this.sidewalkMat);
    const oldRoof = new THREE.Mesh(
      new THREE.ConeGeometry(11.5, 4.5, 8),
      this.roofRedMat,
    );
    oldRoof.position.y = 7;
    pre2010.add(oldPav, oldRoof);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dist = 36 + (i % 3) * 18;
      pre2010.add(this.buildTree(Math.cos(a) * dist, Math.sin(a) * dist, 1.2 + (i % 2) * 0.3));
    }
    this.era2010OnlyGroup.add(pre2010);

    // 4. Grand Falls (Shoal Creek chert cascade!)
    const gf = latLngToWorld(37.0378, -94.5425);
    const fallsGroup = new THREE.Group();
    fallsGroup.position.set(gf.x, 0, gf.z);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(92, 5.2, 16), this.rockMat);
    ledge.position.set(0, 2.2, 10);
    const cascade = new THREE.Mesh(new THREE.BoxGeometry(74, 5.5, 2.4), this.waterMat);
    cascade.position.set(0, 2.6, 18.6);
    const foam = new THREE.Mesh(
      new THREE.BoxGeometry(78, 0.6, 9),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    );
    foam.position.set(0, 0.35, 22);
    const upperRiver = new THREE.Mesh(new THREE.BoxGeometry(110, 0.4, 28), this.waterMat);
    upperRiver.position.set(0, 4.85, -4);
    const lowerPool = new THREE.Mesh(new THREE.BoxGeometry(130, 0.3, 44), this.waterMat);
    lowerPool.position.set(0, 0.16, 40);
    fallsGroup.add(ledge, cascade, foam, upperRiver, lowerPool);
    this.landmarksGroup.add(fallsGroup);

    // 5. Rangeline Neon Strip sign
    const rl = latLngToWorld(37.0806, -94.4773);
    const rlGroup = new THREE.Group();
    rlGroup.position.set(rl.x + 18, 0, rl.z);
    const rlPole = new THREE.Mesh(new THREE.BoxGeometry(1.4, 18, 1.4), this.roofDarkMat);
    rlPole.position.y = 9;
    const rlSign = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 1.8), new THREE.MeshBasicMaterial({ color: 0xff006e }));
    rlSign.position.y = 18.5;
    const rlGlow = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 2.1), new THREE.MeshBasicMaterial({ color: 0xffbe0b }));
    rlGlow.position.y = 18.5;
    rlGroup.add(rlPole, rlSign, rlGlow);
    this.landmarksGroup.add(rlGroup);

    // 6. Schifferdecker Park stone arch & grove
    const sch = latLngToWorld(37.0897, -94.5444);
    const schGroup = new THREE.Group();
    schGroup.position.set(sch.x, 0, sch.z);
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8, 2.4), this.rockMat);
    pillarL.position.set(-8, 4, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 8;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(19, 2.2, 2.8), this.rockMat);
    lintel.position.set(0, 8.6, 0);
    schGroup.add(pillarL, pillarR, lintel);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      schGroup.add(this.buildTree(Math.cos(a) * 32, Math.sin(a) * 32, 1.35));
    }
    this.landmarksGroup.add(schGroup);

    // 7. MSSU Campus clocktower hall
    const mssu = latLngToWorld(37.0947, -94.4586);
    const mssuGroup = new THREE.Group();
    mssuGroup.position.set(mssu.x, 0, mssu.z);
    const hall = new THREE.Mesh(
      new THREE.BoxGeometry(42, 14, 20),
      this.downtownMats[1],
    );
    hall.position.set(0, 7, -26);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, 28, 6.5), new THREE.MeshLambertMaterial({ color: 0xf8fafc, flatShading: true }));
    tower.position.set(0, 14, -26);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 8, 4), new THREE.MeshLambertMaterial({ color: 0x38b000, flatShading: true }));
    spire.position.set(0, 32, -26);
    spire.rotation.y = Math.PI / 4;
    mssuGroup.add(hall, tower, spire);
    this.landmarksGroup.add(mssuGroup);

    this.landmarksGroup.add(this.era2010OnlyGroup, this.era2026OnlyGroup);
  }

  private buildChunkMesh(data: ChunkData): ActiveChunk {
    const group = new THREE.Group();
    const colliders: ColliderBox[] = [];

    // Parks (grass patches + low-poly trees)
    for (const park of data.parks) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(park.width, 0.08, park.depth), this.grassMat);
      pad.position.set(park.centerX, 0.04, park.centerZ);
      group.add(pad);

      const treeCount = Math.min(10, Math.max(3, Math.floor((park.width * park.depth) / 1400)));
      for (let i = 0; i < treeCount; i++) {
        const tx = park.centerX + (Math.sin(park.id + i * 2.1) * park.width * 0.36);
        const tz = park.centerZ + (Math.cos(park.id + i * 1.7) * park.depth * 0.36);
        group.add(this.buildTree(tx, tz, 0.85 + (i % 3) * 0.2));
      }
    }

    // Water strips
    for (const w of data.water) {
      for (let i = 0; i < w.points.length - 1; i++) {
        const a = w.points[i];
        const b = w.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w.width, len), this.waterMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = Math.atan2(dx, dz);
        mesh.position.set((a.x + b.x) * 0.5, 0.05, (a.z + b.z) * 0.5);
        group.add(mesh);
      }
    }

    // Extruded OSM / Joplin roads (semi-blended so real Esri lanes & parking lots show through!)
    const route66DecalSpots = new Set<string>();
    for (const road of data.roads) {
      const isRoute66 = /(main st|7th st|route 66)/i.test(road.name);
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1.5) continue;

        const geo = new THREE.PlaneGeometry(road.width, len + road.width * 0.42);
        const uvs = geo.attributes.uv;
        const rep = Math.max(1, len / 14);
        for (let k = 0; k < uvs.count; k++) {
          uvs.setY(k, uvs.getY(k) * rep);
        }
        const mesh = new THREE.Mesh(geo, this.roadMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = Math.atan2(dx, dz);
        mesh.position.set((a.x + b.x) * 0.5, 0.06 + (road.width > 12 ? 0.015 : 0), (a.z + b.z) * 0.5);
        group.add(mesh);

        // Paint Route 66 shields directly onto asphalt along 7th St & Main St!
        if (isRoute66 && len > 28) {
          const mx = (a.x + b.x) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          const bucket = `${Math.round(mx / 110)},${Math.round(mz / 110)}`;
          if (!route66DecalSpots.has(bucket)) {
            route66DecalSpots.add(bucket);
            const shield = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.8), this.route66DecalMat);
            shield.rotation.x = -Math.PI / 2;
            shield.rotation.z = Math.atan2(dx, dz);
            shield.position.set(mx, 0.115, mz);
            group.add(shield);
          }
        }
      }
    }

    // 3D green/white street-name poles at major intersecting OSM roads
    const intersections = findMajorIntersections(data.roads);
    for (const inter of intersections) {
      group.add(this.buildStreetSignPole(inter.x + 8.5, inter.z + 8.5, inter.roadA, inter.roadB));
    }

    // Low-poly buildings with distinct Joplin neighborhood architecture & real OSM signs
    const houseSet = this.era === '2010' ? this.houseMats2010 : this.houseMats2026;
    const signAccentPalette = ['#ff006e', '#0077b6', '#8338ec', '#fb5607', '#1d3557', '#0f766e'];
    let signsBuilt = 0;

    for (const b of data.buildings) {
      // Keep landmark plazas clear
      if (Math.hypot(b.centerX, b.centerZ) < 28) continue;

      let mat: THREE.MeshLambertMaterial;
      if (b.kind === 'downtown') {
        mat = this.downtownMats[Math.abs(b.id) % this.downtownMats.length];
      } else if (b.kind === 'commercial') {
        mat = this.commercialMats[Math.abs(b.id) % this.commercialMats.length];
      } else {
        mat = houseSet[Math.abs(b.id) % houseSet.length];
      }

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), mat);
      mesh.position.set(b.centerX, b.height * 0.5, b.centerZ);
      group.add(mesh);

      if (b.kind === 'house') {
        // True low-poly pitched gabled roof instead of flat box / pyramid!
        const roof = new THREE.Mesh(this.gableRoofGeo, b.id % 3 === 0 ? this.roofRedMat : this.roofDarkMat);
        roof.scale.set(b.width, 2.5, b.depth);
        if (b.depth > b.width) {
          roof.rotation.y = Math.PI / 2;
          roof.scale.set(b.depth, 2.5, b.width);
        }
        roof.position.set(b.centerX, b.height, b.centerZ);
        group.add(roof);
      } else if (b.kind === 'downtown') {
        // Historic rooftop cornice + projecting storefront awning
        const cornice = new THREE.Mesh(
          new THREE.BoxGeometry(b.width + 0.9, 0.85, b.depth + 0.9),
          this.roofDarkMat,
        );
        cornice.position.set(b.centerX, b.height + 0.35, b.centerZ);
        group.add(cornice);

        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(b.width * 0.86, 0.45, 2.1),
          this.awningMats[Math.abs(b.id) % this.awningMats.length],
        );
        awning.position.set(b.centerX, 3.6, b.centerZ + b.depth * 0.5 + 0.9);
        group.add(awning);
      } else if (b.kind === 'commercial') {
        // Glowing retro neon fascia strip along Rangeline commercial plazas
        const neonColor = signAccentPalette[Math.abs(b.id) % signAccentPalette.length];
        const fascia = new THREE.Mesh(
          new THREE.BoxGeometry(b.width + 0.5, 0.75, 0.45),
          new THREE.MeshBasicMaterial({ color: neonColor }),
        );
        fascia.position.set(b.centerX, b.height - 0.6, b.centerZ + b.depth * 0.5 + 0.24);
        group.add(fascia);
      }

      // Mount real pixelated OSM business storefront sign on front face!
      if (b.name && signsBuilt < 28) {
        signsBuilt++;
        const bgHex = signAccentPalette[Math.abs(b.id) % signAccentPalette.length];
        const signW = Math.min(b.width * 0.92, Math.max(7.5, Math.min(18, b.name.length * 0.72)));
        const signH = Math.max(1.8, Math.min(3.1, signW * 0.22));
        const signMat = new THREE.MeshBasicMaterial({ map: this.getSignTexture(b.name, bgHex) });
        const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.35), signMat);
        signMesh.position.set(
          b.centerX,
          Math.min(b.height - 1.2, b.kind === 'downtown' ? 5.6 : b.height - 1.1),
          b.centerZ + b.depth * 0.5 + 0.35,
        );
        group.add(signMesh);
      }

      colliders.push({
        minX: b.centerX - b.width * 0.5,
        maxX: b.centerX + b.width * 0.5,
        minZ: b.centerZ - b.depth * 0.5,
        maxZ: b.centerZ + b.depth * 0.5,
      });
    }

    // Named OSM shop/amenity POI freestanding retro signs (for strip-mall tenants inside shared plazas!)
    for (let i = 0; i < Math.min(18, data.pois.length); i++) {
      const poi = data.pois[i];
      if (Math.hypot(poi.x, poi.z) < 22) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.8, 6), this.poleMat);
      post.position.set(poi.x, 2.4, poi.z);
      const bgHex = poi.kind === 'shop' ? '#ff006e' : '#0077b6';
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 1.45, 0.3),
        new THREE.MeshBasicMaterial({ map: this.getSignTexture(poi.name, bgHex) }),
      );
      board.position.set(poi.x, 5.1, poi.z);
      group.add(post, board);
    }

    return { key: data.key, data, group, colliders };
  }

  private streamChunksAround(x: number, z: number, force = false): void {
    const center = worldToChunk(x, z);
    const cKey = chunkKey(center.cx, center.cz);
    if (!force && cKey === this.lastCenterChunkKey) return;
    this.lastCenterChunkKey = cKey;

    const needed = new Set<string>();
    for (let dx = -CHUNK_VIEW_RADIUS; dx <= CHUNK_VIEW_RADIUS; dx++) {
      for (let dz = -CHUNK_VIEW_RADIUS; dz <= CHUNK_VIEW_RADIUS; dz++) {
        const cx = center.cx + dx;
        const cz = center.cz + dz;
        const key = chunkKey(cx, cz);
        needed.add(key);

        if (!this.chunks.has(key)) {
          this.streamSatelliteTilesForChunk(cx, cz);
          const initial = getCachedOrFallbackChunk(cx, cz);
          const built = this.buildChunkMesh(initial);
          this.chunks.set(key, built);
          this.chunksRoot.add(built.group);
          if (initial.source === 'osm') {
            this.osmChunksLoaded++;
          } else {
            // Stream real OpenStreetMap Overpass data asynchronously and swap cleanly!
            void fetchOsmChunkAsync(cx, cz).then((osmChunk) => {
              if (!osmChunk || osmChunk.source !== 'osm') return;
              const current = this.chunks.get(key);
              if (!current) return;
              this.chunksRoot.remove(current.group);
              const upgraded = this.buildChunkMesh(osmChunk);
              this.chunks.set(key, upgraded);
              this.chunksRoot.add(upgraded.group);
              this.osmChunksLoaded++;
            });
          }
        }
      }
    }

    // Unload distant chunks
    for (const [key, ch] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.chunksRoot.remove(ch.group);
        this.chunks.delete(key);
      }
    }
  }

  private applyEraVisuals(): void {
    const is2010 = this.era === '2010';
    this.skyMat.map = is2010 ? this.skyTex2010 : this.skyTex2026;
    this.skyMat.needsUpdate = true;

    this.groundMat.map = is2010 ? this.groundTex2010 : this.groundTex2026;
    this.groundMat.needsUpdate = true;
    this.grassMat.map = is2010 ? this.grassTex2010 : this.grassTex2026;
    this.grassMat.needsUpdate = true;

    const fogColor = is2010 ? 0xf5ca8e : 0xa6dcff;
    this.scene.fog = new THREE.Fog(fogColor, 130, 760);
    this.sunLight.color.setHex(is2010 ? 0xffe0a3 : 0xfff8e6);
    this.sunLight.intensity = is2010 ? 1.28 : 1.42;
    this.hemiLight.color.setHex(is2010 ? 0xffdfb0 : 0xdcf4ff);
    this.hemiLight.groundColor.setHex(is2010 ? 0x6b5c3e : 0x567d46);

    this.era2010OnlyGroup.visible = is2010;
    this.era2026OnlyGroup.visible = !is2010;

    // Warm sepia-gold nostalgic tint on real satellite ground in 2010 mode!
    const satColorHex = is2010 ? 0xf3d49b : 0xffffff;
    for (const mat of this.satTileMatCache.values()) {
      mat.color.setHex(satColorHex);
    }

    // Rebuild active chunks to swap house palettes cleanly
    const activeData = Array.from(this.chunks.values()).map((c) => c.data);
    this.chunksRoot.clear();
    this.chunks.clear();
    for (const d of activeData) {
      const built = this.buildChunkMesh(d);
      this.chunks.set(d.key, built);
      this.chunksRoot.add(built.group);
    }
  }

  public setEra(era: EraMode): void {
    if (this.era === era) return;
    this.era = era;
    this.applyEraVisuals();
  }

  public setMode(mode: TraversalModeId): void {
    this.mode = mode;
    this.avatar.setMode(mode);
  }

  public setCameraMode(camMode: CameraMode): void {
    this.cameraMode = camMode;
    this.avatar.root.visible = camMode === 'third-person';
    this.camOrbitYaw = 0;
    this.camOrbitPitch = 0;
  }

  public setRenderQuality(quality: RenderQualityMode): void {
    this.quality = quality;
    this.updateRenderResolution();
  }

  public updateRenderResolution(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    let targetH = h;
    if (this.quality === 'ps1-320') targetH = 320;
    else if (this.quality === 'ps1-480') targetH = 480;

    const scale = Math.min(1, targetH / h);
    const rw = Math.max(240, Math.round(w * scale));
    const rh = Math.max(180, Math.round(h * scale));

    this.renderer.setSize(rw, rh, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public teleportTo(lat: number, lng: number, headingDeg?: number): void {
    const p = latLngToWorld(lat, lng);
    this.px = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, p.x));
    this.pz = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, p.z));
    this.py = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    if (typeof headingDeg === 'number') {
      this.headingRad = (headingDeg * Math.PI) / 180;
    }
    this.streamChunksAround(this.px, this.pz, true);
    this.camOrbitYaw = 0;
  }

  public step(dtSec: number, input: InputSnapshot): { hud: WorldHudState; movedMeters: number; jumped: boolean } {
    const cfg = TRAVERSAL_MODES[this.mode];
    const prevX = this.px;
    const prevZ = this.pz;

    // Arcade Nitro drain / recharge
    const wantsBoost = this.mode === 'van' && input.boost;
    const isVanBoost = wantsBoost && this.nitro > 2;
    if (isVanBoost) {
      this.nitro = Math.max(0, this.nitro - dtSec * 28);
    } else {
      this.nitro = Math.min(100, this.nitro + dtSec * 19);
    }
    const isBoosting = this.mode === 'van' ? isVanBoost : input.boost && input.forward;

    // Heading basis: 0 rad = North (-Z), +PI/2 = East (+X)
    const fwdX = Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    const rightX = Math.cos(this.headingRad);
    const rightZ = Math.sin(this.headingRad);

    // Decompose velocity into forward & lateral components for fun arcade drift!
    let forwardSpeed = this.vx * fwdX + this.vz * fwdZ;
    let lateralSpeed = this.vx * rightX + this.vz * rightZ;

    // Steering input
    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.steerVisual += (steerInput - this.steerVisual) * Math.min(1, dtSec * 12);

    const speedTurnFactor =
      this.mode === 'walk'
        ? 1.0
        : Math.min(1.0, Math.abs(forwardSpeed) / 3.8 + 0.25) * (forwardSpeed < -0.5 ? -1 : 1);
    const driftTurnBoost = this.mode === 'van' && input.space ? 1.48 : 1.0;
    this.headingRad += steerInput * cfg.turnRate * speedTurnFactor * driftTurnBoost * dtSec;

    // Throttle / Brake / Reverse
    const topSpeed = isBoosting ? cfg.boostMaxSpeed : cfg.maxSpeed;
    if (input.forward || isVanBoost) {
      const accelMul = isVanBoost ? 1.9 : 1.0;
      forwardSpeed = Math.min(topSpeed, forwardSpeed + cfg.acceleration * accelMul * dtSec);
    } else if (input.backward) {
      if (forwardSpeed > 1) {
        forwardSpeed = Math.max(0, forwardSpeed - cfg.acceleration * 1.9 * dtSec);
      } else {
        forwardSpeed = Math.max(-cfg.reverseSpeed, forwardSpeed - cfg.acceleration * 0.9 * dtSec);
      }
    } else {
      const drag = cfg.deceleration * dtSec;
      if (Math.abs(forwardSpeed) <= drag) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * drag;
    }

    // Handbrake drift on Van when holding Space
    const isDrifting =
      this.mode === 'van' &&
      (input.space || (Math.abs(steerInput) > 0.1 && Math.abs(forwardSpeed) > 19));
    const grip = isDrifting ? cfg.driftGrip * 0.42 : cfg.driftGrip;
    lateralSpeed *= Math.max(0, 1 - grip * dtSec);

    // Reconstruct world velocity with updated heading
    const nFwdX = Math.sin(this.headingRad);
    const nFwdZ = -Math.cos(this.headingRad);
    const nRightX = Math.cos(this.headingRad);
    const nRightZ = Math.sin(this.headingRad);
    this.vx = nFwdX * forwardSpeed + nRightX * lateralSpeed;
    this.vz = nFwdZ * forwardSpeed + nRightZ * lateralSpeed;

    // Jump / bunny hop for Walk, Scooter, Bike
    let jumped = false;
    const isAirborne = this.py > 0.02 || this.vy > 0.01;
    if (input.space && !isAirborne && cfg.jumpVelocity > 0) {
      this.vy = cfg.jumpVelocity;
      jumped = true;
    }
    this.vy -= 22 * dtSec;
    this.py += this.vy * dtSec;
    if (this.py <= 0) {
      this.py = 0;
      this.vy = 0;
    }

    // Integrate position & gentle building AABB slide collision
    let nextX = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, this.px + this.vx * dtSec));
    let nextZ = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, this.pz + this.vz * dtSec));
    const radius = this.mode === 'van' ? 1.65 : 0.72;

    for (const chunk of this.chunks.values()) {
      for (const c of chunk.colliders) {
        if (nextX + radius > c.minX && nextX - radius < c.maxX && nextZ + radius > c.minZ && nextZ - radius < c.maxZ) {
          // Push out along shallowest axis (smooth arcade wall-slide!)
          const penLeft = nextX + radius - c.minX;
          const penRight = c.maxX - (nextX - radius);
          const penTop = nextZ + radius - c.minZ;
          const penBottom = c.maxZ - (nextZ - radius);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) nextX = c.minX - radius;
          else if (minPen === penRight) nextX = c.maxX + radius;
          else if (minPen === penTop) nextZ = c.minZ - radius;
          else nextZ = c.maxZ + radius;
          this.vx *= 0.65;
          this.vz *= 0.65;
        }
      }
    }

    this.px = nextX;
    this.pz = nextZ;

    // Stream chunks around new position
    this.streamChunksAround(this.px, this.pz);

    // Move sky dome, clouds, and ground seamlessly with player
    this.skyMesh.position.set(this.px, 0, this.pz);
    this.cloudsGroup.position.set(this.px, 0, this.pz);
    this.cloudsGroup.rotation.y += dtSec * 0.008;
    this.groundMesh.position.set(this.px, 0, this.pz);
    this.waterTex.offset.y -= dtSec * 0.5;

    // Update 3D player model
    this.avatar.root.position.set(this.px, this.py, this.pz);
    this.avatar.root.rotation.y = -this.headingRad;
    this.avatar.update(dtSec, forwardSpeed, this.steerVisual, isVanBoost, this.py > 0.05);

    // Smooth camera update (First-Person vs Third-Person PS1 Chase Cam)
    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / Math.max(1, cfg.boostMaxSpeed));
    const targetFov = isVanBoost ? 84 : 66 + speedRatio * 10;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dtSec * 8);
    this.camera.updateProjectionMatrix();

    if (!this.draggingLook && Math.abs(forwardSpeed) > 1.2) {
      this.camOrbitYaw *= Math.max(0, 1 - dtSec * 4);
    }

    if (this.cameraMode === 'first-person') {
      const bob =
        Math.abs(forwardSpeed) > 0.6 && this.py < 0.05
          ? Math.sin((this.headBobPhase += dtSec * (this.mode === 'walk' ? 10 : 14))) *
            (this.mode === 'walk' ? 0.11 : 0.045)
          : 0;
      const shakeX = isVanBoost ? (Math.random() - 0.5) * 0.14 : 0;
      const shakeY = isVanBoost ? (Math.random() - 0.5) * 0.1 : 0;
      this.camera.position.set(this.px + shakeX, this.py + cfg.eyeHeight + bob + shakeY, this.pz);
      this.camera.lookAt(
        this.px + nFwdX * 30,
        this.py + cfg.eyeHeight + bob - Math.sin(this.camOrbitPitch) * 14,
        this.pz + nFwdZ * 30,
      );
    } else {
      const dist = this.mode === 'van' ? (isVanBoost ? 11.4 : 9.4) : this.mode === 'walk' ? 5.8 : 6.8;
      const height = this.mode === 'van' ? 4.8 : 3.4;
      const camYaw = this.headingRad + this.camOrbitYaw;
      const desiredPos = new THREE.Vector3(
        this.px - Math.sin(camYaw) * dist,
        this.py + height + this.camOrbitPitch * 5,
        this.pz + Math.cos(camYaw) * dist,
      );
      const desiredLook = new THREE.Vector3(
        this.px + nFwdX * 4,
        this.py + (this.mode === 'van' ? 2.1 : 1.4),
        this.pz + nFwdZ * 4,
      );
      this.smoothedCamPos.lerp(desiredPos, Math.min(1, dtSec * 8.5));
      this.smoothedLookTarget.lerp(desiredLook, Math.min(1, dtSec * 11));
      const shakeX = isVanBoost ? (Math.random() - 0.5) * 0.22 : 0;
      const shakeY = isVanBoost ? (Math.random() - 0.5) * 0.14 : 0;
      this.camera.position.set(this.smoothedCamPos.x + shakeX, this.smoothedCamPos.y + shakeY, this.smoothedCamPos.z);
      this.camera.lookAt(this.smoothedLookTarget);
    }

    this.renderer.render(this.scene, this.camera);

    // Periodic street name lookup
    this.streetCheckTimer += dtSec;
    if (this.streetCheckTimer >= 0.45) {
      this.streetCheckTimer = 0;
      this.currentStreetName = findNearestRoadName(
        this.px,
        this.pz,
        Array.from(this.chunks.values()).map((c) => c.data),
      );
    }

    const movedMeters = Math.hypot(this.px - prevX, this.pz - prevZ);
    const latLng = worldToLatLng(this.px, this.pz);
    const curChunk = worldToChunk(this.px, this.pz);
    const activeHere = this.chunks.get(chunkKey(curChunk.cx, curChunk.cz));

    return {
      movedMeters,
      jumped,
      hud: {
        lat: latLng.lat,
        lng: latLng.lng,
        headingDeg: normalizeHeading((this.headingRad * 180) / Math.PI),
        speedMph: Math.abs(forwardSpeed) * 2.23694,
        isMoving: Math.abs(forwardSpeed) > 0.6,
        isBoosting: isVanBoost,
        isDrifting,
        isAirborne: this.py > 0.08,
        nitro: this.nitro,
        steerNormalized: this.steerVisual,
        streetName: this.currentStreetName,
        osmChunksLoaded: this.osmChunksLoaded,
        usingOsmHere: activeHere?.data.source === 'osm',
      },
    };
  }

  public getSpawnLatLng(): { lat: number; lng: number } {
    return { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng };
  }

  public getTotalMiles(meters: number): number {
    return metersToMiles(meters);
  }
}
