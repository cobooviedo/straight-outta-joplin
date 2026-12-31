import * as THREE from 'three';
import { latLngToWorld } from './geo';
import type { BuildingFootprint } from './joplinWorldData';
import { createAiTrafficCar } from './pbrVehicles';

export interface DowntownMaterials {
  facadeMats: THREE.MeshStandardMaterial[];
  corniceMat: THREE.MeshStandardMaterial;
  stoneTrimMat: THREE.MeshStandardMaterial;
  hvacMat: THREE.MeshStandardMaterial;
  metalDarkMat: THREE.MeshStandardMaterial;
  glassBayMat: THREE.MeshPhysicalMaterial;
  doorMat: THREE.MeshStandardMaterial;
  awningMats: THREE.MeshStandardMaterial[];
  lampGlobeMat: THREE.MeshBasicMaterial;
  trashCanMat: THREE.MeshStandardMaterial;
  dumpsterMat: THREE.MeshStandardMaterial;
  dumpLidMat: THREE.MeshStandardMaterial;
  crosswalkMat: THREE.MeshBasicMaterial;
  alleyWallMat: THREE.MeshStandardMaterial;
  getSignMat: (label: string) => THREE.MeshBasicMaterial;
}

export function createDowntownMaterials(
  facadeMats: THREE.MeshStandardMaterial[],
  getSignTex: (label: string) => THREE.CanvasTexture,
): DowntownMaterials {
  const signMatCache = new Map<string, THREE.MeshBasicMaterial>();
  return {
    facadeMats,
    corniceMat: new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.84, metalness: 0.1 }),
    stoneTrimMat: new THREE.MeshStandardMaterial({ color: 0x9e978a, roughness: 0.88, metalness: 0.04 }),
    hvacMat: new THREE.MeshStandardMaterial({ color: 0x767b80, roughness: 0.65, metalness: 0.48 }),
    metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x222529, roughness: 0.56, metalness: 0.72 }),
    glassBayMat: new THREE.MeshPhysicalMaterial({
      color: 0x1a2530,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
    doorMat: new THREE.MeshStandardMaterial({ color: 0x3f2d22, roughness: 0.74, metalness: 0.16 }),
    awningMats: [0x6e3430, 0x344d5e, 0x3e5740, 0x8a6f35, 0x5c463b].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0.06 }),
    ),
    lampGlobeMat: new THREE.MeshBasicMaterial({ color: 0xf7e7c4 }),
    trashCanMat: new THREE.MeshStandardMaterial({ color: 0x6f716d, roughness: 0.92, metalness: 0.04 }),
    dumpsterMat: new THREE.MeshStandardMaterial({ color: 0x36473a, roughness: 0.84, metalness: 0.42 }),
    dumpLidMat: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9, metalness: 0.12 }),
    crosswalkMat: new THREE.MeshBasicMaterial({ color: 0xd6d4cb, transparent: true, opacity: 0.68 }),
    alleyWallMat: new THREE.MeshStandardMaterial({ color: 0x593d35, roughness: 0.92, metalness: 0.02 }),
    getSignMat: (label: string) => {
      const cached = signMatCache.get(label);
      if (cached) return cached;
      const mat = new THREE.MeshBasicMaterial({ map: getSignTex(label) });
      signMatCache.set(label, mat);
      return mat;
    },
  };
}

function facingToRotY(facing: 'n' | 's' | 'e' | 'w'): number {
  switch (facing) {
    case 's': return 0;
    case 'e': return Math.PI / 2;
    case 'n': return Math.PI;
    case 'w': return -Math.PI / 2;
  }
}

/**
 * Hand-crafted Downtown Main St (4th–7th St) storefront architecture with
 * true 3D relief: recessed glass bays, framed mullions, protruding brick pilasters,
 * stone window sills/lintels, stepped parapets, awnings, fire escapes, rooftop props,
 * and weathered transom signs!
 */
export function buildStorefrontBuilding(b: BuildingFootprint, mats: DowntownMaterials): THREE.Group {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  const facing = b.facing ?? (b.x < 0 ? 'e' : 'w');
  g.rotation.y = facingToRotY(facing);

  const isRot = facing === 'e' || facing === 'w';
  const fw = isRot ? b.depth : b.width;
  const fd = isRot ? b.width : b.depth;
  const h = b.height;
  const hz = fd * 0.5;
  const facadeMat = mats.facadeMats[b.facadeIdx % mats.facadeMats.length];

  // Primary masonry block
  const body = new THREE.Mesh(new THREE.BoxGeometry(fw, h, fd), facadeMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Stone water-table base trim + ground-floor/upper belt course
  const wt = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.45, 0.85, fd + 0.45), mats.stoneTrimMat);
  wt.position.y = 0.42;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.65, 0.42, fd + 0.65), mats.stoneTrimMat);
  belt.position.y = 4.45;
  g.add(wt, belt);

  // Protruding 3D brick pilasters framing every storefront bay
  const pilCount = Math.max(3, Math.round(fw / 7.5));
  for (let i = 0; i < pilCount; i++) {
    const px = -fw * 0.5 + 0.45 + (i / (pilCount - 1)) * (fw - 0.9);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.92, h, 0.68), facadeMat);
    pil.position.set(px, h * 0.5, hz + 0.24);
    pil.castShadow = true;
    g.add(pil);
  }

  // Upper-story protruding stone window sills & lintels on hero downtown blocks
  if (b.kind === 'downtown' && h >= 8.2) {
    const floors = Math.floor((h - 4.4) / 4.2);
    const cols = Math.max(2, pilCount - 1);
    const span = (fw - 2.0) / cols;
    for (let fl = 0; fl < floors; fl++) {
      const wy = 6.2 + fl * 4.2;
      for (let ci = 0; ci < cols; ci++) {
        const wx = -fw * 0.5 + 1.0 + (ci + 0.5) * span;
        const sill = new THREE.Mesh(new THREE.BoxGeometry(span * 0.56, 0.24, 0.38), mats.stoneTrimMat);
        sill.position.set(wx, wy - 0.95, hz + 0.16);
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(span * 0.58, 0.28, 0.38), mats.stoneTrimMat);
        lintel.position.set(wx, wy + 1.0, hz + 0.16);
        g.add(sill, lintel);
      }
    }
  }

  // Ground-floor recessed glass storefront bays + framed mullions + recessed entry door
  const bayW = Math.min(fw - 2.4, Math.max(7.5, fw * 0.84));
  const recess = new THREE.Mesh(new THREE.BoxGeometry(bayW, 3.25, 0.52), mats.glassBayMat);
  recess.position.set(0, 2.02, hz - 0.06);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 2.75, 0.58), mats.metalDarkMat);
  doorFrame.position.set(0, 1.5, hz - 0.02);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.55, 0.62), mats.doorMat);
  door.position.set(0, 1.44, hz + 0.0);
  g.add(recess, doorFrame, door);

  for (const mx of [-bayW * 0.36, -bayW * 0.18, bayW * 0.18, bayW * 0.36]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.35, 0.64), mats.metalDarkMat);
    mullion.position.set(mx, 2.02, hz + 0.05);
    g.add(mullion);
  }
  const transomBar = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.18, 0.64), mats.metalDarkMat);
  transomBar.position.set(0, 3.05, hz + 0.05);
  g.add(transomBar);

  // Weathered painted wood/metal sign mounted cleanly IN FRONT of pilasters above the transom!
  if (b.neonLabel) {
    const signW = Math.min(bayW - 0.6, 9.6);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(signW, 1.48, 0.34), mats.getSignMat(b.neonLabel));
    sign.position.set(0, 3.68, hz + 0.78);
    g.add(sign);
  }

  // Angled fabric/metal awning projecting over the sidewalk
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(bayW + 0.7, 0.28, 2.25),
    mats.awningMats[b.id % mats.awningMats.length],
  );
  awning.position.set(0, 4.5, hz + 1.08);
  awning.rotation.x = 0.24;
  awning.castShadow = true;
  g.add(awning);

  // Rooftop parapet cornice + optional stepped decorative brick parapet
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.95, 0.85, fd + 0.95), mats.corniceMat);
  cornice.position.y = h + 0.4;
  g.add(cornice);

  if (b.steppedParapet) {
    const stepPar = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.56, 2.2, 1.05), facadeMat);
    stepPar.position.set(0, h + 1.6, hz - 0.2);
    const stepCap = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.62, 0.42, 1.38), mats.stoneTrimMat);
    stepCap.position.set(0, h + 2.75, hz - 0.2);
    const peak = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.28, 1.1, 1.05), facadeMat);
    peak.position.set(0, h + 3.25, hz - 0.2);
    g.add(stepPar, stepCap, peak);
  }

  // Detailed rooftop HVAC units, vents, access hatch & parapet rail
  const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.4, 2.4), mats.hvacMat);
  hvac.position.set(b.id % 2 === 0 ? -fw * 0.18 : fw * 0.18, h + 1.45, -fd * 0.1);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.75, 8), mats.hvacMat);
  vent.position.set(b.id % 2 === 0 ? fw * 0.22 : -fw * 0.22, h + 1.6, -fd * 0.16);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.78, 1.85), mats.corniceMat);
  hatch.position.set(0, h + 1.15, -fd * 0.24);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(fw - 1.2, 0.12, 0.12), mats.metalDarkMat);
  rail.position.set(0, h + 1.5, -hz + 0.45);
  g.add(hvac, vent, hatch, rail);

  // Metal fire escape balconies + diagonal ladders on taller 3–4 story buildings
  if (h >= 12.5) {
    const levels = Math.min(3, Math.floor((h - 4) / 4.2));
    const ex = b.id % 2 === 0 ? fw * 0.24 : -fw * 0.24;
    for (let lv = 1; lv <= levels; lv++) {
      const ly = lv * 4.2 + 0.65;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.35), mats.metalDarkMat);
      plat.position.set(ex, ly, hz + 0.74);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.92, 0.12), mats.metalDarkMat);
      bar.position.set(ex, ly + 0.52, hz + 1.36);
      g.add(plat, bar);
      if (lv > 1) {
        const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.52, 4.9, 0.14), mats.metalDarkMat);
        ladder.position.set(ex + (lv % 2 === 0 ? -0.9 : 0.9), ly - 2.0, hz + 1.2);
        ladder.rotation.z = lv % 2 === 0 ? 0.42 : -0.42;
        g.add(ladder);
      }
    }
  }

  return g;
}

/**
 * Street-level Downtown Joplin clutter along Main St between 4th St and 7th St:
 * - Parallel-parked cars tucked along both curbs (never blocking spawn/intersections)
 * - Concrete downtown trash cans on sidewalks
 * - Vintage dark cast-iron lamp posts with warm globes
 * - Alleyway gaps with rear brick walls and dumpsters
 * - Faded white crosswalk stripes across Main St at 4th, 6th, and 7th St
 */
export function buildDowntownStreetClutter(mats: DowntownMaterials): THREE.Group {
  const g = new THREE.Group();
  const z4 = latLngToWorld(37.0842, -94.5133).z;
  const z6 = latLngToWorld(37.0834, -94.5133).z;
  const z7 = latLngToWorld(37.0826, -94.5133).z;

  // 1. Faded white crosswalk stripes at 4th St, 6th St, and 7th St intersections on Main St
  for (const iz of [z4, z6, z7]) {
    for (const sideZ of [-10.5, 10.5]) {
      for (let x = -7.2; x <= 7.2; x += 2.0) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 3.2), mats.crosswalkMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(x, 0.12, iz + sideZ);
        g.add(stripe);
      }
    }
  }

  // 2. Parallel-parked cars along Main St east/west curbs (4th to 7th St)
  const parkedColors = [0x6e7378, 0x3c4a5c, 0x73322e, 0xc7c3b8, 0x3f5243, 0x877b62, 0x2d3035];
  const parkZSpots = [26, 48, 66, 118, 138, 156];
  parkZSpots.forEach((pz, idx) => {
    for (const side of [-1, 1]) {
      if ((idx + (side > 0 ? 1 : 0)) % 3 === 0) continue; // natural open parking spaces
      const car = createAiTrafficCar(parkedColors[(idx * 2 + (side > 0 ? 1 : 0)) % parkedColors.length]);
      car.position.set(side * 6.85, 0.08, pz);
      car.rotation.y = side > 0 ? 0 : Math.PI;
      g.add(car);
    }
  });

  // 3. Vintage downtown cast-iron lamp posts & concrete sidewalk trash cans (4th to 7th St)
  const propZSpots = [18, 52, 76, 108, 144, 166];
  propZSpots.forEach((pz, idx) => {
    for (const side of [-1, 1]) {
      const px = side * 11.2;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.9, 8), mats.metalDarkMat);
      base.position.set(px, 0.5, pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 4.2, 7), mats.metalDarkMat);
      pole.position.set(px, 3.0, pz);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mats.lampGlobeMat);
      globe.position.set(px, 5.25, pz);
      g.add(base, pole, globe);

      if (idx % 2 === 0) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 1.05, 8), mats.trashCanMat);
        can.position.set(side * 12.6, 0.58, pz + 3.2);
        can.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 8), mats.metalDarkMat);
        rim.position.set(side * 12.6, 1.12, pz + 3.2);
        g.add(can, rim);
      }
    }
  });

  // 4. Alley gaps with dumpsters & rear brick walls between Main St blocks
  const alleyZSpots = [34, 128];
  for (const az of alleyZSpots) {
    for (const side of [-1, 1]) {
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 8.5), mats.alleyWallMat);
      backWall.position.set(side * 44, 4.1, az);
      backWall.castShadow = true;
      const dump = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.45, 1.5), mats.dumpsterMat);
      dump.position.set(side * 30, 0.78, az - 1.2);
      dump.castShadow = true;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 1.6), mats.dumpLidMat);
      lid.position.set(side * 30, 1.55, az - 1.2);
      g.add(backWall, dump, lid);
    }
  }

  return g;
}
