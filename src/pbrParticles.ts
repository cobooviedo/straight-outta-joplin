import * as THREE from 'three';
import { createSmokeSpriteTexture } from './pbrTextures';

interface SparkItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface SmokeItem {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  startOpacity: number;
  expand: number;
}

interface SkidItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

/**
 * Pooled Three.js particle system rendering:
 * - Realistic white-amber metallic sparks (gravity + ground bounce)
 * - Volumetric-style billowing grey-white exhaust & drift smoke puffs
 * - Hot realistic combustion fire puffs on Rocket Boost
 * - Fading rubber tire skidmarks on weathered asphalt
 */
export class PbrParticleSystem {
  public readonly group = new THREE.Group();
  private readonly sparks: SparkItem[] = [];
  private readonly smokes: SmokeItem[] = [];
  private readonly skids: SkidItem[] = [];
  private readonly sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.44);
  private readonly skidGeo = new THREE.PlaneGeometry(0.36, 1.4);
  private readonly smokeTex = createSmokeSpriteTexture();

  public spawnSparks(x: number, y: number, z: number, count = 18, colorHex = 0xffb866): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      if (this.sparks.length > 96) {
        const old = this.sparks.shift()!;
        this.group.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 14;
      this.group.add(mesh);
      this.sparks.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.2 + Math.random() * 8.2,
        vz: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.3,
      });
    }
  }

  public spawnSmoke(
    x: number,
    y: number,
    z: number,
    colorHex = 0xc8c7c2,
    scale = 1.9,
    opacity = 0.56,
    expand = 2.4,
    maxLife = 0.85,
  ): void {
    if (this.smokes.length > 96) {
      const old = this.smokes.shift()!;
      this.group.remove(old.sprite);
      old.sprite.material.dispose();
    }
    const mat = new THREE.SpriteMaterial({
      map: this.smokeTex,
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      x + (Math.random() - 0.5) * 0.35,
      y + (Math.random() - 0.5) * 0.25,
      z + (Math.random() - 0.5) * 0.35,
    );
    sprite.scale.set(scale, scale, scale);
    sprite.material.rotation = Math.random() * Math.PI * 2;
    this.group.add(sprite);
    this.smokes.push({
      sprite,
      vx: (Math.random() - 0.5) * 2.1,
      vy: 1.1 + Math.random() * 1.9,
      vz: (Math.random() - 0.5) * 2.1,
      life: 0,
      maxLife: maxLife + Math.random() * 0.35,
      baseScale: scale,
      startOpacity: opacity,
      expand,
    });
  }

  public spawnFirePuff(x: number, y: number, z: number, scale = 1.35): void {
    const color = Math.random() > 0.35 ? 0xf59e42 : 0xfff0c2;
    this.spawnSmoke(x, y, z, color, scale, 0.72, 1.35, 0.18);
  }

  public spawnSkid(x: number, z: number, headingRad: number): void {
    if (this.skids.length > 150) {
      const old = this.skids.shift()!;
      this.group.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0x161719,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.skidGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = headingRad;
    mesh.position.set(x, 0.14, z);
    this.group.add(mesh);
    this.skids.push({ mesh, life: 0, maxLife: 7.5 });
  }

  public update(dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dtSec;
      if (s.life >= s.maxLife) {
        this.group.remove(s.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 24 * dtSec;
      s.mesh.position.x += s.vx * dtSec;
      s.mesh.position.y += s.vy * dtSec;
      s.mesh.position.z += s.vz * dtSec;
      if (s.mesh.position.y < 0.1) {
        s.mesh.position.y = 0.1;
        s.vy = Math.abs(s.vy) * 0.45;
      }
      s.mesh.lookAt(s.mesh.position.x + s.vx, s.mesh.position.y + s.vy, s.mesh.position.z + s.vz);
      const shrink = 1 - s.life / s.maxLife;
      s.mesh.scale.setScalar(Math.max(0.1, shrink));
    }

    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const sm = this.smokes[i];
      sm.life += dtSec;
      if (sm.life >= sm.maxLife) {
        this.group.remove(sm.sprite);
        sm.sprite.material.dispose();
        this.smokes.splice(i, 1);
        continue;
      }
      const p = sm.life / sm.maxLife;
      sm.sprite.position.x += sm.vx * dtSec;
      sm.sprite.position.y += sm.vy * dtSec;
      sm.sprite.position.z += sm.vz * dtSec;
      sm.sprite.material.rotation += dtSec * 0.35;
      const sc = sm.baseScale * (1 + p * sm.expand);
      sm.sprite.scale.set(sc, sc, sc);
      sm.sprite.material.opacity = sm.startOpacity * (1 - p * p);
    }

    for (let i = this.skids.length - 1; i >= 0; i--) {
      const sk = this.skids[i];
      sk.life += dtSec;
      if (sk.life >= sk.maxLife) {
        this.group.remove(sk.mesh);
        (sk.mesh.material as THREE.Material).dispose();
        this.skids.splice(i, 1);
        continue;
      }
      const mat = sk.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.42 * (1 - sk.life / sk.maxLife);
    }
  }
}
