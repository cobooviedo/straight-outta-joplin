import * as THREE from 'three';
import { latLngToWorld } from './geo';
import { buildHighviewHouse, type HighviewHouseBuild } from './highviewHouse';
import type { OverheadSignDef } from './joplinWorldData';
import {
  createClayTileRoofTexture,
  createClockFaceTexture,
  createNeonSignTexture,
  createOverheadStreetSignTexture,
  createRoute66MuralTexture,
  createWaterfallTexture,
} from './pbrTextures';
import { createAiTrafficCar } from './pbrVehicles';
import type { EraMode } from './types';

export interface LandmarkBuildResult {
  group: THREE.Group;
  waterfallTex: THREE.CanvasTexture;
  highview: HighviewHouseBuild;
}

/**
 * Hand-built multi-part PBR iconic Joplin, Missouri landmarks at real coordinates
 * + green overhead intersection traffic-signal street signs!
 */
export function buildJoplinHeroLandmarks(era: EraMode, overheadSigns: OverheadSignDef[]): LandmarkBuildResult {
  const group = new THREE.Group();

  const limestone = new THREE.MeshStandardMaterial({ color: 0xbcb3a1, roughness: 0.82, metalness: 0.04 });
  const whiteStucco = new THREE.MeshStandardMaterial({ color: 0xd0cec6, roughness: 0.86, metalness: 0.03 });
  const brickRed = new THREE.MeshStandardMaterial({ color: 0x763e34, roughness: 0.88, metalness: 0.03 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.72, roughness: 0.42 });
  const chertRock = new THREE.MeshStandardMaterial({ color: 0x787063, roughness: 0.95, flatShading: true });
  const clayRoofMat = new THREE.MeshStandardMaterial({ map: createClayTileRoofTexture(), roughness: 0.82 });
  const glassBlue = new THREE.MeshPhysicalMaterial({
    color: 0x2c4657,
    metalness: 0.42,
    roughness: 0.18,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
  });

  // 1. ROUTE 66 MURAL PARK (7th & Main) — open corner plaza, two huge murals, classic red cruiser!
  const muralPos = latLngToWorld(37.0826, -94.5133);
  const mp = new THREE.Group();
  mp.position.set(muralPos.x - 32, 0, muralPos.z + 28);
  const mpPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(46, 0.24, 42),
    new THREE.MeshStandardMaterial({ color: 0x7a7f87, roughness: 0.82 }),
  );
  mpPlaza.position.y = 0.12; mpPlaza.receiveShadow = true;
  const muralWallA = new THREE.Mesh(
    new THREE.BoxGeometry(24, 12.5, 1.4),
    new THREE.MeshBasicMaterial({ map: createRoute66MuralTexture('cruisin') }),
  );
  muralWallA.position.set(-4, 6.25, -14);
  const muralWallB = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 11.5, 22),
    new THREE.MeshBasicMaterial({ map: createRoute66MuralTexture('shield') }),
  );
  muralWallB.position.set(-16, 5.75, -2);
  // Classic red cruiser photo-op prop parked cleanly in the plaza!
  const photoCar = createAiTrafficCar(0xdc2626);
  photoCar.position.set(4, 0.24, 4);
  photoCar.rotation.y = Math.PI * 0.28;
  mp.add(mpPlaza, muralWallA, muralWallB, photoCar);
  group.add(mp);

  // 2. JOPLIN CITY HALL / NEWMAN BUILDING (6th & Main) — Beaux-Arts cream limestone!
  const chPos = latLngToWorld(37.0834, -94.5133);
  const ch = new THREE.Group();
  ch.position.set(chPos.x + 34, 0, chPos.z - 22);
  const chBase = new THREE.Mesh(new THREE.BoxGeometry(30, 26, 26), limestone);
  chBase.position.y = 13; chBase.castShadow = true; chBase.receiveShadow = true;
  const chCornice = new THREE.Mesh(new THREE.BoxGeometry(33, 2.2, 29), limestone);
  chCornice.position.y = 26.5;
  const chCrown = new THREE.Mesh(new THREE.BoxGeometry(24, 3.8, 20), steelDark);
  chCrown.position.y = 29;
  // Arched ground-floor windows + warm glowing interior
  const archGlow = new THREE.MeshBasicMaterial({ color: 0x6e5f44 });
  for (let i = -2; i <= 2; i++) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.2, 3.1), archGlow);
    arch.position.set(-15.1, 3.8, i * 4.8);
    ch.add(arch);
  }
  const chMarquee = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 3.2, 18),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('JOPLIN CITY HALL', '#b08b3b', '#22262b') }),
  );
  chMarquee.position.set(-15.6, 8.8, 0);
  ch.add(chBase, chCornice, chCrown, chMarquee);
  group.add(ch);

  // 3. HISTORIC UNION DEPOT (Main & Broadway) — white Mission Revival stucco + red clay roof!
  const depPos = latLngToWorld(37.0879, -94.5133);
  const dep = new THREE.Group();
  dep.position.set(depPos.x - 42, 0, depPos.z - 12);
  const depMain = new THREE.Mesh(new THREE.BoxGeometry(38, 10, 20), whiteStucco);
  depMain.position.y = 5; depMain.castShadow = true;
  const depTower = new THREE.Mesh(new THREE.BoxGeometry(11, 18, 11), whiteStucco);
  depTower.position.set(-10, 9, 0); depTower.castShadow = true;
  const depRoof = new THREE.Mesh(new THREE.ConeGeometry(24, 5.5, 4), clayRoofMat);
  depRoof.scale.set(1.2, 1, 0.72);
  depRoof.rotation.y = Math.PI / 4;
  depRoof.position.set(0, 12.6, 0);
  const depTowerRoof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 5, 4), clayRoofMat);
  depTowerRoof.rotation.y = Math.PI / 4;
  depTowerRoof.position.set(-10, 20.4, 0);
  // Mission colonnade arches facing Main St
  for (let i = -3; i <= 3; i++) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.2, 1.2), whiteStucco);
    col.position.set(i * 5, 2.6, 11.4);
    dep.add(col);
  }
  const depSign = new THREE.Mesh(
    new THREE.BoxGeometry(20, 2.8, 0.8),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('JOPLIN UNION DEPOT', '#9c5234', '#262321') }),
  );
  depSign.position.set(0, 8.6, 10.6);
  dep.add(depMain, depTower, depRoof, depTowerRoof, depSign);
  group.add(dep);

  // 4. CUNNINGHAM PARK & 2010 vs. 2026 SKYLINE (26th & Maiden Ln)
  // Framed cleanly east of the Maiden Ln fast-travel spawn so players look straight at
  // the Butterfly Memorial / Pavilion with Mercy (2026) or St. John's (2010) towering behind!
  const cunn = latLngToWorld(37.0642, -94.5252);
  if (era === '2026') {
    // Rebuilt Butterfly Memorial Plaza (seated cleanly north of 26th St on the park lawn)
    const plazaZ = cunn.z - 26;
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(14.5, 15.2, 0.36, 20),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 }),
    );
    plaza.position.set(cunn.x + 6, 0.18, plazaZ);
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 8.5, 0.42, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x3b6573, roughness: 0.14, clearcoat: 0.85, metalness: 0.35 }),
    );
    pool.position.set(cunn.x + 6, 0.24, plazaZ);
    // Brushed weathered teal-steel butterfly sculpture (no glowing neon!)
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x457c7d,
      metalness: 0.68,
      roughness: 0.34,
    });
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(7.5, 12, 0.6), wingMat);
    wingL.position.set(cunn.x + 2, 6.4, plazaZ); wingL.rotation.z = 0.36;
    const wingR = wingL.clone(); wingR.position.x = cunn.x + 10; wingR.rotation.z = -0.36;
    const memWall = new THREE.Mesh(new THREE.BoxGeometry(26, 3.6, 1.2), limestone);
    memWall.position.set(cunn.x + 6, 1.8, plazaZ - 16);
    group.add(plaza, pool, wingL, wingR, memWall);

    // Modern MERCY HOSPITAL glass tower rising straight behind the plaza skyline!
    const mercy = new THREE.Group();
    mercy.position.set(cunn.x + 92, 0, cunn.z + 18);
    const mBase = new THREE.Mesh(new THREE.BoxGeometry(36, 13, 52), whiteStucco);
    mBase.position.y = 6.5; mBase.castShadow = true;
    const mBaseBand = new THREE.Mesh(new THREE.BoxGeometry(36.8, 3.2, 48), glassBlue);
    mBaseBand.position.y = 7.5;
    const mTower = new THREE.Mesh(new THREE.BoxGeometry(26, 46, 38), glassBlue);
    mTower.position.y = 23; mTower.castShadow = true;
    // Horizontal window floor bands across the glass tower
    for (let fy = 18; fy <= 36; fy += 5.5) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(26.7, 0.9, 38.6), whiteStucco);
      band.position.y = fy;
      mercy.add(band);
    }
    const mSign = new THREE.Mesh(
      new THREE.BoxGeometry(26, 4.0, 0.8),
      new THREE.MeshBasicMaterial({ map: createNeonSignTexture('MERCY HOSPITAL', '#457b9d', '#1c2630') }),
    );
    mSign.position.set(-13.6, 41.5, 0);
    mSign.rotation.y = -Math.PI / 2;
    mercy.add(mBase, mBaseBand, mTower, mSign);
    group.add(mercy);
  } else {
    // 2010: Classic park pavilion (with grounded support columns!) + tall white St. John's Regional Medical Center tower!
    const pavZ = cunn.z - 26;
    const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(13, 5.5, 8), clayRoofMat);
    pavRoof.position.set(cunn.x + 6, 7.6, pavZ);
    pavRoof.castShadow = true;
    const pavBase = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 0.45, 8), limestone);
    pavBase.position.set(cunn.x + 6, 0.22, pavZ);
    pavBase.receiveShadow = true;
    group.add(pavRoof, pavBase);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 6), limestone);
      col.position.set(cunn.x + 6 + Math.cos(ang) * 9.4, 2.8, pavZ + Math.sin(ang) * 9.4);
      col.castShadow = true;
      group.add(col);
    }

    const stJohns = new THREE.Group();
    stJohns.position.set(cunn.x + 92, 0, cunn.z + 18);
    const sjTower = new THREE.Mesh(new THREE.BoxGeometry(26, 44, 42), whiteStucco);
    sjTower.position.y = 22; sjTower.castShadow = true;
    const sjWinMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.4 });
    for (let fy = 9; fy <= 33; fy += 5.5) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(26.6, 2.1, 38), sjWinMat);
      band.position.y = fy;
      stJohns.add(band);
    }
    const sjWing = new THREE.Mesh(new THREE.BoxGeometry(34, 18, 24), limestone);
    sjWing.position.set(14, 9, 14); sjWing.castShadow = true;
    const sjSign = new THREE.Mesh(
      new THREE.BoxGeometry(28, 4.0, 0.8),
      new THREE.MeshBasicMaterial({ map: createNeonSignTexture("ST. JOHN'S", '#9c823e', '#262420') }),
    );
    sjSign.position.set(-13.6, 39.5, 0);
    sjSign.rotation.y = -Math.PI / 2;
    stJohns.add(sjTower, sjWing, sjSign);
    group.add(stJohns);
  }

  // 5. GRAND FALLS (Shoal Creek) — stepped chert waterfall, cascading animated water, low-water bridge!
  const gf = latLngToWorld(37.0378, -94.5425);
  const waterfallTex = createWaterfallTexture();
  const fallsMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    roughness: 0.24,
    metalness: 0.14,
  });
  const poolMat = new THREE.MeshPhysicalMaterial({ color: 0x355c69, roughness: 0.14, clearcoat: 0.8, metalness: 0.25 });
  const ledge1 = new THREE.Mesh(new THREE.BoxGeometry(96, 3.6, 16), chertRock);
  ledge1.position.set(gf.x, 1.8, gf.z + 10);
  const ledge2 = new THREE.Mesh(new THREE.BoxGeometry(88, 6.2, 14), chertRock);
  ledge2.position.set(gf.x, 3.1, gf.z - 2);
  const cascade = new THREE.Mesh(new THREE.BoxGeometry(74, 6.2, 2.2), fallsMat);
  cascade.position.set(gf.x, 3.1, gf.z + 18);
  const foam = new THREE.Mesh(
    new THREE.BoxGeometry(78, 0.7, 10),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 }),
  );
  foam.position.set(gf.x, 0.35, gf.z + 22);
  const lowerPool = new THREE.Mesh(new THREE.BoxGeometry(126, 0.3, 46), poolMat);
  lowerPool.position.set(gf.x, 0.15, gf.z + 36);
  // Low-water concrete bridge crossing Shoal Creek
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(132, 0.85, 11),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 }),
  );
  bridge.position.set(gf.x, 0.9, gf.z + 48);
  group.add(ledge1, ledge2, cascade, foam, lowerPool, bridge);

  // 6. RANGELINE ROAD RETRO HIGHWAY PYLONS
  const rlX = latLngToWorld(37.0806, -94.4773).x;
  const r7 = muralPos.z;
  const pylonDefs: Array<{ z: number; xOff: number; label: string; color: string }> = [
    { z: r7 - 40, xOff: 18, label: 'RANGELINE RD', color: '#9c3c36' },
    { z: r7 + 220, xOff: -18, label: 'NORTHPARK MALL', color: '#3b6d75' },
    { z: r7 + 540, xOff: 18, label: 'I-44 EXIT 8', color: '#a88438' },
  ];
  for (const pd of pylonDefs) {
    const pPost = new THREE.Mesh(new THREE.BoxGeometry(1.5, 22, 1.5), steelDark);
    pPost.position.set(rlX + pd.xOff, 11, pd.z);
    const pBoard = new THREE.Mesh(
      new THREE.BoxGeometry(18, 4.8, 1.8),
      new THREE.MeshBasicMaterial({ map: createNeonSignTexture(pd.label, pd.color) }),
    );
    pBoard.position.set(rlX + pd.xOff, 20.5, pd.z);
    group.add(pPost, pBoard);
  }

  // 7. MSSU (Newman Rd) — brick clocktower + green-and-gold MSSU LIONS arch!
  const mssu = latLngToWorld(37.0947, -94.4586);
  const mg = new THREE.Group();
  mg.position.set(mssu.x, 0, mssu.z - 28);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(44, 15, 22), brickRed);
  hall.position.y = 7.5; hall.castShadow = true;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 30, 7.2), brickRed);
  tower.position.set(0, 15, 0); tower.castShadow = true;
  const clockTex = createClockFaceTexture();
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex });
  for (const [cx, cz, ry] of [
    [0, 3.7, 0],
    [0, -3.7, Math.PI],
    [3.7, 0, Math.PI / 2],
    [-3.7, 0, -Math.PI / 2],
  ] as const) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), clockMat);
    face.position.set(cx, 25, cz);
    face.rotation.y = ry;
    mg.add(face);
  }
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(5.8, 9, 4),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.35 }),
  );
  spire.rotation.y = Math.PI / 4;
  spire.position.y = 34.5;
  const archL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10, 1.4), new THREE.MeshStandardMaterial({ color: 0x15803d }));
  archL.position.set(-14, 5, 28);
  const archR = archL.clone(); archR.position.x = 14;
  const archTop = new THREE.Mesh(
    new THREE.BoxGeometry(30, 3.4, 1.2),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('MSSU LIONS', '#ffbe0b', '#14532d') }),
  );
  archTop.position.set(0, 10.6, 28);
  mg.add(hall, tower, spire, archL, archR, archTop);
  group.add(mg);

  // 8. Green OVERHEAD TRAFFIC-SIGNAL STREET SIGNS at major Joplin intersections!
  const sigGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const sigAmber = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const sigRed = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const os of overheadSigns) {
    const sg = new THREE.Group();
    if (os.axis === 'ew') {
      sg.position.set(os.x - 11.5, 0, os.z);
      sg.rotation.y = Math.PI / 2;
    } else {
      sg.position.set(os.x, 0, os.z - 11.5);
    }

    const span = os.roadWidth + 5.5;
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 9.6, 6), steelDark);
    poleL.position.set(-span * 0.5, 4.8, 0);
    const poleR = poleL.clone(); poleR.position.x = span * 0.5;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.36, 0.36), steelDark);
    beam.position.set(0, 9.2, 0);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 2.2, 0.3),
      new THREE.MeshBasicMaterial({ map: createOverheadStreetSignTexture(os.label) }),
    );
    blade.position.set(0, 9.6, 0);

    // Classic 3-light traffic signal head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.2, 0.7), steelDark);
    head.position.set(-4.5, 8.2, 0.3);
    const sR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sigRed);
    sR.position.set(-4.5, 8.85, 0.66);
    const sA = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sigAmber);
    sA.position.set(-4.5, 8.2, 0.66);
    const sG = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sigGreen);
    sG.position.set(-4.5, 7.55, 0.66);

    sg.add(poleL, poleR, beam, blade, head, sR, sA, sG);
    group.add(sg);
  }

  // 9. 2020 S HIGHVIEW AVE (37.06827, -94.48020) — lived-in 2007 ranch house & interactive cutaway!
  const highview = buildHighviewHouse();
  group.add(highview.group);

  return { group, waterfallTex, highview };
}
