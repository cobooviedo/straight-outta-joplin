import * as THREE from 'three';
import { PbrParticleSystem } from './pbrParticles';
import { createPlayerRig, type PlayerRig } from './pbrVehicles';
import type { VehicleVisualFrame } from './streetViewEngine';
import type { CameraMode, EraMode, TraversalModeId } from './types';

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2 - 4);
  grad.addColorStop(0, 'rgba(6, 8, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 8, 12, 0.36)');
  grad.addColorStop(1, 'rgba(6, 8, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Transparent 60 FPS Three.js WebGL overlay floating directly over Google Street View.
 * Renders all 4 weathered 3D vehicles (`pbrVehicles.ts`) with live suspension lean,
 * spinning wheels, grounded contact shadow, and billowing volumetric smoke/fire FX!
 */
export class VehicleOverlay3D {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly player: PlayerRig;
  private readonly particles = new PbrParticleSystem();
  private readonly shadowMesh: THREE.Mesh;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;

  private mode: TraversalModeId;
  private cameraMode: CameraMode;
  private smokeTimer = 0;

  constructor(
    container: HTMLElement,
    initialEra: EraMode,
    initialCamera: CameraMode,
    initialMode: TraversalModeId,
  ) {
    this.mode = initialMode;
    this.cameraMode = initialCamera;

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.domElement.className = 'vehicle-3d-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      120,
    );

    // Balanced daylight illumination matching crisp real Joplin Street View
    this.hemiLight = new THREE.HemisphereLight(0xdceaff, 0x6c6356, 1.55);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfff3dc, 2.35);
    this.sunLight.position.set(4, 10, 12);
    this.scene.add(this.sunLight);

    // Soft grounded radial shadow directly beneath the vehicle so it sits on Street View asphalt
    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 6.8),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.set(0, 0.02, 0.1);
    this.scene.add(this.shadowMesh);

    this.player = createPlayerRig();
    this.player.setMode(this.mode);
    this.scene.add(this.player.root, this.particles.group);

    this.setEra(initialEra);
    this.applyShadowScale();
    this.positionCamera(0, 0, false);

    window.addEventListener('resize', () => this.onResize());
  }

  private onResize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private applyShadowScale(): void {
    if (this.mode === 'van') this.shadowMesh.scale.set(1.0, 1.0, 1);
    else if (this.mode === 'bike') this.shadowMesh.scale.set(0.45, 0.55, 1);
    else if (this.mode === 'scooter') this.shadowMesh.scale.set(0.36, 0.42, 1);
    else this.shadowMesh.scale.set(0.34, 0.28, 1);
  }

  private positionCamera(shakeX: number, shakeY: number, isBoosting: boolean): void {
    if (this.cameraMode === 'hood') {
      // Unobstructed Street View street frame with a tiny hint of the hood/rocket nose if on Van
      this.player.root.visible = this.mode === 'van';
      this.shadowMesh.visible = false;
      this.camera.position.set(shakeX, this.mode === 'van' ? 2.45 + shakeY : 1.75, this.mode === 'van' ? 0.55 : 0);
      this.camera.lookAt(0, 2.25, -14);
      return;
    }

    this.player.root.visible = true;
    this.shadowMesh.visible = true;
    // Frame the weathered 3D vehicle compactly in the lower-center lane between the MPH bar
    // and the 1-4 dock, keeping the upper ~68% completely open for real Joplin Street View!
    const dist = this.mode === 'van' ? (isBoosting ? 16.8 : 15.6) : this.mode === 'bike' ? 11.4 : this.mode === 'scooter' ? 10.6 : 9.4;
    const height = this.mode === 'van' ? 4.3 : this.mode === 'walk' ? 2.8 : 3.2;
    const lookY = this.mode === 'van' ? 5.1 : this.mode === 'walk' ? 3.2 : 3.6;
    this.camera.position.set(shakeX, height + shakeY, dist);
    this.camera.lookAt(0, lookY, -10);
  }

  public setEra(era: EraMode): void {
    if (era === '2026') {
      this.hemiLight.color.setHex(0xdceaff);
      this.hemiLight.intensity = 1.55;
      this.sunLight.color.setHex(0xfff3dc);
      this.sunLight.intensity = 2.35;
    } else {
      this.hemiLight.color.setHex(0xe8dec8);
      this.hemiLight.intensity = 1.15;
      this.sunLight.color.setHex(0xffd9a0);
      this.sunLight.intensity = 1.75;
    }
  }

  public setMode(mode: TraversalModeId): void {
    this.mode = mode;
    this.player.setMode(mode);
    this.applyShadowScale();
  }

  public setCameraMode(cam: CameraMode): void {
    this.cameraMode = cam;
  }

  public render(dtSec: number, frame: VehicleVisualFrame): void {
    // Grounded contact shadow fades slightly during jumps
    const shadowMat = this.shadowMesh.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = Math.max(0.25, 1.0 - frame.jumpOffsetY * 0.45);

    // Slight yaw turn lean when steering left/right
    this.player.root.position.set(0, frame.jumpOffsetY, 0);
    this.player.root.rotation.y = -frame.steerInput * (this.mode === 'van' ? 0.14 : 0.22);
    this.player.update(
      dtSec,
      frame.forwardSpeed,
      frame.steerInput,
      frame.accelInput,
      frame.isBoosting,
      frame.isDrifting,
      frame.isAirborne,
    );

    // Emit billowing smoke puffs, hot amber/white combustion fire & metallic sparks on boost/drift
    this.smokeTimer += dtSec;
    if (this.mode === 'van' && this.cameraMode === 'chase' && this.smokeTimer > 0.04) {
      this.smokeTimer = 0;
      if (frame.isDrifting) {
        this.particles.spawnSmoke(-0.95, 0.25, 2.3, 0xd4d2cc, 0.9, 0.36, 1.5, 0.55);
        this.particles.spawnSmoke(0.95, 0.25, 2.3, 0xcac8c2, 0.9, 0.36, 1.5, 0.55);
      }
      if (frame.isBoosting) {
        this.particles.spawnFirePuff(0, 2.88, 2.55, 0.72);
        this.particles.spawnSmoke(-0.45, 2.7, 3.05, 0xd8d6d0, 0.95, 0.32, 1.55, 0.52);
        this.particles.spawnSmoke(0.45, 2.7, 3.05, 0xceccc6, 0.95, 0.32, 1.55, 0.52);
        if (Math.random() > 0.45) {
          this.particles.spawnSparks(0, 2.85, 2.65, 3, 0xffd088);
        }
      }
    }

    // Drift smoke backward relative to van so puffs stream past the camera!
    this.particles.update(dtSec);
    if (Math.abs(frame.forwardSpeed) > 1) {
      this.particles.group.position.z = 0;
    }

    this.positionCamera(frame.shakeX, frame.shakeY, frame.isBoosting);
    this.renderer.render(this.scene, this.camera);
  }
}
