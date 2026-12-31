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
}

interface SkidItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

/**
 * Pooled Three.js particle system rendering:
 * - Bloom-lit orange metallic collision & landing sparks (with gravity + ground bounce!)
 * - Soft tire drift smoke & rocket exhaust billows
 * - Persistent fading asphalt drift skidmarks
 */
export class PbrParticleSystem {
  public readonly group = new THREE.Group();
  private readonly sparks: SparkItem[] = [];
  private readonly smokes: SmokeItem[] = [];
  private readonly skids: SkidItem[] = [];
  private readonly sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.42);
  private readonly skidGeo = new THREE.PlaneGeometry(0.36, 1.35);
  private readonly smokeTex = createSmokeSpriteTexture();

  public spawnSparks(x: number, y: number, z: number, count = 18, colorHex = 0xff8c1a): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      if (this.sparks.length > 90) {
        const old = this.sparks.shift()!;
        this.group.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      this.group.add(mesh);
      this.sparks.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 8.5,
        vz: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.35,
      });
    }
  }

  public spawnSmoke(x: number, y: number, z: number, colorHex = 0xe2e8f0, scale = 1.6): void {
    if (this.smokes.length > 70) {
      const old = this.smokes.shift()!;
      this.group.remove(old.sprite);
    }
    const mat = new THREE.SpriteMaterial({
      map: this.smokeTex,
      color: colorHex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(scale, scale, scale);
    this.group.add(sprite);
    this.smokes.push({
      sprite,
      vx: (Math.random() - 0.5) * 1.8,
      vy: 1.4 + Math.random() * 1.6,
      vz: (Math.random() - 0.5) * 1.8,
      life: 0,
      maxLife: 0.55 + Math.random() * 0.4,
      baseScale: scale,
    });
  }

  public spawnSkid(x: number, z: number, headingRad: number): void {
    if (this.skids.length > 140) {
      const old = this.skids.shift()!;
      this.group.remove(old.mesh);
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0b0c10,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.skidGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = headingRad;
    mesh.position.set(x, 0.14, z);
    this.group.add(mesh);
    this.skids.push({ mesh, life: 0, maxLife: 6.0 });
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
      const sc = sm.baseScale * (1 + p * 1.9);
      sm.sprite.scale.set(sc, sc, sc);
      sm.sprite.material.opacity = 0.56 * (1 - p);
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
      mat.opacity = 0.48 * (1 - sk.life / sk.maxLife);
    }
  }
}
