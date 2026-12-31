import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { SPAWN_LOCATION, TRAVERSAL_MODES } from './constants';
import { getJoplinWorldBounds, latLngToWorld, normalizeHeading, worldToLatLng } from './geo';
import { JoplinChunkStreamer } from './chunkStreamer';
import { buildJoplinHeroLandmarks } from './joplinLandmarks';
import { buildJoplinWorldLayout, type JoplinWorldLayout, type StuntRampDef } from './joplinWorldData';
import { PbrParticleSystem } from './pbrParticles';
import {
  createCloudTexture,
  createFacadePbrMaps,
  createGroundTexture,
  createNeonSignTexture,
  createSidewalkTexture,
  createWetRoadPbrMaps,
} from './pbrTextures';
import { createAiTrafficCar, createPedestrian, createPlayerRig, type PlayerRig } from './pbrVehicles';
import type { CameraMode, EraMode, GameHudState, TraversalModeId } from './types';

export interface InputSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  space: boolean;
}

interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface AiCar {
  mesh: THREE.Group;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneOffset: number;
  speed: number;
  minBound: number;
  maxBound: number;
  knockVx: number;
  knockVz: number;
}

interface WalkerNpc {
  group: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  sx: number;
  sz: number;
  ex: number;
  ez: number;
  t: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

export interface EngineCallbacks {
  onCrash: () => void;
  onJump: () => void;
  onRampLaunch: () => void;
  onRampLand: () => void;
}

export class PbrGameEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sky: Sky;
  private readonly cloudGroup = new THREE.Group();
  private readonly cloudMats: THREE.SpriteMaterial[] = [];
  private readonly sunVec = new THREE.Vector3();

  private readonly worldRoot = new THREE.Group();
  private readonly aiRoot = new THREE.Group();
  private readonly npcRoot = new THREE.Group();
  private readonly particles = new PbrParticleSystem();
  private readonly player: PlayerRig;
  private chunkStreamer!: JoplinChunkStreamer;

  private layout: JoplinWorldLayout;
  private colliders: Collider[] = [];
  private ramps: StuntRampDef[] = [];
  private aiCars: AiCar[] = [];
  private npcs: WalkerNpc[] = [];
  private facadeMats: THREE.MeshStandardMaterial[] = [];
  private roadMat: THREE.MeshStandardMaterial;
  private sidewalkMat: THREE.MeshStandardMaterial;
  private groundMat: THREE.MeshStandardMaterial;
  private neonTexCache = new Map<string, THREE.CanvasTexture>();
  private waterfallTex: THREE.CanvasTexture | null = null;

  private px = 0;
  private py = 0;
  private pz = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private headingRad = Math.PI; // South down Main St!
  private nitro = 100;
  private slowMoTimer = 0;
  private rampCooldown = 0;
  private airborneFromRamp = false;
  private lastRampHitKey = '';
  private streetName = 'Main St';
  private streetCheckTimer = 0;
  private smokeTimer = 0;
  private crashCooldown = 0;
  private headBobPhase = 0;

  private readonly worldBounds = getJoplinWorldBounds();
  private camPos = new THREE.Vector3(0, 4.5, -10);
  private camLook = new THREE.Vector3(0, 1.8, 0);

  private era: EraMode;
  private cameraMode: CameraMode;
  private mode: TraversalModeId;
  private readonly callbacks: EngineCallbacks;

  constructor(
    container: HTMLElement,
    initialEra: EraMode,
    initialCamera: CameraMode,
    initialMode: TraversalModeId,
    callbacks: EngineCallbacks,
  ) {
    this.era = initialEra;
    this.cameraMode = initialCamera;
    this.mode = initialMode;
    this.callbacks = callbacks;

    // Full native resolution WebGLRenderer with ACES Filmic tone mapping & soft shadows!
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.48;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'pbr-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.3, 2200);

    // Post-processing: RenderPass -> ultra-subtle UnrealBloomPass (ONLY headlights/flames, zero building glow!) -> OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.08,
      0.2,
      1.6,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    // Three.js physical atmospheric Sky shader (zero purple synthwave!)
    this.sky = new Sky();
    this.sky.scale.setScalar(1800);
    this.scene.add(this.sky);

    // Soft drifting volumetric-style Missouri cloud layer
    const cloudTex = createCloudTexture();
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: 0xf4f4f0,
        transparent: true,
        opacity: 0.42,
        fog: false,
        depthWrite: false,
      });
      this.cloudMats.push(mat);
      const sp = new THREE.Sprite(mat);
      const ang = (i / 24) * Math.PI * 2 + (i % 3) * 0.25;
      const dist = 360 + (i % 4) * 140;
      const height = 135 + (i % 5) * 32;
      sp.position.set(Math.cos(ang) * dist, height, Math.sin(ang) * dist);
      const sc = 170 + (i % 4) * 65;
      sp.scale.set(sc * 1.9, sc * 0.65, 1);
      this.cloudGroup.add(sp);
    }
    this.scene.add(this.cloudGroup);

    // Realistic Missouri daylight directional sun + cool sky/earth hemisphere bounce
    this.hemiLight = new THREE.HemisphereLight(0x9ec0e6, 0x625747, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.55);
    this.sunLight.position.set(180, 140, 260);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 600;
    const d = 145;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Weathered, cracked Missouri grey-charcoal asphalt PBR material
    const roadMaps = createWetRoadPbrMaps();
    this.roadMat = new THREE.MeshStandardMaterial({
      map: roadMaps.map,
      roughnessMap: roadMaps.roughnessMap,
      bumpMap: roadMaps.bumpMap,
      bumpScale: 0.12,
      metalness: 0.08,
      roughness: 1.0,
    });

    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: createSidewalkTexture(),
      roughness: 0.9,
      metalness: 0.02,
    });

    this.groundMat = new THREE.MeshStandardMaterial({
      map: createGroundTexture(),
      color: 0xbcbab0,
      roughness: 0.96,
      metalness: 0.01,
    });

    // 6 desaturated, weathered Midwest PBR facade materials with ground grime & dark reflective glass!
    const specs: Array<[string, string, string, number, number, boolean]> = [
      ['#78483d', '#633a31', '#a49b8c', 4, 4, false], // weathered red brick
      ['#9e9381', '#8a7f6f', '#b8b0a1', 3, 4, false], // aged Midwest limestone
      ['#697078', '#585f66', '#8d9399', 2, 4, true],  // concrete commercial glass
      ['#8a7056', '#755e47', '#aba08e', 4, 4, false], // muted sandstone
      ['#4a423e', '#3c3532', '#756f6a', 4, 4, false], // dark soot loft brick
      ['#afa698', '#9c9385', '#c8c1b4', 3, 4, false], // weathered cream stucco
    ];
    this.facadeMats = specs.map(([base, alt, trim, cols, rows, modern], idx) => {
      const m = createFacadePbrMaps(base, alt, trim, cols, rows, idx * 17 + 3, modern);
      return new THREE.MeshStandardMaterial({
        map: m.map,
        emissiveMap: m.emissiveMap,
        emissive: new THREE.Color(0xcfa368),
        emissiveIntensity: 0.22,
        bumpMap: m.bumpMap,
        bumpScale: 0.16,
        roughnessMap: m.roughnessMap,
        roughness: 1.0,
        metalness: modern ? 0.24 : 0.05,
      });
    });

    // Build initial world, dynamic 5x5 chunk streamer, AI traffic, pedestrians & player rig
    this.chunkStreamer = new JoplinChunkStreamer(this.roadMat, this.sidewalkMat, this.facadeMats);
    this.scene.add(this.worldRoot, this.chunkStreamer.root, this.aiRoot, this.npcRoot, this.particles.group);
    this.layout = buildJoplinWorldLayout(this.era);
    this.rebuildWorld();
    this.spawnTraffic();
    this.spawnPedestrians();

    this.player = createPlayerRig();
    this.player.setMode(this.mode);
    this.scene.add(this.player.root);

    this.applyEraLighting();
    this.updateCamInstant();

    window.addEventListener('resize', () => this.onResize());
  }

  private onResize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private bakeSkyEnvironment(): void {
    // Clamp the PMREM IBL source to a realistic soft daylight sky sphere instead of raw HDR Sky
    // so white limestone/stucco/paint never blow out into nuclear white glow!
    const envScene = new THREE.Scene();
    const is2026 = this.era === '2026';
    const envDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({
        color: is2026 ? 0x9bb2c9 : 0x8e9699,
        side: THREE.BackSide,
      }),
    );
    const groundHalf = new THREE.Mesh(
      new THREE.SphereGeometry(19.5, 16, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({
        color: is2026 ? 0x5c574b : 0x4c4a42,
        side: THREE.BackSide,
      }),
    );
    envScene.add(envDome, groundHalf);
    const rt = this.pmrem.fromScene(envScene, 0.04);
    if (this.scene.environment) this.scene.environment.dispose();
    this.scene.environment = rt.texture;
  }

  private applyEraLighting(): void {
    const is2026 = this.era === '2026';
    const u = this.sky.material.uniforms;

    if (is2026) {
      // Crisp, realistic Midwest late-afternoon daylight!
      u.turbidity.value = 4.6;
      u.rayleigh.value = 1.65;
      u.mieCoefficient.value = 0.004;
      u.mieDirectionalG.value = 0.8;
      const phi = THREE.MathUtils.degToRad(90 - 24);
      const theta = THREE.MathUtils.degToRad(215);
      this.sunVec.setFromSphericalCoords(1, phi, theta);
      u.sunPosition.value.copy(this.sunVec);

      this.renderer.toneMappingExposure = 0.48;
      this.scene.fog = new THREE.FogExp2(0xc4d0dc, 0.00045);
      this.sunLight.color.setHex(0xfff0d6);
      this.sunLight.intensity = 2.0;
      this.hemiLight.color.setHex(0x9ec0e6);
      this.hemiLight.groundColor.setHex(0x63594a);
      this.hemiLight.intensity = 0.65;
      this.bloomPass.strength = 0.08;
      this.groundMat.color.setHex(0xaea99c);
      for (const fm of this.facadeMats) fm.emissiveIntensity = 0.18;
      for (const cm of this.cloudMats) { cm.color.setHex(0xe8e9e5); cm.opacity = 0.36; }
    } else {
      // Moody, overcast/humid pre-storm 2010 Missouri afternoon (muted grey-amber, NOT purple!)
      u.turbidity.value = 9.0;
      u.rayleigh.value = 1.05;
      u.mieCoefficient.value = 0.009;
      u.mieDirectionalG.value = 0.72;
      const phi = THREE.MathUtils.degToRad(90 - 20);
      const theta = THREE.MathUtils.degToRad(225);
      this.sunVec.setFromSphericalCoords(1, phi, theta);
      u.sunPosition.value.copy(this.sunVec);

      this.renderer.toneMappingExposure = 0.5;
      this.scene.fog = new THREE.FogExp2(0xa6a9a2, 0.00065);
      this.sunLight.color.setHex(0xd6ccba);
      this.sunLight.intensity = 1.1;
      this.hemiLight.color.setHex(0x9ea6a8);
      this.hemiLight.groundColor.setHex(0x524e44);
      this.hemiLight.intensity = 0.72;
      this.bloomPass.strength = 0.06;
      this.groundMat.color.setHex(0x969589);
      for (const fm of this.facadeMats) fm.emissiveIntensity = 0.14;
      for (const cm of this.cloudMats) { cm.color.setHex(0xc4c7c2); cm.opacity = 0.62; }
    }
    this.bakeSkyEnvironment();
  }

  private getNeonTex(label: string): THREE.CanvasTexture {
    const cached = this.neonTexCache.get(label);
    if (cached) return cached;
    const palette = ['#9c3c36', '#3b6d75', '#a88438', '#8c5236', '#4a6b85'];
    const color = palette[label.length % palette.length];
    const tex = createNeonSignTexture(label, color);
    this.neonTexCache.set(label, tex);
    return tex;
  }

  private rebuildWorld(): void {
    this.worldRoot.clear();
    this.colliders = [];
    this.ramps = this.layout.ramps;

    // Vast Joplin ground plane
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.worldRoot.add(ground);

    // Weathered grey-charcoal roads + raised concrete curbs + sidewalks + grass verges + storm drains
    // + streetlights + wooden utility poles with sagging power lines + fire hydrants!
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x54595e, metalness: 0.58, roughness: 0.52 });
    const woodPoleMat = new THREE.MeshStandardMaterial({ color: 0x4f3d2d, roughness: 0.94, metalness: 0.02 });
    const wireMat = new THREE.LineBasicMaterial({ color: 0x1c1d1f, transparent: true, opacity: 0.72 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x9b9b94, roughness: 0.92, metalness: 0.02 });
    const vergeMat = new THREE.MeshStandardMaterial({ color: 0x505a3c, roughness: 0.95 });
    const drainMat = new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.85, metalness: 0.45 });
    const hydrantMat = new THREE.MeshStandardMaterial({ color: 0x8f2d28, roughness: 0.68, metalness: 0.32 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xf4e3c1 });
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0xe6cda0,
      transparent: true,
      opacity: 0.04,
      depthWrite: false,
    });

    for (const r of this.layout.roads) {
      const rotZ = Math.atan2(r.dirX, r.dirZ);
      const midX = (r.startX + r.endX) * 0.5;
      const midZ = (r.startZ + r.endZ) * 0.5;
      const perpX = -r.dirZ;
      const perpZ = r.dirX;

      // Grass verge apron extending out toward buildings
      const verge = new THREE.Mesh(new THREE.PlaneGeometry(r.width + 18, r.length + 18), vergeMat);
      verge.rotation.x = -Math.PI / 2;
      verge.rotation.z = rotZ;
      verge.position.set(midX, 0.02, midZ);
      verge.receiveShadow = true;
      this.worldRoot.add(verge);

      // Weathered concrete sidewalk apron
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(r.width + 8.8, r.length + 14), this.sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.rotation.z = rotZ;
      sw.position.set(midX, 0.04, midZ);
      sw.receiveShadow = true;
      this.worldRoot.add(sw);

      // Raised concrete curbs along both edges of arterials
      if (r.isArterial) {
        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, r.length + 8), curbMat);
          curb.rotation.y = rotZ;
          curb.position.set(midX + perpX * side * (r.width * 0.5 + 0.22), 0.14, midZ + perpZ * side * (r.width * 0.5 + 0.22));
          curb.receiveShadow = true;
          this.worldRoot.add(curb);
        }
      }

      // Weathered cracked asphalt road surface
      const roadGeo = new THREE.PlaneGeometry(r.width, r.length + r.width * 0.5);
      const uvs = roadGeo.attributes.uv;
      const rep = Math.max(1, r.length / 18);
      for (let i = 0; i < uvs.count; i++) uvs.setY(i, uvs.getY(i) * rep);
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = rotZ;
      road.position.set(midX, 0.08 + (r.isArterial ? 0.02 : 0), midZ);
      road.receiveShadow = true;
      this.worldRoot.add(road);

      // Streetlights, fire hydrants & storm drains along Main St, 7th St, and Rangeline
      if (r.name === 'Main St' || r.name.includes('7th St') || r.name === 'Rangeline Rd') {
        const step = 62;
        for (let t = 30; t < r.length - 30; t += step) {
          const bx = r.startX + r.dirX * t;
          const bz = r.startZ + r.dirZ * t;
          if (Math.hypot(bx, bz) > 1550 && r.name !== 'Rangeline Rd') continue;
          for (const side of [-1, 1]) {
            const lx = bx + perpX * side * (r.width * 0.5 + 2.2);
            const lz = bz + perpZ * side * (r.width * 0.5 + 2.2);
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.2, 6), poleMat);
            pole.position.set(lx, 4.1, lz);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.14), poleMat);
            arm.position.set(lx - perpX * side * 1.1, 8.1, lz - perpZ * side * 1.1);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), bulbMat);
            bulb.position.set(lx - perpX * side * 2.1, 7.98, lz - perpZ * side * 2.1);
            const pool = new THREE.Mesh(new THREE.CircleGeometry(6.2, 12), poolMat);
            pool.rotation.x = -Math.PI / 2;
            pool.position.set(lx - perpX * side * 2.6, 0.12, lz - perpZ * side * 2.6);
            this.worldRoot.add(pole, arm, bulb, pool);

            // Storm drain grate recessed along the curb gutter
            if (Math.round(t / step) % 2 === 0) {
              const grate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 1.35), drainMat);
              grate.rotation.y = rotZ;
              grate.position.set(bx + perpX * side * (r.width * 0.5 - 0.55), 0.11, bz + perpZ * side * (r.width * 0.5 - 0.55));
              this.worldRoot.add(grate);
            }
          }

          // Chipped red cast-iron fire hydrant on alternating curbs
          if (Math.round(t / step) % 2 === 1) {
            const hs = Math.round(t / step) % 4 === 1 ? 1 : -1;
            const hx = bx + perpX * hs * (r.width * 0.5 + 1.45);
            const hz = bz + perpZ * hs * (r.width * 0.5 + 1.45);
            const hyd = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.95, 7), hydrantMat);
            hyd.position.set(hx, 0.52, hz);
            hyd.castShadow = true;
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.18, 7), hydrantMat);
            cap.position.set(hx, 1.04, hz);
            this.worldRoot.add(hyd, cap);
          }
        }
      }

      // Wooden utility poles + sagging catenary power lines along Main St, 7th St, and 20th St!
      if (r.name === 'Main St' || r.name.includes('7th St') || r.name === '20th St') {
        const uStep = 56;
        const side = r.name === 'Main St' ? 1 : -1;
        let prevTop: THREE.Vector3 | null = null;
        for (let t = 30; t < r.length - 30; t += uStep) {
          const px = r.startX + r.dirX * t + perpX * side * (r.width * 0.5 + 3.8);
          const pz = r.startZ + r.dirZ * t + perpZ * side * (r.width * 0.5 + 3.8);
          if (Math.hypot(px, pz) > 1550) { prevTop = null; continue; }

          const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 11.2, 6), woodPoleMat);
          uPole.position.set(px, 5.6, pz);
          uPole.castShadow = true;
          const cross = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 3.0), woodPoleMat);
          cross.rotation.y = rotZ + Math.PI / 2;
          cross.position.set(px, 10.3, pz);
          this.worldRoot.add(uPole, cross);

          const curTop = new THREE.Vector3(px, 10.3, pz);
          if (prevTop && prevTop.distanceTo(curTop) < uStep * 1.4) {
            for (const off of [-1.05, 0, 1.05]) {
              const a = new THREE.Vector3(prevTop.x + perpX * off, prevTop.y, prevTop.z + perpZ * off);
              const b = new THREE.Vector3(curTop.x + perpX * off, curTop.y, curTop.z + perpZ * off);
              const mid = new THREE.Vector3((a.x + b.x) * 0.5, a.y - 1.5, (a.z + b.z) * 0.5);
              const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
              const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(8)), wireMat);
              this.worldRoot.add(line);
            }
          }
          prevTop = curTop;
        }
      }
    }

    // Parks + dense natural Missouri oak/maple tree lines (3 realistic muted foliage tones!)
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4b5c3c, roughness: 0.95 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2b, roughness: 0.94 });
    const foliageMats = [
      new THREE.MeshStandardMaterial({ color: 0x3f5734, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x4c6139, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x5d5a34, roughness: 0.92, flatShading: true }), // muted late-summer oak/maple tint
    ];
    for (const pk of this.layout.parks) {
      // Lower park grass pad top cleanly to y=0.055 so crossing asphalt roads (y=0.10) are NEVER buried!
      const pad = new THREE.Mesh(new THREE.BoxGeometry(pk.width, 0.08, pk.depth), grassMat);
      pad.position.set(pk.x, 0.015, pk.z);
      pad.receiveShadow = true;
      this.worldRoot.add(pad);
      // Skip automatic ring trees inside Route 66 Mural Park so the mural wall stays unobstructed!
      if (pk.name === 'Route 66 Mural Park') continue;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const rad = Math.min(pk.width, pk.depth) * (0.28 + (i % 3) * 0.09);
        const tx = pk.x + Math.cos(a) * rad;
        const tz = pk.z + Math.sin(a) * rad;
        // Keep central sightlines / 26th St approach & Maiden Ln spawn camera free of blocking trees
        if (Math.abs(tz - pk.z) < 20) continue;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.52, 4.4, 6), trunkMat);
        trunk.position.set(tx, 2.2, tz);
        trunk.castShadow = true;
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8 + (i % 3) * 1.1, 0), foliageMats[i % foliageMats.length]);
        crown.position.set(tx, 6.6 + (i % 2) * 0.8, tz);
        crown.castShadow = true;
        this.worldRoot.add(trunk, crown);
      }
    }

    // Horizon Ozark oak/maple tree belts framing the outer city so you never see an empty flat void!
    const rings = [
      { cx: 0, cz: 0, rad: 490, count: 44 },
      { cx: 0, cz: 0, rad: 780, count: 52 },
      { cx: latLngToWorld(37.0642, -94.5256).x, cz: latLngToWorld(37.0642, -94.5256).z, rad: 210, count: 28 },
    ];
    for (let ri = 0; ri < rings.length; ri++) {
      const rg = rings[ri];
      for (let i = 0; i < rg.count; i++) {
        const a = (i / rg.count) * Math.PI * 2 + ri * 0.35;
        const rr = rg.rad + ((i * 37) % 45) - 22;
        const tx = rg.cx + Math.cos(a) * rr;
        const tz = rg.cz + Math.sin(a) * rr;
        // Avoid placing horizon trees directly on major roads
        let onRoad = false;
        for (const r of this.layout.roads) {
          const rx = r.endX - r.startX;
          const rz = r.endZ - r.startZ;
          const lenSq = rx * rx + rz * rz;
          const t = Math.max(0, Math.min(1, ((tx - r.startX) * rx + (tz - r.startZ) * rz) / lenSq));
          if (Math.hypot(tx - (r.startX + t * rx), tz - (r.startZ + t * rz)) < r.width * 0.65 + 6) {
            onRoad = true;
            break;
          }
        }
        if (onRoad) continue;
        const h = 7.5 + (i % 4) * 2.2;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, h * 0.55, 5), trunkMat);
        trunk.position.set(tx, h * 0.275, tz);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(4.8 + (i % 3) * 1.6, 0), foliageMats[(i + ri) % foliageMats.length]);
        crown.position.set(tx, h * 0.75, tz);
        this.worldRoot.add(trunk, crown);
      }
    }

    // Multi-part PBR storefronts (cornices, weathered awnings, rooftop HVAC units, muted signage!)
    const corniceMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.84, metalness: 0.1 });
    const hvacMat = new THREE.MeshStandardMaterial({ color: 0x7a7f84, roughness: 0.65, metalness: 0.5 });
    const awningColors = [0x6e3430, 0x344d5e, 0x3e5740, 0x8a6f35, 0x5c463b];

    for (const b of this.layout.buildings) {
      const mat = this.facadeMats[b.facadeIdx % this.facadeMats.length];
      const box = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), mat);
      box.position.set(b.x, b.height * 0.5, b.z);
      box.castShadow = true;
      box.receiveShadow = true;
      this.worldRoot.add(box);

      // Rooftop parapet cornice
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.width + 1.1, 0.9, b.depth + 1.1), corniceMat);
      cornice.position.set(b.x, b.height + 0.4, b.z);
      this.worldRoot.add(cornice);

      // Stepped Midwest brick parapet on select downtown storefronts!
      if (b.steppedParapet) {
        const faceSign = b.x < 0 ? 1 : -1;
        const stepPar = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 2.2, b.depth * 0.56),
          mat,
        );
        stepPar.position.set(b.x + faceSign * (b.width * 0.5 - 0.3), b.height + 1.6, b.z);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, b.depth * 0.6), corniceMat);
        cap.position.set(b.x + faceSign * (b.width * 0.5 - 0.3), b.height + 2.8, b.z);
        this.worldRoot.add(stepPar, cap);
      }

      // Stone water-table base trim band grounding the building visually
      if (b.kind !== 'house') {
        const waterTable = new THREE.Mesh(
          new THREE.BoxGeometry(b.width + 0.6, 1.1, b.depth + 0.6),
          new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 }),
        );
        waterTable.position.set(b.x, 0.55, b.z);
        this.worldRoot.add(waterTable);

        const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 2.4), hvacMat);
        hvac.position.set(b.x + (b.id % 2 === 0 ? -3 : 3), b.height + 1.5, b.z);
        this.worldRoot.add(hvac);
      }

      // Projecting storefront awning facing the street
      if (b.kind === 'downtown') {
        const faceSign = b.x < 0 ? 1 : -1;
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.5, b.depth * 0.78),
          new THREE.MeshStandardMaterial({ color: awningColors[b.id % awningColors.length], roughness: 0.55 }),
        );
        awning.position.set(b.x + faceSign * (b.width * 0.5 + 1.1), 3.8, b.z);
        awning.castShadow = true;
        this.worldRoot.add(awning);
      }

      // Glowing neon storefront sign!
      if (b.neonLabel) {
        const faceSign = b.x < 0 ? 1 : -1;
        const signMat = new THREE.MeshBasicMaterial({ map: this.getNeonTex(b.neonLabel) });
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 9.5), signMat);
        sign.position.set(b.x + faceSign * (b.width * 0.5 + 0.9), Math.min(b.height - 1.4, 7.6), b.z);
        this.worldRoot.add(sign);
      }

      this.colliders.push({
        minX: b.x - b.width * 0.5,
        maxX: b.x + b.width * 0.5,
        minZ: b.z - b.depth * 0.5,
        maxZ: b.z + b.depth * 0.5,
      });
    }

    // Open gravel/asphalt parking lots with parked cars & alley dumpsters!
    const lotMat = new THREE.MeshStandardMaterial({ color: 0x56585c, roughness: 0.94, metalness: 0.03 });
    const dumpsterMat = new THREE.MeshStandardMaterial({ color: 0x394a3c, roughness: 0.82, metalness: 0.45 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.88, metalness: 0.15 });
    const parkedColors = [0x6e7378, 0x3c4a5c, 0x73322e, 0xc7c3b8, 0x3f5243, 0x877b62, 0x2d3033];
    for (let li = 0; li < this.layout.parkingLots.length; li++) {
      const lot = this.layout.parkingLots[li];
      const pad = new THREE.Mesh(new THREE.BoxGeometry(lot.width, 0.12, lot.depth), lotMat);
      pad.position.set(lot.x, 0.06, lot.z);
      pad.receiveShadow = true;
      this.worldRoot.add(pad);

      // Alley dumpster tucked along back corner of parking lots
      if (li % 2 === 0) {
        const dump = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.45, 1.5), dumpsterMat);
        dump.position.set(lot.x + (lot.x < 0 ? -lot.width * 0.36 : lot.width * 0.36), 0.78, lot.z + lot.depth * 0.34);
        dump.castShadow = true;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 1.6), lidMat);
        lid.position.set(dump.position.x, 1.56, dump.position.z);
        this.worldRoot.add(dump, lid);
      }

      // Add 1-2 parked Midwest cars inside nearby downtown/Rangeline lots
      if (Math.hypot(lot.x, lot.z) < 1200 || li % 3 === 0) {
        const carA = createAiTrafficCar(parkedColors[li % parkedColors.length]);
        carA.position.set(lot.x - 4.5, 0.12, lot.z - 5);
        carA.rotation.y = Math.PI / 2;
        this.worldRoot.add(carA);
        if (lot.depth > 28) {
          const carB = createAiTrafficCar(parkedColors[(li + 3) % parkedColors.length]);
          carB.position.set(lot.x + 4.5, 0.12, lot.z + 6);
          carB.rotation.y = Math.PI / 2;
          this.worldRoot.add(carB);
        }
      }
    }

    // Hand-built iconic Joplin hero landmarks + green overhead intersection street signs!
    const heroResult = buildJoplinHeroLandmarks(this.era, this.layout.overheadSigns);
    this.waterfallTex = heroResult.waterfallTex;
    this.worldRoot.add(heroResult.group);

    // Weathered Route 66 Stunt Ramps (muted industrial steel + painted yellow hazard lip)
    const rampEdgeMat = new THREE.MeshStandardMaterial({ color: 0xc29c3a, roughness: 0.68, metalness: 0.25 });
    for (const rp of this.ramps) {
      const rampGroup = new THREE.Group();
      rampGroup.position.set(rp.x, 0.08, rp.z);
      rampGroup.rotation.y = -rp.headingRad;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(rp.length, 0);
      shape.lineTo(rp.length, rp.height);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: rp.width, bevelEnabled: false });
      geo.rotateY(Math.PI / 2);
      geo.translate(-rp.width * 0.5, 0, rp.length * 0.5);
      const body = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.72, metalness: 0.35 }),
      );
      body.castShadow = true;
      const lipGlow = new THREE.Mesh(new THREE.BoxGeometry(rp.width + 0.4, 0.35, 0.7), rampEdgeMat);
      lipGlow.position.set(0, rp.height, -rp.length * 0.5 + 0.4);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, rp.length), new THREE.MeshStandardMaterial({ color: 0x8c3a32, roughness: 0.75 }));
      sideL.position.set(-rp.width * 0.5, 0.45, 0);
      const sideR = sideL.clone(); sideR.position.x = rp.width * 0.5;
      rampGroup.add(body, lipGlow, sideL, sideR);
      this.worldRoot.add(rampGroup);
    }

    // Downtown overhead steel MAIN ST arch
    const archMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.65, roughness: 0.48 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 11.5, 1.1), archMat);
    postL.position.set(-12.5, 5.75, 42);
    const postR = postL.clone(); postR.position.x = 12.5;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(24, 3.0, 0.9),
      new THREE.MeshBasicMaterial({ map: this.getNeonTex('ROUTE 66 • JOPLIN') }),
    );
    banner.position.set(0, 11.4, 42);
    this.worldRoot.add(postL, postR, banner);

    // Stream continuous 5x5 Joplin chunks around the player so there is NEVER an empty void!
    this.chunkStreamer.configure(this.era, this.layout, this.colliders, this.px, this.pz);
  }

  private spawnTraffic(): void {
    this.aiRoot.clear();
    this.aiCars = [];
    // Realistic Missouri daily-driver paint palette
    const colors = [0x78322c, 0x3b4d63, 0x998e75, 0x3f5242, 0x5c5e62, 0xc9c6bc, 0x2d3035, 0x4f6473];
    const r7 = latLngToWorld(37.0826, -94.5133).z;
    const rlX = latLngToWorld(37.0806, -94.4773).x;

    // 16 clearcoat AI cars cruising Main St, 7th St, and Rangeline Rd!
    for (let i = 0; i < 6; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? -4.2 : 4.2;
      const z = -240 + i * 110;
      const mesh = createAiTrafficCar(colors[i % colors.length]);
      mesh.position.set(laneOffset, 0, z);
      mesh.rotation.y = dir === 1 ? Math.PI : 0;
      this.aiRoot.add(mesh);
      this.aiCars.push({ mesh, x: laneOffset, z, axis: 'z', dir, laneOffset, speed: 12 + (i % 3) * 3.5, minBound: -380, maxBound: 680, knockVx: 0, knockVz: 0 });
    }
    for (let i = 0; i < 6; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneZ = r7 + (dir === 1 ? 4.2 : -4.2);
      const x = -500 + i * 240;
      const mesh = createAiTrafficCar(colors[(i + 2) % colors.length]);
      mesh.position.set(x, 0, laneZ);
      mesh.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      this.aiRoot.add(mesh);
      this.aiCars.push({ mesh, x, z: laneZ, axis: 'x', dir, laneOffset: laneZ, speed: 14 + (i % 3) * 3, minBound: -700, maxBound: 2600, knockVx: 0, knockVz: 0 });
    }
    for (let i = 0; i < 4; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneX = rlX + (dir === 1 ? -4.4 : 4.4);
      const z = -300 + i * 260;
      const mesh = createAiTrafficCar(colors[(i + 4) % colors.length]);
      mesh.position.set(laneX, 0, z);
      mesh.rotation.y = dir === 1 ? Math.PI : 0;
      this.aiRoot.add(mesh);
      this.aiCars.push({ mesh, x: laneX, z, axis: 'z', dir, laneOffset: laneX, speed: 16 + (i % 2) * 4, minBound: -900, maxBound: 1400, knockVx: 0, knockVz: 0 });
    }
  }

  private spawnPedestrians(): void {
    this.npcRoot.clear();
    this.npcs = [];
    const shirts = [0x6e3a36, 0x3b4f63, 0x8a7542, 0x425742, 0x5c534c, 0x7a4e33, 0xaca89e];
    const pants = [0x2a2d33, 0x363a42, 0x2f3f52, 0x443e38];

    for (let i = 0; i < this.layout.sidewalkWalkers.length; i++) {
      const lane = this.layout.sidewalkWalkers[i];
      for (let j = 0; j < 3; j++) {
        const p = createPedestrian(shirts[(i + j) % shirts.length], pants[(i * 2 + j) % pants.length]);
        const t = (j + 0.3) / 3;
        p.group.position.set(lane.startX + (lane.endX - lane.startX) * t, 0.05, lane.startZ + (lane.endZ - lane.startZ) * t);
        this.npcRoot.add(p.group);
        this.npcs.push({
          ...p,
          sx: lane.startX,
          sz: lane.startZ,
          ex: lane.endX,
          ez: lane.endZ,
          t,
          dir: j % 2 === 0 ? 1 : -1,
          speed: 0.012 + (j % 3) * 0.005,
          phase: i * 1.4 + j * 2.1,
        });
      }
    }
  }

  public setEra(era: EraMode): void {
    if (this.era === era) return;
    this.era = era;
    this.layout = buildJoplinWorldLayout(era);
    this.rebuildWorld();
    this.applyEraLighting();
  }

  public setMode(mode: TraversalModeId): void {
    this.mode = mode;
    this.player.setMode(mode);
  }

  public setCameraMode(cam: CameraMode): void {
    this.cameraMode = cam;
  }

  public teleportTo(lat: number, lng: number, headingDeg?: number): void {
    const p = latLngToWorld(lat, lng);
    this.px = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, p.x));
    this.pz = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, p.z));
    this.py = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.slowMoTimer = 0;
    this.streetCheckTimer = 999;
    this.chunkStreamer.update(this.px, this.pz);
    if (typeof headingDeg === 'number') this.headingRad = (headingDeg * Math.PI) / 180;
    this.updateCamInstant();
  }

  private updateCamInstant(): void {
    const fx = Math.sin(this.headingRad);
    const fz = -Math.cos(this.headingRad);
    this.camPos.set(this.px - fx * 9.5, this.py + 4.2, this.pz - fz * 9.5);
    this.camLook.set(this.px + fx * 6, this.py + 1.8, this.pz + fz * 6);
  }

  public step(realDtSec: number, input: InputSnapshot): { hud: GameHudState; movedMeters: number } {
    // Slow-motion time dilation when launching off a Route 66 stunt ramp!
    this.slowMoTimer = Math.max(0, this.slowMoTimer - realDtSec);
    this.rampCooldown = Math.max(0, this.rampCooldown - realDtSec);
    this.crashCooldown = Math.max(0, this.crashCooldown - realDtSec);
    const timeScale = this.slowMoTimer > 0 ? 0.4 : 1.0;
    const dtSec = realDtSec * timeScale;

    const cfg = TRAVERSAL_MODES[this.mode];
    const prevX = this.px;
    const prevZ = this.pz;

    // Arcade Nitro drain / recharge
    const wantsBoost = this.mode === 'van' && input.boost;
    const isVanBoost = wantsBoost && this.nitro > 2;
    if (isVanBoost) this.nitro = Math.max(0, this.nitro - realDtSec * 26);
    else this.nitro = Math.min(100, this.nitro + realDtSec * 19);
    const isBoosting = this.mode === 'van' ? isVanBoost : input.boost && input.forward;

    const fwdX = Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    const rightX = Math.cos(this.headingRad);
    const rightZ = Math.sin(this.headingRad);

    let forwardSpeed = this.vx * fwdX + this.vz * fwdZ;
    let lateralSpeed = this.vx * rightX + this.vz * rightZ;

    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const accelInput = (input.forward || isVanBoost ? 1 : 0) - (input.backward ? 1 : 0);

    const speedTurnFactor =
      this.mode === 'walk'
        ? 1.0
        : Math.min(1.0, Math.abs(forwardSpeed) / 3.8 + 0.25) * (forwardSpeed < -0.5 ? -1 : 1);
    const driftTurnMul = this.mode === 'van' && input.space ? 1.52 : 1.0;
    this.headingRad += steerInput * cfg.turnRate * speedTurnFactor * driftTurnMul * dtSec;

    const topSpeed = isBoosting ? cfg.boostMaxSpeed : cfg.maxSpeed;
    if (input.forward || isVanBoost) {
      forwardSpeed = Math.min(topSpeed, forwardSpeed + cfg.acceleration * (isVanBoost ? 1.9 : 1) * dtSec);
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
      this.py < 0.1 &&
      (input.space || (Math.abs(steerInput) > 0.12 && Math.abs(forwardSpeed) > 19));
    const grip = isDrifting ? cfg.driftGrip * 0.42 : cfg.driftGrip;
    lateralSpeed *= Math.max(0, 1 - grip * dtSec);

    const nFwdX = Math.sin(this.headingRad);
    const nFwdZ = -Math.cos(this.headingRad);
    const nRightX = Math.cos(this.headingRad);
    const nRightZ = Math.sin(this.headingRad);
    this.vx = nFwdX * forwardSpeed + nRightX * lateralSpeed;
    this.vz = nFwdZ * forwardSpeed + nRightZ * lateralSpeed;

    // Jump & Route 66 Stunt Ramp detection
    const wasAirborne = this.py > 0.15;
    if (input.space && !wasAirborne && cfg.jumpVelocity > 0) {
      this.vy = cfg.jumpVelocity;
      this.callbacks.onJump();
    }

    if (this.rampCooldown <= 0 && !wasAirborne && Math.abs(forwardSpeed) > 14) {
      for (let i = 0; i < this.ramps.length; i++) {
        const rp = this.ramps[i];
        if (Math.hypot(this.px - rp.x, this.pz - rp.z) < 7.8) {
          this.vy = 14.5 + Math.min(8, Math.abs(forwardSpeed) * 0.22);
          this.slowMoTimer = 1.35; // 0.4x cinematic slow-motion!
          this.rampCooldown = 1.8;
          this.airborneFromRamp = true;
          this.lastRampHitKey = `${i}`;
          this.particles.spawnSparks(this.px, 0.8, this.pz, 22, 0xffbe0b);
          this.callbacks.onRampLaunch();
          break;
        }
      }
    }
    if (this.lastRampHitKey && this.rampCooldown <= 0.4) this.lastRampHitKey = '';

    this.vy -= 22 * dtSec;
    this.py += this.vy * dtSec;
    if (this.py <= 0) {
      if (wasAirborne && this.airborneFromRamp) {
        this.particles.spawnSparks(this.px, 0.4, this.pz, 26, 0xff8c1a);
        this.callbacks.onRampLand();
        this.airborneFromRamp = false;
      }
      this.py = 0;
      this.vy = 0;
    }

    // Move & smooth building AABB slide collisions
    let nextX = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, this.px + this.vx * dtSec));
    let nextZ = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, this.pz + this.vz * dtSec));
    const radius = this.mode === 'van' ? 1.65 : 0.72;

    const resolveBox = (c: Collider): void => {
      const pl = nextX + radius - c.minX;
      const pr = c.maxX - (nextX - radius);
      const pt = nextZ + radius - c.minZ;
      const pb = c.maxZ - (nextZ - radius);
      const m = Math.min(pl, pr, pt, pb);
      if (m === pl) nextX = c.minX - radius;
      else if (m === pr) nextX = c.maxX + radius;
      else if (m === pt) nextZ = c.minZ - radius;
      else nextZ = c.maxZ + radius;
      if (Math.hypot(this.vx, this.vz) > 10 && this.crashCooldown <= 0) {
        this.particles.spawnSparks(nextX, 1.0, nextZ, 12, 0xff8c1a);
        this.callbacks.onCrash();
        this.crashCooldown = 0.55;
      }
      this.vx *= 0.55;
      this.vz *= 0.55;
    };

    for (const c of this.colliders) {
      if (nextX + radius > c.minX && nextX - radius < c.maxX && nextZ + radius > c.minZ && nextZ - radius < c.maxZ) {
        resolveBox(c);
      }
    }
    this.chunkStreamer.checkCollisions(nextX, nextZ, radius, resolveBox);

    this.px = nextX;
    this.pz = nextZ;
    this.chunkStreamer.update(this.px, this.pz);

    // Update AI Traffic + Crash Knockback & Sparks!
    for (const car of this.aiCars) {
      car.x += car.knockVx * dtSec;
      car.z += car.knockVz * dtSec;
      car.knockVx *= Math.max(0, 1 - dtSec * 3.5);
      car.knockVz *= Math.max(0, 1 - dtSec * 3.5);

      if (car.axis === 'z') {
        car.z += car.dir * car.speed * dtSec;
        if (car.z > car.maxBound) car.z = car.minBound;
        if (car.z < car.minBound) car.z = car.maxBound;
        car.x += (car.laneOffset - car.x) * dtSec * 0.8;
      } else {
        car.x += car.dir * car.speed * dtSec;
        if (car.x > car.maxBound) car.x = car.minBound;
        if (car.x < car.minBound) car.x = car.maxBound;
        car.z += (car.laneOffset - car.z) * dtSec * 0.8;
      }
      car.mesh.position.set(car.x, 0, car.z);

      const dx = this.px - car.x;
      const dz = this.pz - car.z;
      const dist = Math.hypot(dx, dz);
      const hitR = this.mode === 'van' ? 3.55 : 2.35;
      if (dist < hitR && this.py < 2.2) {
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        const push = (hitR - dist) + 0.35;
        this.px += nx * push * 0.65;
        this.pz += nz * push * 0.65;
        car.knockVx -= nx * 16;
        car.knockVz -= nz * 16;
        this.vx = this.vx * 0.5 + nx * 8;
        this.vz = this.vz * 0.5 + nz * 8;
        if (this.crashCooldown <= 0) {
          this.particles.spawnSparks((this.px + car.x) * 0.5, 1.1, (this.pz + car.z) * 0.5, 22, 0xff8c1a);
          this.callbacks.onCrash();
          this.crashCooldown = 0.45;
        }
      }
    }

    // Update Sidewalk Pedestrians
    for (const npc of this.npcs) {
      npc.t += npc.dir * npc.speed * dtSec;
      if (npc.t >= 1) { npc.t = 1; npc.dir = -1; }
      if (npc.t <= 0) { npc.t = 0; npc.dir = 1; }
      npc.phase += dtSec * 7.5;
      npc.group.position.set(
        npc.sx + (npc.ex - npc.sx) * npc.t,
        0.06,
        npc.sz + (npc.ez - npc.sz) * npc.t,
      );
      npc.legL.rotation.x = Math.sin(npc.phase) * 0.55;
      npc.legR.rotation.x = -Math.sin(npc.phase) * 0.55;
    }

    // Tire smoke, drift skidmarks & realistic billowing rocket exhaust + fire puffs
    this.smokeTimer += dtSec;
    if (this.mode === 'van' && this.smokeTimer > 0.04) {
      this.smokeTimer = 0;
      const rearX = this.px - nFwdX * 2.8;
      const rearZ = this.pz - nFwdZ * 2.8;
      if (isDrifting) {
        this.particles.spawnSkid(rearX - nRightX * 1.1, rearZ - nRightZ * 1.1, -this.headingRad);
        this.particles.spawnSkid(rearX + nRightX * 1.1, rearZ + nRightZ * 1.1, -this.headingRad);
        this.particles.spawnSmoke(rearX - nRightX * 0.9, 0.35, rearZ - nRightZ * 0.9, 0xd4d2cc, 1.8, 0.52, 2.2, 0.9);
        this.particles.spawnSmoke(rearX + nRightX * 0.9, 0.35, rearZ + nRightZ * 0.9, 0xcac8c2, 1.8, 0.52, 2.2, 0.9);
      }
      if (isVanBoost) {
        this.particles.spawnFirePuff(rearX - nFwdX * 0.5, this.py + 2.8, rearZ - nFwdZ * 0.5, 1.35);
        this.particles.spawnSmoke(rearX - nFwdX * 1.6, this.py + 2.85, rearZ - nFwdZ * 1.6, 0xd6d4ce, 2.3, 0.62, 2.8, 1.15);
        if (Math.random() > 0.5) {
          this.particles.spawnSparks(rearX - nFwdX * 0.9, this.py + 2.75, rearZ - nFwdZ * 0.9, 3, 0xffd088);
        }
      }
    }

    this.particles.update(dtSec);

    // Move shadow sun, sky, & drifting clouds cleanly with player + scroll Grand Falls waterfall!
    if (this.waterfallTex) {
      this.waterfallTex.offset.y += realDtSec * 0.55;
    }
    this.sky.position.set(this.px, 0, this.pz);
    this.cloudGroup.position.set(this.px, 0, this.pz);
    this.cloudGroup.rotation.y += realDtSec * 0.004;
    this.sunLight.position.set(this.px + this.sunVec.x * 260, Math.max(85, this.sunVec.y * 260), this.pz + this.sunVec.z * 260);
    this.sunLight.target.position.set(this.px, 0, this.pz);

    // Update hero player rig & live suspension
    this.player.root.position.set(this.px, this.py, this.pz);
    this.player.root.rotation.y = -this.headingRad;
    this.player.update(realDtSec, forwardSpeed, steerInput, accelInput, isVanBoost, isDrifting, this.py > 0.1);

    // Tight, centered chase camera OR hood/bumper cam (C)
    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / Math.max(1, cfg.boostMaxSpeed));
    const targetFov = this.slowMoTimer > 0 ? 78 : isVanBoost ? 78 : 62 + speedRatio * 9;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, realDtSec * 8);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'chase') {
      const dist = this.mode === 'van' ? (isVanBoost ? 10.6 : 8.6) : this.mode === 'walk' ? 5.2 : 6.4;
      const height = this.mode === 'van' ? 3.9 : 2.9;
      const desiredPos = new THREE.Vector3(
        this.px - nFwdX * dist,
        this.py + height,
        this.pz - nFwdZ * dist,
      );
      const desiredLook = new THREE.Vector3(
        this.px + nFwdX * 8,
        this.py + (this.mode === 'van' ? 2.1 : 1.5),
        this.pz + nFwdZ * 8,
      );
      this.camPos.lerp(desiredPos, Math.min(1, realDtSec * 10));
      this.camLook.lerp(desiredLook, Math.min(1, realDtSec * 13));
      const sx = isVanBoost ? (Math.random() - 0.5) * 0.16 : 0;
      const sy = isVanBoost ? (Math.random() - 0.5) * 0.1 : 0;
      this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
      this.camera.lookAt(this.camLook);
    } else {
      const bob = Math.abs(forwardSpeed) > 0.5 && this.py < 0.1
        ? Math.sin((this.headBobPhase += realDtSec * (this.mode === 'walk' ? 10 : 14))) * (this.mode === 'walk' ? 0.08 : 0.025)
        : 0;
      const hoodOffset = this.mode === 'van' ? 2.85 : 0.55;
      const eyeH = this.mode === 'van' ? 2.15 : 1.72;
      this.camera.position.set(this.px + nFwdX * hoodOffset, this.py + eyeH + bob, this.pz + nFwdZ * hoodOffset);
      this.camera.lookAt(this.px + nFwdX * 30, this.py + eyeH - 0.35 + bob, this.pz + nFwdZ * 30);
    }

    this.composer.render();

    // Update current street name
    this.streetCheckTimer += realDtSec;
    if (this.streetCheckTimer > 0.35) {
      this.streetCheckTimer = 0;
      let bestD = 32;
      let bestName = 'Joplin, MO';
      for (const r of this.layout.roads) {
        const vx = r.endX - r.startX;
        const vz = r.endZ - r.startZ;
        const lsq = vx * vx + vz * vz;
        const t = Math.max(0, Math.min(1, ((this.px - r.startX) * vx + (this.pz - r.startZ) * vz) / lsq));
        const d = Math.hypot(this.px - (r.startX + t * vx), this.pz - (r.startZ + t * vz));
        if (d < bestD) { bestD = d; bestName = r.name; }
      }
      this.streetName = bestName;
    }

    const ll = worldToLatLng(this.px, this.pz);
    return {
      movedMeters: Math.hypot(this.px - prevX, this.pz - prevZ),
      hud: {
        lat: ll.lat,
        lng: ll.lng,
        headingDeg: normalizeHeading((this.headingRad * 180) / Math.PI),
        speedMph: Math.abs(forwardSpeed) * 2.23694,
        isMoving: Math.abs(forwardSpeed) > 0.6,
        isBoosting: isVanBoost,
        isDrifting,
        isAirborne: this.py > 0.12,
        isSlowMo: this.slowMoTimer > 0,
        nitro: this.nitro,
        streetName: this.streetName,
        osmLoaded: false,
      },
    };
  }

  public getSpawn(): { lat: number; lng: number } {
    return { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng };
  }
}
