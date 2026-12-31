import * as THREE from 'three';
import { createPlateTexture, createTieDyeClearcoatTexture, createTireTreadTexture } from './pbrTextures';
import type { TraversalModeId } from './types';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  setMode: (mode: TraversalModeId) => void;
  update: (
    dtSec: number,
    forwardSpeed: number,
    steerInput: number,
    accelInput: number,
    isBoosting: boolean,
    isDrifting: boolean,
    isAirborne: boolean,
  ) => void;
}

const sharedTireTread = createTireTreadTexture();

function carPaintMat(
  color: number | string,
  rough = 0.36,
  metal = 0.18,
  clearcoat = 0.58,
  clearcoatRough = 0.32,
  map?: THREE.Texture,
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map,
    metalness: metal,
    roughness: rough,
    clearcoat,
    clearcoatRoughness: clearcoatRough,
  });
}

function weatheredChromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    metalness: 0.72,
    roughness: 0.44,
  });
}

function makeWheel(radius: number, width: number, rimColor = 0x8b9096): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    new THREE.MeshStandardMaterial({
      color: 0x26282c,
      map: sharedTireTread,
      roughness: 0.94,
      metalness: 0.03,
    }),
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.02, 10),
    new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.65, roughness: 0.38 }),
  );
  rim.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.05, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c524a, metalness: 0.55, roughness: 0.5 }),
  );
  hub.rotation.z = Math.PI / 2;
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.03, radius * 0.86, radius * 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.5, roughness: 0.55 }),
  );
  g.add(tire, rim, hub, spoke);
  return g;
}

export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const tieDye = createTieDyeClearcoatTexture();
  const plateTex = createPlateTexture('JPLN MO');
  const darkGlass = new THREE.MeshPhysicalMaterial({
    color: 0x161f28,
    metalness: 0.18,
    roughness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x7a1a1f,
    emissive: 0xaa1c1c,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.1,
  });
  const bumperTrimMat = new THREE.MeshStandardMaterial({ color: 0x5d4c40, roughness: 0.72, metalness: 0.45 });

  // ============== 1. WALK ==============
  const walkGroup = new THREE.Group();
  const wTorso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), carPaintMat(0x2f486b, 0.78, 0.02, 0.0, 1.0));
  wTorso.position.y = 1.18;
  wTorso.castShadow = true;
  const wPack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.24), carPaintMat(0x8a6d3b, 0.85, 0.02, 0.0, 1.0));
  wPack.position.set(0, 1.2, 0.28);
  const wHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.72 }));
  wHead.position.y = 1.82;
  const wCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12), carPaintMat(0x7c3230, 0.76, 0.02, 0.0, 1.0));
  wCap.position.y = 1.98;
  const wLArm = new THREE.Group(); wLArm.position.set(-0.42, 1.44, 0);
  const wLArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), new THREE.MeshStandardMaterial({ color: 0x2f486b, roughness: 0.82 }));
  wLArmMesh.position.set(0, -0.26, 0); wLArm.add(wLArmMesh);
  const wRArm = new THREE.Group(); wRArm.position.set(0.42, 1.44, 0);
  const wRArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), new THREE.MeshStandardMaterial({ color: 0x2f486b, roughness: 0.82 }));
  wRArmMesh.position.set(0, -0.26, 0); wRArm.add(wRArmMesh);
  const wLLeg = new THREE.Group(); wLLeg.position.set(-0.18, 0.82, 0);
  const wLLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.21), new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.88 }));
  wLLegMesh.position.set(0, -0.34, 0); wLLeg.add(wLLegMesh);
  const wRLeg = new THREE.Group(); wRLeg.position.set(0.18, 0.82, 0);
  const wRLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.21), new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.88 }));
  wRLegMesh.position.set(0, -0.34, 0); wRLeg.add(wRLegMesh);
  walkGroup.add(wTorso, wPack, wHead, wCap, wLArm, wRArm, wLLeg, wRLeg);

  // ============== 2. KICK SCOOTER ==============
  const scooterGroup = new THREE.Group();
  const scDeck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 1.3), carPaintMat(0x8c7338, 0.48, 0.22, 0.35, 0.4));
  scDeck.position.y = 0.24; scDeck.castShadow = true;
  const scStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.05, 8), weatheredChromeMat());
  scStem.position.set(0, 0.76, -0.54);
  const scBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8), carPaintMat(0x3a647a, 0.45, 0.2, 0.35, 0.4));
  scBar.rotation.z = Math.PI / 2; scBar.position.set(0, 1.28, -0.54);
  const scWheelF = makeWheel(0.18, 0.1); scWheelF.position.set(0, 0.18, -0.56);
  const scWheelR = makeWheel(0.18, 0.1); scWheelR.position.set(0, 0.18, 0.56);
  const scBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), carPaintMat(0x3e5963, 0.78, 0.02, 0.0, 1.0));
  scBody.position.set(0, 1.28, 0.1); scBody.castShadow = true;
  const scHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.72 }));
  scHead.position.set(0, 1.88, 0.06);
  const scHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), carPaintMat(0xa3853b, 0.45, 0.12, 0.4, 0.35));
  scHelmet.position.set(0, 1.9, 0.06);
  const scKickLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.88 }));
  scKickLeg.position.set(0.24, 0.6, 0.34);
  scooterGroup.add(scDeck, scStem, scBar, scWheelF, scWheelR, scBody, scHead, scHelmet, scKickLeg);

  // ============== 3. CRUISER BIKE ==============
  const bikeGroup = new THREE.Group();
  const bkWheelF = makeWheel(0.42, 0.12); bkWheelF.position.set(0, 0.42, -0.88);
  const bkWheelR = makeWheel(0.42, 0.12); bkWheelR.position.set(0, 0.42, 0.82);
  const bkFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 1.48), carPaintMat(0x7c3230, 0.38, 0.25, 0.45, 0.32));
  bkFrame.position.set(0, 0.72, -0.02); bkFrame.castShadow = true;
  const bkFork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8), weatheredChromeMat());
  bkFork.position.set(0, 0.9, -0.72);
  const bkBars = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.98, 8), weatheredChromeMat());
  bkBars.rotation.z = Math.PI / 2; bkBars.position.set(0, 1.28, -0.68);
  const bkLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headlightMat);
  bkLight.position.set(0, 1.05, -0.88);
  const bkRider = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.36), carPaintMat(0x8a6d3b, 0.75, 0.02, 0.0, 1.0));
  bkRider.position.set(0, 1.44, 0.18); bkRider.castShadow = true;
  const bkHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), carPaintMat(0x63322c, 0.42, 0.15, 0.4, 0.35));
  bkHelmet.position.set(0, 2.02, 0.1);
  bikeGroup.add(bkWheelF, bkWheelR, bkFrame, bkFork, bkBars, bkLight, bkRider, bkHelmet);

  // ============== 4. WEATHERED 1970s ROCKET SHIP CARGO HIPPY VAN ==============
  const vanGroup = new THREE.Group();
  // Dusty faded tie-dye paint with worn clearcoat
  const vanBodyMat = carPaintMat(0xdcd8ce, 0.54, 0.12, 0.34, 0.44, tieDye);
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.05, 5.1), vanBodyMat);
  lowerHull.position.set(0, 1.0, 0); lowerHull.castShadow = true; lowerHull.receiveShadow = true;
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.95, 4.35), vanBodyMat);
  upperHull.position.set(0, 1.94, 0.24); upperHull.castShadow = true;

  // Recessed rusted lower rocker panel trim along sides
  const rockerL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 4.9), bumperTrimMat);
  rockerL.position.set(-1.22, 0.58, 0);
  const rockerR = rockerL.clone(); rockerR.position.x = 1.22;

  // Dark tinted recessed windshields (front + split rear cargo doors)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.64, 0.14), darkGlass);
  frontGlass.position.set(0, 1.92, -1.92);
  const rearGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.6, 0.12), darkGlass);
  rearGlassL.position.set(-0.54, 1.92, 2.41);
  const rearGlassR = rearGlassL.clone();
  rearGlassR.position.x = 0.54;

  // Scuffed brushed-steel bumpers + dusty JPLN MO license plate
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.26, 0.34), weatheredChromeMat());
  bumperF.position.set(0, 0.52, -2.56);
  const bumperR = bumperF.clone();
  bumperR.position.z = 2.56;
  const rustStripR = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.36), bumperTrimMat);
  rustStripR.position.set(0, 0.42, 2.56);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.28),
    new THREE.MeshBasicMaterial({ map: plateTex }),
  );
  plate.position.set(0, 0.52, 2.74);

  // Realistic recessed taillights & warm halogen headlights
  const hlBezelMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.7, metalness: 0.6 });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.12), headlightMat);
  hlL.position.set(-0.82, 0.96, -2.56);
  const hlR = hlL.clone(); hlR.position.x = 0.82;
  const tlBezL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.1), hlBezelMat);
  tlBezL.position.set(-0.96, 1.04, 2.54);
  const tlBezR = tlBezL.clone(); tlBezR.position.x = 0.96;
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.5, 0.12), taillightMat);
  tlL.position.set(-0.96, 1.04, 2.56);
  const tlR = tlL.clone(); tlR.position.x = 0.96;

  // Dynamic halogen headlight SpotLight
  const beamLight = new THREE.SpotLight(0xffe6bd, 34, 52, Math.PI / 5.2, 0.6, 1.4);
  beamLight.position.set(0, 1.15, -2.4);
  const beamTarget = new THREE.Object3D();
  beamTarget.position.set(0, 0.1, -24);
  vanGroup.add(beamLight, beamTarget);
  beamLight.target = beamTarget;

  // Subtle red rear brake reflection glow
  const tailGlow = new THREE.PointLight(0xb91c1c, 1.2, 6, 2.0);
  tailGlow.position.set(0, 0.9, 4.1);
  vanGroup.add(tailGlow);

  // 4 grooved rubber wheels with dusty steel rims
  const vanWheelFL = makeWheel(0.48, 0.34); vanWheelFL.position.set(-1.2, 0.48, -1.55);
  const vanWheelFR = makeWheel(0.48, 0.34); vanWheelFR.position.set(1.2, 0.48, -1.55);
  const vanWheelRL = makeWheel(0.48, 0.34); vanWheelRL.position.set(-1.2, 0.48, 1.55);
  const vanWheelRR = makeWheel(0.48, 0.34); vanWheelRR.position.set(1.2, 0.48, 1.55);
  const vanWheels = [vanWheelFL, vanWheelFR, vanWheelRL, vanWheelRR];

  // BRUSHED-STEEL / SCORCHED-METAL ROOF ROCKET strapped to welded utility rack!
  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 2.6), weatheredChromeMat());
  roofRack.position.set(0, 2.46, 0.5);
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x3b352d, roughness: 0.9, metalness: 0.3 });
  const strapF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.12), strapMat);
  strapF.position.set(0, 2.68, -0.4);
  const strapR = strapF.clone(); strapR.position.z = 1.0;

  const rocket = new THREE.Group();
  rocket.position.set(0, 2.95, -0.2);
  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0x8e9399,
    metalness: 0.82,
    roughness: 0.42,
  });
  const scorchedMetal = new THREE.MeshStandardMaterial({
    color: 0x36322f,
    metalness: 0.65,
    roughness: 0.72,
  });
  const rustRedFin = carPaintMat(0x8c352a, 0.52, 0.28, 0.22, 0.55);

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 3.6, 16), brushedSteel);
  fuselage.rotation.x = Math.PI / 2; fuselage.castShadow = true;
  // Scorched soot-stained rear combustion bell + dark recessed nozzle throats
  const rearBell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.9, 16), scorchedMetal);
  rearBell.rotation.x = Math.PI / 2; rearBell.position.z = 1.55;
  const nozzleThroatMat = new THREE.MeshBasicMaterial({ color: 0x161412 });
  const mainThroat = new THREE.Mesh(new THREE.CircleGeometry(0.36, 14), nozzleThroatMat);
  mainThroat.position.z = 2.01;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.65, 16), rustRedFin);
  nose.rotation.x = -Math.PI / 2; nose.position.z = -2.6;

  // Twin side booster pods + swept fins
  const podL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.4, 12), brushedSteel);
  podL.rotation.x = Math.PI / 2; podL.position.set(-0.56, -0.05, 0.6);
  const podR = podL.clone(); podR.position.x = 0.56;
  const podNozL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.45, 12), scorchedMetal);
  podNozL.rotation.x = Math.PI / 2; podNozL.position.set(-0.56, -0.05, 1.85);
  const podNozR = podNozL.clone(); podNozR.position.x = 0.56;
  const podThroatL = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), nozzleThroatMat);
  podThroatL.position.set(-0.56, -0.05, 2.09);
  const podThroatR = podThroatL.clone(); podThroatR.position.x = 0.56;

  const finL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 1.15), rustRedFin);
  finL.position.set(-0.78, -0.08, 1.45); finL.rotation.z = 0.28;
  const finR = finL.clone(); finR.position.x = 0.78; finR.rotation.z = -0.28;
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 1.15), rustRedFin);
  finTop.position.set(0, 0.62, 1.45);

  // Hot realistic combustion exhaust flames (amber outer -> white-hot inner core)
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.52, 3.2, 12),
    new THREE.MeshBasicMaterial({ color: 0xe6721e, transparent: true, opacity: 0.78 }),
  );
  flameOuter.rotation.x = Math.PI / 2; flameOuter.position.z = 3.4;
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 2.1, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.92 }),
  );
  flameCore.rotation.x = Math.PI / 2; flameCore.position.z = 2.85;
  const flameTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff9e6 }),
  );
  flameTip.position.z = 2.02;

  const boostLight = new THREE.PointLight(0xff8c32, 0, 14, 1.8);
  boostLight.position.set(0, 0.2, 4.4);

  flameOuter.visible = false;
  flameCore.visible = false;
  flameTip.visible = false;

  rocket.add(fuselage, rearBell, mainThroat, nose, podL, podR, podNozL, podNozR, podThroatL, podThroatR, finL, finR, finTop, flameOuter, flameCore, flameTip, boostLight);
  vanGroup.add(
    lowerHull, upperHull, rockerL, rockerR, frontGlass, rearGlassL, rearGlassR,
    bumperF, bumperR, rustStripR, plate, hlL, hlR, tlBezL, tlBezR, tlL, tlR,
    roofRack, strapF, strapR, rocket, ...vanWheels,
  );

  bodyPivot.add(walkGroup, scooterGroup, bikeGroup, vanGroup);

  let mode: TraversalModeId = 'van';
  let phase = 0;
  let roll = 0;
  let pitch = 0;

  const setMode = (next: TraversalModeId): void => {
    mode = next;
    walkGroup.visible = next === 'walk';
    scooterGroup.visible = next === 'scooter';
    bikeGroup.visible = next === 'bike';
    vanGroup.visible = next === 'van';
  };
  setMode('van');

  const update = (
    dtSec: number,
    forwardSpeed: number,
    steerInput: number,
    accelInput: number,
    isBoosting: boolean,
    isDrifting: boolean,
    isAirborne: boolean,
  ): void => {
    const absS = Math.abs(forwardSpeed);
    phase += dtSec * (2.6 + absS * 1.45);

    const targetRoll =
      mode === 'van'
        ? -steerInput * (isDrifting ? 0.14 : 0.08) * Math.min(1, absS / 14)
        : -steerInput * (mode === 'bike' ? 0.28 : 0.18) * Math.min(1, absS / 9);
    const targetPitch =
      mode === 'van'
        ? isBoosting
          ? -0.075
          : accelInput > 0.1
            ? -0.032
            : accelInput < -0.1
              ? 0.055
              : 0
        : 0;

    roll += (targetRoll - roll) * Math.min(1, dtSec * 10);
    pitch += (targetPitch - pitch) * Math.min(1, dtSec * 9);
    bodyPivot.rotation.z = roll;
    bodyPivot.rotation.x = pitch;

    if (mode === 'walk') {
      const swing = absS > 0.3 && !isAirborne ? Math.sin(phase * 1.5) * 0.72 : 0;
      wLArm.rotation.x = -swing; wRArm.rotation.x = swing;
      wLLeg.rotation.x = swing; wRLeg.rotation.x = -swing;
      walkGroup.position.y = absS > 0.3 && !isAirborne ? Math.abs(Math.sin(phase * 1.5)) * 0.08 : 0;
    } else if (mode === 'scooter') {
      scWheelF.rotation.x -= forwardSpeed * dtSec * 3.8;
      scWheelR.rotation.x -= forwardSpeed * dtSec * 3.8;
      scKickLeg.rotation.x = absS > 0.8 && !isAirborne ? Math.sin(phase * 1.2) * 0.55 : 0;
    } else if (mode === 'bike') {
      bkWheelF.rotation.x -= forwardSpeed * dtSec * 2.5;
      bkWheelR.rotation.x -= forwardSpeed * dtSec * 2.5;
    } else {
      for (const w of vanWheels) w.rotation.x -= forwardSpeed * dtSec * 2.1;
      vanWheelFL.rotation.y = -steerInput * 0.38;
      vanWheelFR.rotation.y = -steerInput * 0.38;

      flameOuter.visible = isBoosting;
      flameCore.visible = isBoosting;
      flameTip.visible = isBoosting;
      boostLight.intensity = isBoosting ? 5.2 + Math.sin(performance.now() * 0.06) * 2.2 : 0;

      if (isBoosting) {
        const flick = 0.84 + Math.sin(performance.now() * 0.06) * 0.32;
        flameOuter.scale.set(0.9 + flick * 0.2, flick * 1.35, 0.9 + flick * 0.2);
        flameCore.scale.set(1, 0.85 + flick * 0.4, 1);
      }
      // Realistic brake light brightening
      taillightMat.emissiveIntensity = accelInput < -0.1 ? 2.4 : 0.65;
    }
  };

  return { root, bodyPivot, setMode, update };
}

/**
 * Factory for grounded Midwest AI traffic sedans/pickups.
 */
export function createAiTrafficCar(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.72, 4.15),
    carPaintMat(colorHex, 0.42, 0.22, 0.5, 0.36),
  );
  body.position.y = 0.68;
  body.castShadow = true;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.6, 2.0),
    new THREE.MeshPhysicalMaterial({ color: 0x161f28, roughness: 0.14, clearcoat: 0.85 }),
  );
  cabin.position.set(0, 1.28, 0.18);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xfff0cc }));
  hlL.position.set(-0.62, 0.72, -2.09);
  const hlR = hlL.clone(); hlR.position.x = 0.62;

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xc2272d }));
  tlL.position.set(-0.6, 0.72, 2.09);
  const tlR = tlL.clone(); tlR.position.x = 0.6;

  const wPositions: Array<[number, number]> = [[-0.95, -1.25], [0.95, -1.25], [-0.95, 1.25], [0.95, 1.25]];
  for (const [wx, wz] of wPositions) {
    const w = makeWheel(0.36, 0.24, 0x7c8187);
    w.position.set(wx, 0.36, wz);
    g.add(w);
  }
  g.add(body, cabin, hlL, hlR, tlL, tlR);
  return g;
}

export function createPedestrian(shirtHex: number, pantsHex: number): { group: THREE.Group; legL: THREE.Mesh; legR: THREE.Mesh } {
  const group = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.64, 0.28), new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.82 }));
  torso.position.y = 1.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), new THREE.MeshStandardMaterial({ color: 0xd4a680, roughness: 0.78 }));
  head.position.y = 1.66;
  const legMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.9 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.18), legMat);
  legL.position.set(-0.13, 0.42, 0);
  const legR = legL.clone();
  legR.position.x = 0.13;
  group.add(torso, head, legL, legR);
  return { group, legL, legR };
}
