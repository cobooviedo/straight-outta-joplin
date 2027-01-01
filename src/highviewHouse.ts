import * as THREE from 'three';
import { HIGHVIEW_HOUSE_ANCHOR } from './constants';
import { latLngToWorld } from './geo';

export interface HighviewHouseBuild {
  group: THREE.Group;
  roofGroup: THREE.Group;
  emberLight: THREE.PointLight;
  interiorFillLights: THREE.PointLight[];
  houseCenter: THREE.Vector3;
  collider: { minX: number; maxX: number; minZ: number; maxZ: number };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function createCreamSidingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#ece6d6';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#eae3d2' : '#e5decc';
    ctx.fillRect(0, y, 512, 15);
    ctx.fillStyle = 'rgba(70,64,54,0.28)';
    ctx.fillRect(0, y + 14, 512, 2);
    ctx.fillStyle = 'rgba(255,255,250,0.45)';
    ctx.fillRect(0, y, 512, 1);
  }
  // Subtle Missouri weathering near lower courses
  const grad = ctx.createLinearGradient(0, 180, 0, 256);
  grad.addColorStop(0, 'rgba(92,84,68,0)');
  grad.addColorStop(1, 'rgba(92,84,68,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 180, 512, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createShingleRoofTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2d3035';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#282b30', '#31353b', '#26292e', '#363a40'];
  for (let y = 0; y < 256; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 12;
    for (let x = -12; x < 268; x += 24) {
      ctx.fillStyle = tones[Math.abs((x * 7 + y * 13) >> 3) % tones.length];
      ctx.fillRect(x + off, y, 22, 14);
      ctx.fillStyle = 'rgba(10,12,16,0.45)';
      ctx.fillRect(x + off, y + 14, 24, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  return tex;
}

/** Upper-Left Corner Bedroom: red & blue splattered paint procedural wall texture! */
function createSplatterPaintWallTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#d7d5cf';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle base smudge
  ctx.fillStyle = 'rgba(180,185,195,0.22)';
  ctx.fillRect(0, 0, 512, 256);

  const seedRand = (i: number): number => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  for (let i = 0; i < 165; i++) {
    const isRed = i % 2 === 0;
    ctx.fillStyle = isRed
      ? i % 4 === 0 ? '#dc2626' : '#ef4444'
      : i % 3 === 0 ? '#1d4ed8' : '#2563eb';
    const x = seedRand(i * 3 + 1) * 512;
    const y = seedRand(i * 3 + 2) * 235;
    const r = 3 + seedRand(i * 3 + 3) * 14;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Paint drip tails
    if (r > 7) {
      const dripLen = 8 + seedRand(i * 5) * 32;
      ctx.fillRect(x - r * 0.18, y, r * 0.36, dripLen);
    }
    // Micro droplets fanning outward
    for (let j = 0; j < 4; j++) {
      const ang = seedRand(i * 11 + j) * Math.PI * 2;
      const dist = r + 3 + seedRand(i * 13 + j) * 15;
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, 1.5 + seedRand(j + i) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Middle-Right Bedroom ("Bedroom Boy"): custom painted tree mural spanning the wall! */
function createTreeMuralTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  // Warm sky-blue upper wall transitioning to soft grassy floor edge
  const sky = ctx.createLinearGradient(0, 0, 0, 220);
  sky.addColorStop(0, '#9bd0ea');
  sky.addColorStop(0.75, '#cde8f5');
  sky.addColorStop(1, '#dce9c8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 256);

  // Rolling painted grass hill
  ctx.fillStyle = '#5c9a45';
  ctx.beginPath();
  ctx.moveTo(0, 212);
  ctx.quadraticCurveTo(160, 186, 320, 210);
  ctx.quadraticCurveTo(430, 224, 512, 198);
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // Warm sun peek upper left
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(72, 52, 26, 0, Math.PI * 2);
  ctx.fill();

  // Big painted tree trunk & roots spanning right across the wall
  ctx.fillStyle = '#6b4226';
  ctx.beginPath();
  ctx.moveTo(222, 232);
  ctx.quadraticCurveTo(234, 150, 240, 88);
  ctx.lineTo(276, 88);
  ctx.quadraticCurveTo(282, 150, 298, 232);
  ctx.closePath();
  ctx.fill();

  // Spreading painted branches
  ctx.strokeStyle = '#6b4226';
  ctx.lineCap = 'round';
  const branches: Array<[number, number, number, number, number]> = [
    [252, 128, 162, 82, 14],
    [264, 122, 358, 76, 14],
    [256, 102, 200, 44, 10],
    [268, 98, 328, 42, 10],
    [162, 82, 108, 66, 8],
    [358, 76, 412, 58, 8],
  ];
  for (const [x1, y1, x2, y2, w] of branches) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Lush layered leafy canopy circles
  const clusters: Array<[number, number, number, string]> = [
    [140, 74, 48, '#2d6a32'],
    [212, 54, 54, '#367c3b'],
    [280, 48, 56, '#2f7234'],
    [364, 68, 50, '#3a8640'],
    [418, 74, 34, '#2d6a32'],
    [186, 86, 38, '#4d9b47'],
    [260, 78, 44, '#54a54c'],
    [332, 82, 40, '#4a9846'],
    [106, 88, 30, '#448f41'],
  ];
  for (const [x, y, r, color] of clusters) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Knothole + tiny painted birds
  ctx.fillStyle = '#3b2212';
  ctx.beginPath();
  ctx.ellipse(258, 152, 8, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  for (const [bx, by] of [[428, 32], [452, 44], [116, 28]]) {
    ctx.beginPath();
    ctx.arc(bx - 5, by, 5, Math.PI, 0);
    ctx.arc(bx + 5, by, 5, Math.PI, 0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredKitchenFloorTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const s = 32;
  for (let y = 0; y < 256; y += s) {
    for (let x = 0; x < 256; x += s) {
      const odd = ((x / s) + (y / s)) % 2 === 1;
      ctx.fillStyle = odd ? '#d5c7ad' : '#e9e2d4';
      ctx.fillRect(x, y, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createHouseNumberSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2020', 128, 40);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('S. HIGHVIEW AVE', 128, 72);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeKidBike(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.9 });
  const wheelGeo = new THREE.TorusGeometry(0.32, 0.055, 6, 14);
  const w1 = new THREE.Mesh(wheelGeo, tireMat);
  w1.position.set(-0.5, 0.34, 0);
  const w2 = w1.clone();
  w2.position.x = 0.5;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.07), frameMat);
  bar.position.set(0, 0.58, 0);
  bar.rotation.z = 0.14;
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.06), frameMat);
  fork.position.set(0.45, 0.58, 0);
  fork.rotation.z = 0.25;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.52), tireMat);
  handle.position.set(0.38, 0.86, 0);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.14), tireMat);
  seat.position.set(-0.26, 0.72, 0);
  g.add(w1, w2, bar, fork, handle, seat);
  return g;
}

function makeBed(
  w: number,
  d: number,
  blanketHex: number,
  woodMat: THREE.Material,
  sheetMat: THREE.Material,
  pillowMat: THREE.Material,
  yOffset = 0,
): THREE.Group {
  const g = new THREE.Group();
  g.position.y = yOffset;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), woodMat);
  frame.position.y = 0.28;
  const head = new THREE.Mesh(new THREE.BoxGeometry(w, 0.88, 0.12), woodMat);
  head.position.set(0, 0.52, -d * 0.5 + 0.06);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.24, d - 0.12), sheetMat);
  mattress.position.y = 0.5;
  const blanket = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.08, 0.26, d * 0.68),
    new THREE.MeshStandardMaterial({ color: blanketHex, roughness: 0.9 }),
  );
  blanket.position.set(0, 0.53, d * 0.14);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.14, 0.36), pillowMat);
  pillow.position.set(0, 0.66, -d * 0.32);
  g.add(frame, head, mattress, blanket, pillow);
  return g;
}

function makeBunkBed(
  w: number,
  d: number,
  bottomColor: number,
  topColor: number,
  woodMat: THREE.Material,
  sheetMat: THREE.Material,
  pillowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.add(makeBed(w, d, bottomColor, woodMat, sheetMat, pillowMat, 0));
  g.add(makeBed(w, d, topColor, woodMat, sheetMat, pillowMat, 1.38));
  const postGeo = new THREE.BoxGeometry(0.1, 2.15, 0.1);
  for (const [px, pz] of [
    [-w * 0.48, -d * 0.48],
    [w * 0.48, -d * 0.48],
    [-w * 0.48, d * 0.48],
    [w * 0.48, d * 0.48],
  ]) {
    const p = new THREE.Mesh(postGeo, woodMat);
    p.position.set(px, 1.075, pz);
    g.add(p);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.08, 0.08), woodMat);
  rail.position.set(0, 2.12, d * 0.48);
  g.add(rail);
  return g;
}

function addWindowWithShutters(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material,
  shutterMat: THREE.Material,
): void {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  wg.rotation.y = rotY;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 0.08), glassMat);
  const frameT = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.1, 0.12), frameMat);
  frameT.position.y = 0.65;
  const frameB = frameT.clone();
  frameB.position.y = -0.65;
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.1), frameMat);
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.1), frameMat);
  const shL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.32, 0.08), shutterMat);
  shL.position.x = -0.96;
  const shR = shL.clone();
  shR.position.x = 0.96;
  wg.add(glass, frameT, frameB, mullion, mullionV, shL, shR);
  parent.add(wg);
}

/**
 * Hand-built hero landmark for **2020 S Highview Ave** (37.06827, -94.48020):
 * - Single-story white/cream horizontal-siding ranch house with low-pitched dark shingle roof,
 *   front concrete steps + metal handrails, dark-framed windows with shutters, right-side driveway,
 *   and heavy mature Missouri oak/maple canopy.
 * - Lived-in 2007 front yard: spilled/overturned trash cans & scattered garbage, multiple kids' bikes,
 *   pink flamingo, lawn gnome, weathered deer, red wagon, lawn chairs, and scattered toys.
 * - Exact 6-room floor plan inside with interactive `[E]` roof-cutaway dollhouse mode!
 */
export function buildHighviewHouse(): HighviewHouseBuild {
  const anchor = latLngToWorld(HIGHVIEW_HOUSE_ANCHOR.lat, HIGHVIEW_HOUSE_ANCHOR.lng);
  const group = new THREE.Group();
  group.position.set(anchor.x, 0, anchor.z);

  const W = 18.0; // -9..+9 (Left..Right)
  const D = 12.6; // -6.3..+6.3 (Back..Front)
  const wallH = 3.2;
  const extT = 0.28;
  const intT = 0.18;

  // Shared materials
  const sidingMat = new THREE.MeshStandardMaterial({
    map: createCreamSidingTexture(),
    roughness: 0.88,
    metalness: 0.02,
  });
  const shingleMat = new THREE.MeshStandardMaterial({
    map: createShingleRoofTexture(),
    roughness: 0.94,
    metalness: 0.02,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.65, metalness: 0.22 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x3b4844, roughness: 0.78 });
  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2836,
    roughness: 0.08,
    metalness: 0.82,
    clearcoat: 1.0,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9c9a92, roughness: 0.94 });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0x76746e, roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5638, roughness: 0.82 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b3422, roughness: 0.85 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.95 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });

  const interiorWallMat = new THREE.MeshStandardMaterial({ color: 0xe5dfd0, roughness: 0.92 });
  const pinkWallMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.88 });
  const splatterWallMat = new THREE.MeshStandardMaterial({ map: createSplatterPaintWallTexture(), roughness: 0.88 });
  const treeMuralMat = new THREE.MeshStandardMaterial({ map: createTreeMuralTexture(), roughness: 0.88 });
  const bathTileMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });
  const carpetTanMat = new THREE.MeshStandardMaterial({ color: 0xa4967d, roughness: 0.96 });
  const carpetPinkMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.95 });
  const carpetBlueMat = new THREE.MeshStandardMaterial({ color: 0x7c8ea0, roughness: 0.95 });
  const kitchenFloorMat = new THREE.MeshStandardMaterial({ map: createCheckeredKitchenFloorTexture(), roughness: 0.68 });
  const hardwoodMat = new THREE.MeshStandardMaterial({ color: 0x7f5b3a, roughness: 0.82 });
  const castIronMat = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.62, metalness: 0.72 });

  // Foundation slab slightly above satellite ground (y=0.018)
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.42, D + 0.3), foundationMat);
  foundation.position.set(0, 0.21, 0);
  foundation.receiveShadow = true;
  foundation.castShadow = true;
  group.add(foundation);

  // Room-specific floor planes (y=0.43) so each room reads distinctly from the dollhouse cutaway!
  const addFloor = (x: number, z: number, w: number, d: number, mat: THREE.Material): void => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
    f.position.set(x, 0.43, z);
    f.receiveShadow = true;
    group.add(f);
  };
  addFloor(-6.1, -3.3, 5.8, 6.0, carpetBlueMat);   // Upper-Left Splatter Bedroom
  addFloor(-6.1, +3.0, 5.8, 6.6, carpetPinkMat);   // Bottom-Left Girls' Pink Room
  addFloor(-1.0, -3.95, 4.4, 4.7, bathTileMat);    // Center-Back Bathroom
  addFloor(0.0, -0.65, 6.4, 1.9, hardwoodMat);     // Central Hallway
  addFloor(-0.2, +3.3, 6.0, 6.0, carpetTanMat);    // Center-Left Living Room
  addFloor(+5.9, +4.15, 6.2, 4.3, kitchenFloorMat);// Bottom-Right Kitchen
  addFloor(+5.9, -0.05, 6.2, 4.1, hardwoodMat);    // Middle-Right Boy's Tree Mural Room
  addFloor(+5.9, -4.2, 6.2, 4.2, hardwoodMat);     // Upper-Right Wood-Stove Bedroom

  // Helper to build solid wall segments (bottom sits cleanly at y=0.42)
  const wallBaseY = 0.42 + wallH * 0.5;
  const addWall = (x: number, z: number, w: number, d: number, mat: THREE.Material, h = wallH): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, 0.42 + h * 0.5, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // EXTERIOR SHELL (white/cream horizontal siding on outer face, slightly lowered on front wall cutaway?)
  // North (back) wall
  addWall(0, -D * 0.5, W, extT, sidingMat);
  // South (front) wall with front entry doorway gap at x = -0.2 (width 1.5m)
  addWall(-5.0, D * 0.5, 8.0, extT, sidingMat);
  addWall(4.75, D * 0.5, 8.5, extT, sidingMat);
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, extT), sidingMat);
  doorHeader.position.set(-0.2, 0.42 + wallH - 0.425, D * 0.5);
  group.add(doorHeader);
  // West (left) wall
  addWall(-W * 0.5, 0, extT, D, sidingMat);
  // East (right) wall
  addWall(W * 0.5, 0, extT, D, sidingMat);

  // Front Entry Door (half-open welcoming angle!) + 2020 address plaque
  const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.25, 0.08), darkWoodMat);
  frontDoor.position.set(-0.78, 0.42 + 1.125, D * 0.5 - 0.48);
  frontDoor.rotation.y = 0.85;
  group.add(frontDoor);

  const addrSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.46, 0.06),
    new THREE.MeshBasicMaterial({ map: createHouseNumberSignTexture() }),
  );
  addrSign.position.set(1.2, 2.1, D * 0.5 + 0.17);
  group.add(addrSign);

  // Exterior dark-framed windows with shutters
  addWindowWithShutters(group, -6.2, 2.1, D * 0.5 + 0.15, 0, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, -2.6, 2.1, D * 0.5 + 0.15, 0, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, 5.8, 2.1, D * 0.5 + 0.15, 0, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, -6.0, 2.1, -D * 0.5 - 0.15, Math.PI, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, 5.8, 2.1, -D * 0.5 - 0.15, Math.PI, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, -W * 0.5 - 0.15, 2.1, -3.2, -Math.PI / 2, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, -W * 0.5 - 0.15, 2.1, 3.0, -Math.PI / 2, trimDarkMat, windowGlassMat, shutterMat);
  addWindowWithShutters(group, W * 0.5 + 0.15, 2.1, 0.0, Math.PI / 2, trimDarkMat, windowGlassMat, shutterMat);

  // =========================================================================
  // INTERIOR WALLS & EXACT 6-ROOM DECOR (height 2.85m so dollhouse reads super clearly!)
  // =========================================================================
  const iH = 2.85;
  // Inner lining panels for distinct room wall colors/murals!
  const addWallPaper = (x: number, y: number, z: number, w: number, h: number, ry: number, mat: THREE.Material): void => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    p.position.set(x, y, z);
    p.rotation.y = ry;
    p.receiveShadow = true;
    group.add(p);
  };

  // --- Bottom-Left: GIRLS' ROOM (bright pink walls, 4 beds: bunk + 2 twins, kids' clutter!) ---
  addWall(-3.2, 3.6, intT, 5.4, pinkWallMat, iH);    // right wall (gap north for hallway)
  addWall(-6.1, -0.3, 5.8, intT, pinkWallMat, iH);   // top dividing wall
  addWallPaper(-8.82, 0.42 + iH * 0.5, 3.0, 6.2, iH, Math.PI / 2, pinkWallMat);
  addWallPaper(-6.1, 0.42 + iH * 0.5, 6.12, 5.6, iH, Math.PI, pinkWallMat);
  addWallPaper(-6.1, 0.42 + iH * 0.5, -0.18, 5.6, iH, 0, pinkWallMat);

  // 4 beds packed inside Girls' Room (1 bunk bed = 2 beds + 2 twin beds!)
  const girlsBunk = makeBunkBed(1.15, 2.05, 0xec4899, 0xc084fc, woodMat, sheetMat, pillowMat);
  girlsBunk.position.set(-8.05, 0.45, 1.05);
  const twinA = makeBed(1.1, 1.95, 0xf472b6, woodMat, sheetMat, pillowMat);
  twinA.position.set(-8.05, 0.45, 4.7);
  const twinB = makeBed(1.1, 1.95, 0x38bdf8, woodMat, sheetMat, pillowMat);
  twinB.position.set(-4.35, 0.45, 4.7);
  group.add(girlsBunk, twinA, twinB);
  // Pink toy chest + scattered plushies/clutter
  const toyChest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.65), new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.7 }));
  toyChest.position.set(-5.6, 0.78, 0.35);
  group.add(toyChest);
  const clutterColors = [0xfde047, 0xa855f7, 0xfb7185, 0x60a5fa, 0xf97316, 0x4ade80];
  for (let i = 0; i < 8; i++) {
    const toy = new THREE.Mesh(
      new THREE.BoxGeometry(0.32 + (i % 2) * 0.14, 0.24, 0.32),
      new THREE.MeshStandardMaterial({ color: clutterColors[i % clutterColors.length], roughness: 0.8 }),
    );
    toy.position.set(-6.8 + (i % 4) * 0.72, 0.56, 2.6 + Math.floor(i / 4) * 0.85);
    toy.rotation.y = i * 0.9;
    group.add(toy);
  }

  // --- Upper-Left Corner Bedroom: RED & BLUE SPLATTERED PAINT walls + bunk bed + messy floor ---
  addWall(-3.2, -3.9, intT, 4.8, splatterWallMat, iH);
  addWallPaper(-6.1, 0.42 + iH * 0.5, -6.12, 5.6, iH, 0, splatterWallMat);
  addWallPaper(-8.82, 0.42 + iH * 0.5, -3.3, 5.8, iH, Math.PI / 2, splatterWallMat);
  addWallPaper(-6.1, 0.42 + iH * 0.5, -0.42, 5.6, iH, Math.PI, splatterWallMat);

  const splatBunk = makeBunkBed(1.2, 2.1, 0x1d4ed8, 0xdc2626, darkWoodMat, sheetMat, pillowMat);
  splatBunk.position.set(-7.9, 0.45, -4.6);
  group.add(splatBunk);
  // Messy floor clothes/toys/paint bucket
  for (let i = 0; i < 10; i++) {
    const mess = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.12, 0.36),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xdc2626 : i % 3 === 0 ? 0x2563eb : 0x475569, roughness: 0.92 }),
    );
    mess.position.set(-6.6 + (i % 4) * 0.82, 0.5, -4.8 + Math.floor(i / 4) * 1.35);
    mess.rotation.y = i * 1.1;
    group.add(mess);
  }
  const dresserUL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 0.55), woodMat);
  dresserUL.position.set(-4.3, 0.92, -5.65);
  group.add(dresserUL);

  // --- Center Back: BATHROOM (directly behind Living Room) ---
  addWall(1.2, -3.95, intT, 4.7, interiorWallMat, iH);
  addWall(-1.0, -1.6, 2.8, intT, interiorWallMat, iH); // doorway gap on right side into hallway
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.95), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28 }));
  tub.position.set(-2.0, 0.74, -5.55);
  const tubWater = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 0.74), new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15 }));
  tubWater.position.set(-2.0, 0.8, -5.55);
  const vanity = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.86, 0.6), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
  vanity.position.set(0.1, 0.85, -5.75);
  const toilet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.7), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  toilet.position.set(0.55, 0.7, -3.6);
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.24), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  toiletTank.position.set(0.55, 1.05, -3.92);
  group.add(tub, tubWater, vanity, toilet, toiletTank);

  // --- Center-Left: LIVING ROOM (front entry door, couch, coffee table, CRT TV!) ---
  const couch = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.62, 1.0), new THREE.MeshStandardMaterial({ color: 0x5c6b57, roughness: 0.92 }));
  couch.position.set(-1.35, 0.74, 2.25);
  const couchBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 0.28), new THREE.MeshStandardMaterial({ color: 0x4e5b4a, roughness: 0.92 }));
  couchBack.position.set(-1.35, 1.05, 1.85);
  const coffee = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.72), woodMat);
  coffee.position.set(-1.35, 0.64, 3.55);
  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 0.65), darkWoodMat);
  tvStand.position.set(-2.25, 0.76, 5.2);
  const crtBody = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.68, 0.58), new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.65 }));
  crtBody.position.set(-2.25, 1.42, 5.2);
  const crtScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.5),
    new THREE.MeshBasicMaterial({ color: 0x93c5fd }),
  );
  crtScreen.position.set(-2.25, 1.44, 4.9);
  crtScreen.rotation.y = Math.PI;
  group.add(couch, couchBack, coffee, tvStand, crtBody, crtScreen);

  // --- Bottom-Right: KITCHEN (wood cabinets, fridge, stove, dining table!) ---
  addWall(2.8, 4.4, intT, 3.8, interiorWallMat, iH); // separates Living Room from Kitchen (open pass-through at north)
  addWall(5.9, 2.0, 4.6, intT, interiorWallMat, iH); // separates Kitchen from Boy's Room
  const cabA = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 0.75), woodMat);
  cabA.position.set(6.7, 0.88, 5.75);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.08, 0.82), new THREE.MeshStandardMaterial({ color: 0xe5e0d5, roughness: 0.6 }));
  counterTop.position.set(6.7, 1.36, 5.75);
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.95, 0.85), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.15 }));
  fridge.position.set(8.2, 1.4, 2.75);
  const stove = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.78), new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.48, metalness: 0.45 }));
  stove.position.set(6.8, 0.9, 2.7);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.18), woodMat);
  tableTop.position.set(4.65, 1.15, 4.15);
  for (const [lx, lz] of [[-0.85, -0.45], [0.85, -0.45], [-0.85, 0.45], [0.85, 0.45]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), darkWoodMat);
    leg.position.set(4.65 + lx, 0.78, 4.15 + lz);
    group.add(leg);
  }
  for (const [cx, cz] of [[4.05, 3.2], [5.25, 3.2], [4.05, 5.1], [5.25, 5.1]]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.45), darkWoodMat);
    ch.position.set(cx, 0.7, cz);
    group.add(ch);
  }
  group.add(cabA, counterTop, fridge, stove, tableTop);

  // --- Middle-Right: BEDROOM BOY (custom painted tree mural spanning wall + kids' beds!) ---
  addWall(2.8, 0.65, intT, 1.9, interiorWallMat, iH);
  addWall(5.9, -2.1, 4.8, intT, interiorWallMat, iH); // separates Boy's Room from Upper-Right Wood-Stove Room
  // Big painted tree mural spanning the ENTIRE East/North wall!
  addWallPaper(8.8, 0.42 + iH * 0.5, -0.05, 4.0, iH, -Math.PI / 2, treeMuralMat);
  addWallPaper(5.9, 0.42 + iH * 0.5, -1.98, 5.8, iH, 0, treeMuralMat);
  const boyBedA = makeBed(1.1, 1.95, 0x2563eb, woodMat, sheetMat, pillowMat);
  boyBedA.position.set(7.7, 0.45, -1.15);
  boyBedA.rotation.y = Math.PI / 2;
  const boyBedB = makeBed(1.1, 1.95, 0x16a34a, woodMat, sheetMat, pillowMat);
  boyBedB.position.set(4.4, 0.45, 0.85);
  const boyRug = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1.6), new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.95 }));
  boyRug.position.set(6.2, 0.46, 0.45);
  group.add(boyBedA, boyBedB, boyRug);

  // --- Upper-Right: WOOD-STOVE BEDROOM (cast-iron wood stove + vertical stovepipe + warm embers + bed + dresser!) ---
  addWall(2.8, -4.65, intT, 3.2, interiorWallMat, iH);
  // Brick hearth pad
  const hearth = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.14, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x7a3b30, roughness: 0.94 }),
  );
  hearth.position.set(7.65, 0.5, -5.05);
  // Cast-iron wood-burning stove box + legs + glowing ember window!
  const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.88), castIronMat);
  stoveBody.position.set(7.65, 1.25, -5.05);
  stoveBody.castShadow = true;
  for (const [lx, lz] of [[-0.38, -0.34], [0.38, -0.34], [-0.38, 0.34], [0.38, 0.34]]) {
    const sLeg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.1), castIronMat);
    sLeg.position.set(7.65 + lx, 0.68, -5.05 + lz);
    group.add(sLeg);
  }
  const emberGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xff7b1c }),
  );
  emberGlass.position.set(7.65, 1.24, -4.6);
  // Vertical black stovepipe chimney rising all the way through the roofline!
  const stovePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 4.9, 10), castIronMat);
  stovePipe.position.set(7.65, 3.9, -5.05);
  stovePipe.castShadow = true;
  const pipeCap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 10), castIronMat);
  pipeCap.position.set(7.65, 6.45, -5.05);
  // Glowing ember light right inside/front of the stove!
  const emberLight = new THREE.PointLight(0xff7a1a, 8.5, 10, 1.8);
  emberLight.position.set(7.65, 1.4, -4.4);
  const stoveBed = makeBed(1.5, 2.05, 0x7c2d12, darkWoodMat, sheetMat, pillowMat);
  stoveBed.position.set(4.5, 0.45, -4.7);
  const stoveDresser = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.96, 0.58), darkWoodMat);
  stoveDresser.position.set(4.2, 0.92, -2.75);
  group.add(hearth, stoveBody, emberGlass, stovePipe, pipeCap, emberLight, stoveBed, stoveDresser);

  // Soft warm dollhouse lights activated smoothly when the roof lifts off!
  const interiorFillLights: THREE.PointLight[] = [
    new THREE.PointLight(0xffe9cc, 0, 14, 1.5),
    new THREE.PointLight(0xffdbe8, 0, 12, 1.5),
    new THREE.PointLight(0xfff1d6, 0, 14, 1.5),
  ];
  interiorFillLights[0].position.set(0, 4.5, 2.5);
  interiorFillLights[1].position.set(-6.0, 4.2, 1.0);
  interiorFillLights[2].position.set(5.8, 4.2, 0.5);
  interiorFillLights.forEach((l) => group.add(l));

  // =========================================================================
  // LOW-PITCHED DARK SHINGLE ROOF GROUP (smoothly lifts off on `[E]`!)
  // =========================================================================
  const roofGroup = new THREE.Group();
  const roofShape = new THREE.Shape();
  const rHalfW = W * 0.5 + 0.7;
  const ridgeH = 2.65;
  roofShape.moveTo(-rHalfW, 0);
  roofShape.lineTo(0, ridgeH);
  roofShape.lineTo(rHalfW, 0);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: D + 1.4, bevelEnabled: false });
  roofGeo.translate(0, 0, -(D + 1.4) * 0.5);
  const roofMesh = new THREE.Mesh(roofGeo, shingleMat);
  roofMesh.position.y = wallBaseY + wallH * 0.5 - 0.1;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  const roofCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.38, 10), castIronMat);
  roofCollar.position.set(7.65, wallBaseY + wallH * 0.5 + 0.55, -5.05);
  roofGroup.add(roofMesh, roofCollar);
  group.add(roofGroup);

  // =========================================================================
  // EXTERIOR CONCRETE STEPS + HANDRAILS + RIGHT-SIDE DRIVEWAY + 2007 LIVED-IN YARD!
  // =========================================================================
  // Front concrete steps & porch landing leading to door at x = -0.2
  const landing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 1.8), concreteMat);
  landing.position.set(-0.2, 0.17, D * 0.5 + 0.9);
  landing.receiveShadow = true;
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.65), concreteMat);
  step1.position.set(-0.2, 0.09, D * 0.5 + 2.05);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.72, roughness: 0.42 });
  for (const sx of [-1.42, 1.02]) {
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6), railMat);
    p1.position.set(sx, 0.75, D * 0.5 + 0.3);
    const p2 = p1.clone();
    p2.position.set(sx, 0.55, D * 0.5 + 2.0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.82), railMat);
    bar.position.set(sx, 1.12, D * 0.5 + 1.15);
    bar.rotation.x = 0.12;
    group.add(p1, p2, bar);
  }
  const frontWalk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 9.2), concreteMat);
  frontWalk.position.set(-0.2, 0.038, D * 0.5 + 6.9);
  frontWalk.receiveShadow = true;

  // Concrete driveway on the right side (`+X`)
  const driveway = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.07, 24), concreteMat);
  driveway.position.set(W * 0.5 + 2.7, 0.04, 4.5);
  driveway.receiveShadow = true;
  group.add(landing, step1, frontWalk, driveway);

  // Spilled / overturned trash cans + scattered garbage near driveway!
  const canMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.72, metalness: 0.3 });
  const canUp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 10), canMat);
  canUp.position.set(W * 0.5 + 0.75, 0.48, D * 0.5 + 2.2);
  const canTipped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 10), canMat);
  canTipped.position.set(W * 0.5 + 1.65, 0.3, D * 0.5 + 3.2);
  canTipped.rotation.set(0, 0.5, Math.PI / 2);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 10), canMat);
  lid.position.set(W * 0.5 + 0.9, 0.08, D * 0.5 + 4.3);
  group.add(canUp, canTipped, lid);

  const trashColors = [0xf8fafc, 0x9ca3af, 0x1e293b, 0x93c5fd, 0xfde047, 0xdc2626];
  for (let i = 0; i < 14; i++) {
    const t = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.06, 0),
      new THREE.MeshStandardMaterial({ color: trashColors[i % trashColors.length], roughness: 0.9 }),
    );
    t.position.set(
      W * 0.5 + 1.8 + ((i * 7) % 10) * 0.28 - 0.8,
      0.12,
      D * 0.5 + 3.5 + ((i * 5) % 8) * 0.34 - 0.6,
    );
    group.add(t);
  }

  // Multiple kids' bikes laying in the front grass!
  const bikeA = makeKidBike(0xef4444);
  bikeA.position.set(-4.2, 0.12, D * 0.5 + 4.8);
  bikeA.rotation.set(Math.PI / 2 - 0.15, 0.4, 0.6);
  const bikeB = makeKidBike(0x2563eb);
  bikeB.position.set(3.4, 0.12, D * 0.5 + 5.6);
  bikeB.rotation.set(Math.PI / 2 - 0.1, -0.5, 1.3);
  const bikeC = makeKidBike(0xf472b6);
  bikeC.position.set(-1.9, 0.12, D * 0.5 + 7.2);
  bikeC.rotation.set(Math.PI / 2 - 0.12, 0.2, -0.8);
  group.add(bikeA, bikeB, bikeC);

  // Weathered/broken lawn ornaments: pink flamingo, lawn gnome, deer!
  // Pink flamingo (tilted slightly!)
  const flamingoMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.65 });
  const flamBody = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), flamingoMat);
  flamBody.scale.set(1.2, 0.7, 0.75);
  flamBody.position.set(-3.1, 0.62, D * 0.5 + 2.8);
  flamBody.rotation.z = 0.22;
  const flamNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 6), flamingoMat);
  flamNeck.position.set(-2.85, 0.88, D * 0.5 + 2.8);
  flamNeck.rotation.z = -0.2;
  const flamLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), railMat);
  flamLeg.position.set(-3.1, 0.3, D * 0.5 + 2.8);
  group.add(flamBody, flamNeck, flamLeg);

  // Lawn gnome (knocked sideways!)
  const gnomeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.52, 8), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.85 }));
  gnomeBase.position.set(1.9, 0.24, D * 0.5 + 3.0);
  gnomeBase.rotation.z = 0.95; // tipped over!
  const gnomeHat = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.85 }));
  gnomeHat.position.set(1.56, 0.42, D * 0.5 + 3.0);
  gnomeHat.rotation.z = 0.95;
  group.add(gnomeBase, gnomeHat);

  // Weathered concrete/plastic lawn deer
  const deerMat = new THREE.MeshStandardMaterial({ color: 0xa17c56, roughness: 0.92 });
  const deerBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.38), deerMat);
  deerBody.position.set(5.4, 0.72, D * 0.5 + 3.6);
  const deerNeck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), deerMat);
  deerNeck.position.set(5.0, 1.05, D * 0.5 + 3.6);
  deerNeck.rotation.z = 0.22;
  for (const [dx, dz] of [[-0.32, -0.12], [-0.32, 0.12], [0.32, -0.12], [0.32, 0.12]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), deerMat);
    leg.position.set(5.4 + dx, 0.32, D * 0.5 + 3.6 + dz);
    group.add(leg);
  }
  group.add(deerBody, deerNeck);

  // Red wagon + lawn chairs + scattered yard toys
  const wagonBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 0.68), new THREE.MeshStandardMaterial({ color: 0xc82323, roughness: 0.65, metalness: 0.2 }));
  wagonBody.position.set(-6.0, 0.34, D * 0.5 + 3.4);
  wagonBody.rotation.y = 0.38;
  group.add(wagonBody);
  for (const [wx, wz] of [[-0.4, -0.36], [0.4, -0.36], [-0.4, 0.36], [0.4, 0.36]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10), castIronMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(-6.0 + wx * 0.9, 0.15, D * 0.5 + 3.4 + wz);
    group.add(w);
  }

  for (const [lx, lz, ry, col] of [
    [-2.5, D * 0.5 + 1.5, 0.25, 0xf8fafc],
    [2.6, D * 0.5 + 1.4, -0.3, 0x38bdf8],
  ] as const) {
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.62), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }));
    chairSeat.position.set(lx, 0.48, lz);
    chairSeat.rotation.y = ry;
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.62, 0.1), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }));
    chairBack.position.set(lx, 0.78, lz - 0.24);
    chairBack.rotation.y = ry;
    group.add(chairSeat, chairBack);
  }

  // Heavy canopy of mature Missouri oak & maple trees shading the lot!
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2b, roughness: 0.94 });
  const leafTones = [0x3c5832, 0x4a6437, 0x575933];
  const treeSpots: Array<[number, number, number]> = [
    [-11.8, -4.5, 1.35],
    [-12.5, 5.2, 1.25],
    [13.6, -5.0, 1.4],
    [14.2, 8.8, 1.15],
    [-5.5, -10.8, 1.45],
    [6.8, -11.2, 1.35],
    [-8.6, 13.8, 1.2],
  ];
  for (let i = 0; i < treeSpots.length; i++) {
    const [tx, tz, sc] = treeSpots[i];
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * sc, 0.62 * sc, 5.4 * sc, 7), trunkMat);
    trunk.position.set(tx, 2.7 * sc, tz);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(4.4 * sc, 1),
      new THREE.MeshStandardMaterial({ color: leafTones[i % leafTones.length], roughness: 0.9, flatShading: true }),
    );
    crown.position.set(tx, 7.6 * sc, tz);
    crown.castShadow = true;
    group.add(trunk, crown);
  }

  return {
    group,
    roofGroup,
    emberLight,
    interiorFillLights,
    houseCenter: new THREE.Vector3(anchor.x, 1.6, anchor.z),
    collider: {
      minX: anchor.x - W * 0.5 - 0.35,
      maxX: anchor.x + W * 0.5 + 0.35,
      minZ: anchor.z - D * 0.5 - 0.35,
      maxZ: anchor.z + D * 0.5 + 0.35,
    },
  };
}
