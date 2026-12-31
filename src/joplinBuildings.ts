import * as THREE from 'three';
import type { BuildingFootprint } from './joplinWorldData';

export interface BuildingMaterialBank {
  facadeMats: THREE.MeshStandardMaterial[];
  corniceMat: THREE.MeshStandardMaterial;
  stoneTrimMat: THREE.MeshStandardMaterial;
  hvacMat: THREE.MeshStandardMaterial;
  metalDarkMat: THREE.MeshStandardMaterial;
  awningMats: THREE.MeshStandardMaterial[];
  glassBayMat: THREE.MeshPhysicalMaterial;
  doorMat: THREE.MeshStandardMaterial;
  porchWoodMat: THREE.MeshStandardMaterial;
  roofShingleMats: THREE.MeshStandardMaterial[];
  sidingMats: THREE.MeshStandardMaterial[];
  drivewayMat: THREE.MeshStandardMaterial;
  chimneyMat: THREE.MeshStandardMaterial;
  loadingDoorMat: THREE.MeshStandardMaterial;
  getSignMat: (label: string) => THREE.MeshBasicMaterial;
}

export function createBuildingMaterialBank(
  facadeMats: THREE.MeshStandardMaterial[],
  getSignTex: (label: string) => THREE.CanvasTexture,
): BuildingMaterialBank {
  const signMatCache = new Map<string, THREE.MeshBasicMaterial>();
  return {
    facadeMats,
    corniceMat: new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.84, metalness: 0.1 }),
    stoneTrimMat: new THREE.MeshStandardMaterial({ color: 0x9e978a, roughness: 0.88, metalness: 0.04 }),
    hvacMat: new THREE.MeshStandardMaterial({ color: 0x767b80, roughness: 0.65, metalness: 0.48 }),
    metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.58, metalness: 0.72 }),
    awningMats: [0x6e3430, 0x344d5e, 0x3e5740, 0x8a6f35, 0x5c463b].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.08 }),
    ),
    glassBayMat: new THREE.MeshPhysicalMaterial({
      color: 0x1e2a36,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
    doorMat: new THREE.MeshStandardMaterial({ color: 0x3f2e24, roughness: 0.72, metalness: 0.18 }),
    porchWoodMat: new THREE.MeshStandardMaterial({ color: 0x7c7264, roughness: 0.9, metalness: 0.02 }),
    roofShingleMats: [0x3d3a37, 0x4b423a, 0x363b40, 0x563f38].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, metalness: 0.02 }),
    ),
    sidingMats: [0xb4aea2, 0x9aa39e, 0x8c877c, 0xa89480, 0x7f8a92, 0x9c7b6c].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0.02 }),
    ),
    drivewayMat: new THREE.MeshStandardMaterial({ color: 0x737470, roughness: 0.94, metalness: 0.02 }),
    chimneyMat: new THREE.MeshStandardMaterial({ color: 0x6e3d33, roughness: 0.9, metalness: 0.02 }),
    loadingDoorMat: new THREE.MeshStandardMaterial({ color: 0x62666b, roughness: 0.62, metalness: 0.45 }),
    getSignMat: (label: string) => {
      const existing = signMatCache.get(label);
      if (existing) return existing;
      const mat = new THREE.MeshBasicMaterial({ map: getSignTex(label) });
      signMatCache.set(label, mat);
      return mat;
    },
  };
}

/**
 * Compute local group Y rotation so local +Z always faces the building's street!
 */
function facingToRotY(facing: BuildingFootprint['facing']): number {
  switch (facing) {
    case 's': return 0;            // +Z faces south
    case 'e': return Math.PI / 2;  // +Z faces east (+X)
    case 'n': return Math.PI;      // +Z faces north (-Z)
    case 'w': return -Math.PI / 2; // +Z faces west (-X)
  }
}

/**
 * Build a true multi-part 3D architectural building group oriented so local +Z faces its street.
 * Local dimensions: `fw` = street frontage width (along X), `fd` = lot depth (along Z).
 */
export function buildDetailedBuilding(b: BuildingFootprint, bank: BuildingMaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  g.rotation.y = facingToRotY(b.facing);

  const isRotated = b.facing === 'e' || b.facing === 'w';
  const fw = isRotated ? b.depth : b.width;
  const fd = isRotated ? b.width : b.depth;
  const h = b.height;
  const hz = fd * 0.5;

  if (b.kind === 'house') {
    buildHouse(g, b, fw, fd, h, hz, bank);
  } else if (b.kind === 'commercial') {
    buildCommercialPlaza(g, b, fw, fd, h, hz, bank);
  } else {
    buildDowntownStorefront(g, b, fw, fd, h, hz, bank);
  }
  return g;
}

function buildDowntownStorefront(
  g: THREE.Group,
  b: BuildingFootprint,
  fw: number,
  fd: number,
  h: number,
  hz: number,
  bank: BuildingMaterialBank,
): void {
  const mat = bank.facadeMats[b.facadeIdx % bank.facadeMats.length];
  const body = new THREE.Mesh(new THREE.BoxGeometry(fw, h, fd), mat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Stone water-table base trim + protruding upper stone belt-course
  const waterTable = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.5, 0.9, fd + 0.5), bank.stoneTrimMat);
  waterTable.position.y = 0.45;
  g.add(waterTable);

  const beltCourse = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.65, 0.45, fd + 0.65), bank.stoneTrimMat);
  beltCourse.position.y = 4.3;
  g.add(beltCourse);

  // Protruding 3D brick pilasters framing the storefront bays
  const pilCount = Math.max(3, Math.round(fw / 8));
  for (let i = 0; i < pilCount; i++) {
    const px = -fw * 0.5 + 0.5 + (i / (pilCount - 1)) * (fw - 1.0);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.95, h, 0.7), mat);
    pil.position.set(px, h * 0.5, hz + 0.25);
    pil.castShadow = true;
    g.add(pil);
  }

  // Ground-floor recessed glass storefront bays + entry door frame
  const bayW = Math.min(fw - 2.6, Math.max(8, fw * 0.82));
  const recess = new THREE.Mesh(new THREE.BoxGeometry(bayW, 3.2, 0.5), bank.glassBayMat);
  recess.position.set(0, 2.05, hz - 0.04);
  g.add(recess);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.58), bank.doorMat);
  door.position.set(0, 1.5, hz + 0.06);
  g.add(door);
  // Vertical window mullions
  for (const mx of [-bayW * 0.34, -bayW * 0.14, bayW * 0.14, bayW * 0.34]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.3, 0.62), bank.metalDarkMat);
    m.position.set(mx, 2.05, hz + 0.06);
    g.add(m);
  }

  // Angled metal/fabric awning projecting over the sidewalk!
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(bayW + 0.8, 0.32, 2.35),
    bank.awningMats[b.id % bank.awningMats.length],
  );
  awning.position.set(0, 3.95, hz + 1.15);
  awning.rotation.x = 0.24;
  awning.castShadow = true;
  g.add(awning);

  // Rooftop parapet cornice + optional stepped Midwest brick parapet
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(fw + 1.0, 0.9, fd + 1.0), bank.corniceMat);
  cornice.position.y = h + 0.4;
  g.add(cornice);

  if (b.steppedParapet) {
    const stepPar = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.58, 2.1, 1.1), mat);
    stepPar.position.set(0, h + 1.55, hz - 0.25);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.64, 0.42, 1.45), bank.stoneTrimMat);
    cap.position.set(0, h + 2.7, hz - 0.25);
    g.add(stepPar, cap);
  }

  // Detailed rooftop props (HVAC, vent pipe, access hatch, safety rail)
  const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.45, 2.5), bank.hvacMat);
  hvac.position.set(b.id % 2 === 0 ? -fw * 0.18 : fw * 0.18, h + 1.45, -fd * 0.1);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.8, 8), bank.hvacMat);
  vent.position.set(b.id % 2 === 0 ? fw * 0.24 : -fw * 0.24, h + 1.65, -fd * 0.18);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 1.9), bank.corniceMat);
  hatch.position.set(0, h + 1.15, -fd * 0.26);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(fw - 1.2, 0.12, 0.12), bank.metalDarkMat);
  rail.position.set(0, h + 1.5, -hz + 0.45);
  g.add(hvac, vent, hatch, rail);

  // Metal fire escape balconies + diagonal ladder on taller 3-4 story buildings!
  if (h >= 13.0) {
    const levels = Math.min(3, Math.floor((h - 4) / 4.2));
    const ex = b.id % 2 === 0 ? fw * 0.26 : -fw * 0.26;
    for (let lv = 1; lv <= levels; lv++) {
      const ly = lv * 4.2 + 0.6;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.35), bank.metalDarkMat);
      plat.position.set(ex, ly, hz + 0.72);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 0.12), bank.metalDarkMat);
      bar.position.set(ex, ly + 0.55, hz + 1.34);
      g.add(plat, bar);
      if (lv > 1) {
        const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.9, 0.14), bank.metalDarkMat);
        ladder.position.set(ex + (lv % 2 === 0 ? -0.9 : 0.9), ly - 2.0, hz + 1.18);
        ladder.rotation.z = lv % 2 === 0 ? 0.42 : -0.42;
        g.add(ladder);
      }
    }
  }

  // Painted metal storefront sign mounted squarely above awning facing the street
  if (b.neonLabel) {
    const signW = Math.min(fw - 2.4, 10.5);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(signW, 2.35, 0.42), bank.getSignMat(b.neonLabel));
    sign.position.set(0, Math.min(h - 1.2, 6.2), hz + 0.65);
    g.add(sign);
  }
}

function buildHouse(
  g: THREE.Group,
  b: BuildingFootprint,
  fw: number,
  fd: number,
  h: number,
  hz: number,
  bank: BuildingMaterialBank,
): void {
  const siding = bank.sidingMats[b.id % bank.sidingMats.length];
  const roofMat = bank.roofShingleMats[b.id % bank.roofShingleMats.length];
  const wallH = Math.min(h, 5.2);

  // Foundation curb
  const base = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.3, 0.6, fd + 0.3), bank.stoneTrimMat);
  base.position.y = 0.3;
  g.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(fw, wallH, fd), siding);
  body.position.y = wallH * 0.5 + 0.3;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // True 3D pitched/gabled roof with overhanging eaves!
  const roofH = 3.2 + (b.id % 3) * 0.45;
  const shape = new THREE.Shape();
  shape.moveTo(-fw * 0.5 - 0.85, 0);
  shape.lineTo(0, roofH);
  shape.lineTo(fw * 0.5 + 0.85, 0);
  shape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: fd + 1.5, bevelEnabled: false });
  roofGeo.translate(0, wallH + 0.2, -(fd + 1.5) * 0.5);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Brick chimney poking through the roofline
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 1.15), bank.chimneyMat);
  chimney.position.set(b.id % 2 === 0 ? fw * 0.24 : -fw * 0.24, wallH + roofH * 0.72, -fd * 0.12);
  chimney.castShadow = true;
  g.add(chimney);

  // Covered front porch deck + pitched overhang + 4 wooden support posts!
  const porchW = fw * 0.62;
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.42, 2.8), bank.porchWoodMat);
  porchDeck.position.set(0, 0.25, hz + 1.35);
  porchDeck.receiveShadow = true;
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.5, 0.28, 3.1), roofMat);
  porchRoof.position.set(0, 3.25, hz + 1.45);
  porchRoof.rotation.x = 0.22;
  porchRoof.castShadow = true;
  g.add(porchDeck, porchRoof);
  for (let i = 0; i < 4; i++) {
    const px = -porchW * 0.46 + (i / 3) * (porchW * 0.92);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.9, 0.2), bank.stoneTrimMat);
    post.position.set(px, 1.75, hz + 2.55);
    g.add(post);
  }

  // Front entry door + framed front windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.35, 0.18), bank.doorMat);
  door.position.set(0, 1.5, hz + 0.08);
  g.add(door);
  for (const wx of [-fw * 0.28, fw * 0.28]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.55, 0.18), bank.glassBayMat);
    win.position.set(wx, 2.2, hz + 0.08);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.2, 0.28), bank.stoneTrimMat);
    sill.position.set(wx, 1.38, hz + 0.12);
    g.add(win, sill);
  }

  // Concrete driveway connecting the lot straight out toward the road!
  const drvSide = b.id % 2 === 0 ? 1 : -1;
  const drv = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 12.5), bank.drivewayMat);
  drv.position.set(drvSide * (fw * 0.26), 0.05, hz + 6.2);
  drv.receiveShadow = true;
  g.add(drv);
}

function buildCommercialPlaza(
  g: THREE.Group,
  b: BuildingFootprint,
  fw: number,
  fd: number,
  h: number,
  hz: number,
  bank: BuildingMaterialBank,
): void {
  const mat = bank.facadeMats[(b.facadeIdx + 1) % bank.facadeMats.length];
  const body = new THREE.Mesh(new THREE.BoxGeometry(fw, h, fd), mat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Flat-roof cornice + raised fascia sign-band parapet facing the street
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.8, 0.8, fd + 0.8), bank.corniceMat);
  cornice.position.y = h + 0.35;
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.4, 2.1, 0.8), bank.stoneTrimMat);
  fascia.position.set(0, h + 1.0, hz + 0.15);
  g.add(cornice, fascia);

  // Cantilevered retail walkway canopy + steel support posts!
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.6, 0.38, 3.6), bank.corniceMat);
  canopy.position.set(0, 3.9, hz + 1.8);
  canopy.castShadow = true;
  g.add(canopy);
  const postCount = Math.max(3, Math.round(fw / 10));
  for (let i = 0; i < postCount; i++) {
    const px = -fw * 0.44 + (i / (postCount - 1)) * (fw * 0.88);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.9, 0.26), bank.metalDarkMat);
    post.position.set(px, 1.95, hz + 3.25);
    g.add(post);
  }

  // Strip-mall glass storefront bays across the frontage
  const bayCount = Math.max(2, Math.round(fw / 9));
  const baySpan = fw / bayCount;
  for (let i = 0; i < bayCount; i++) {
    const bx = -fw * 0.5 + (i + 0.5) * baySpan;
    const win = new THREE.Mesh(new THREE.BoxGeometry(baySpan * 0.68, 2.8, 0.32), bank.glassBayMat);
    win.position.set(bx, 1.85, hz + 0.04);
    g.add(win);
  }

  // Rear loading dock roll-up bay door + bumper ledge
  const dockDoor = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 0.25), bank.loadingDoorMat);
  dockDoor.position.set(0, 2.0, -hz - 0.06);
  const dockPad = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.75, 2.2), bank.stoneTrimMat);
  dockPad.position.set(0, 0.38, -hz - 1.1);
  g.add(dockDoor, dockPad);

  // Rooftop HVAC banks
  for (let i = -1; i <= 1; i++) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.3, 2.2), bank.hvacMat);
    hvac.position.set(i * Math.min(8, fw * 0.24), h + 1.35, -fd * 0.08);
    g.add(hvac);
  }

  // Painted fascia sign mounted facing the street/parking lot
  if (b.neonLabel) {
    const signW = Math.min(fw - 2.0, 12.5);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(signW, 2.2, 0.45), bank.getSignMat(b.neonLabel));
    sign.position.set(0, h + 1.0, hz + 0.7);
    g.add(sign);
  }
}
