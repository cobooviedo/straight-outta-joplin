import * as THREE from 'three';
import { createPlateTexture, createTieDyeClearcoatTexture } from './pbrTextures';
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

function clearcoatMat(color: number | string, rough = 0.22, metal = 0.15, map?: THREE.Texture): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map,
    metalness: metal,
    roughness: rough,
    clearcoat: 1.0,
    clearcoatRoughness: 0.14,
  });
}

function chromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xe8eef5,
    metalness: 0.92,
    roughness: 0.16,
  });
}

function makeWheel(radius: number, width: number, rimColor = 0xd4dae3): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 14),
    new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.88, metalness: 0.05 }),
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 10),
    new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.85, roughness: 0.22 }),
  );
  rim.rotation.z = Math.PI / 2;
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.04, radius * 0.9, radius * 0.16),
    new THREE.MeshStandardMaterial({ color: 0x222834, metalness: 0.6, roughness: 0.4 }),
  );
  g.add(tire, rim, spoke);
  return g;
}

export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const tieDye = createTieDyeClearcoatTexture();
  const plateTex = createPlateTexture('JPLN MO');
  const darkGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff5c2 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff1e56 });

  // ============== 1. WALK ==============
  const walkGroup = new THREE.Group();
  const wTorso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), clearcoatMat(0x2563eb, 0.55, 0.05));
  wTorso.position.y = 1.18;
  wTorso.castShadow = true;
  const wPack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.24), clearcoatMat(0xffbe0b, 0.45, 0.05));
  wPack.position.set(0, 1.2, 0.28);
  const wHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf4c29a, roughness: 0.65 }));
  wHead.position.y = 1.82;
  const wCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12), clearcoatMat(0xff006e, 0.35, 0.05));
  wCap.position.y = 1.98;
  const wLArm = new THREE.Group(); wLArm.position.set(-0.42, 1.44, 0);
  const wLArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
  wLArmMesh.position.set(0, -0.26, 0); wLArm.add(wLArmMesh);
  const wRArm = new THREE.Group(); wRArm.position.set(0.42, 1.44, 0);
  const wRArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
  wRArmMesh.position.set(0, -0.26, 0); wRArm.add(wRArmMesh);
  const wLLeg = new THREE.Group(); wLLeg.position.set(-0.18, 0.82, 0);
  const wLLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.21), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  wLLegMesh.position.set(0, -0.34, 0); wLLeg.add(wLLegMesh);
  const wRLeg = new THREE.Group(); wRLeg.position.set(0.18, 0.82, 0);
  const wRLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.21), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  wRLegMesh.position.set(0, -0.34, 0); wRLeg.add(wRLegMesh);
  walkGroup.add(wTorso, wPack, wHead, wCap, wLArm, wRArm, wLLeg, wRLeg);

  // ============== 2. KICK SCOOTER ==============
  const scooterGroup = new THREE.Group();
  const scDeck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 1.3), clearcoatMat(0xffbe0b, 0.2, 0.2));
  scDeck.position.y = 0.24; scDeck.castShadow = true;
  const scStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.05, 8), chromeMat());
  scStem.position.set(0, 0.76, -0.54);
  const scBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8), clearcoatMat(0x00bbf9));
  scBar.rotation.z = Math.PI / 2; scBar.position.set(0, 1.28, -0.54);
  const scWheelF = makeWheel(0.18, 0.1); scWheelF.position.set(0, 0.18, -0.56);
  const scWheelR = makeWheel(0.18, 0.1); scWheelR.position.set(0, 0.18, 0.56);
  const scBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), clearcoatMat(0x00bbf9, 0.4, 0.08));
  scBody.position.set(0, 1.28, 0.1); scBody.castShadow = true;
  const scHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf4c29a }));
  scHead.position.set(0, 1.88, 0.06);
  const scHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), clearcoatMat(0xffbe0b));
  scHelmet.position.set(0, 1.9, 0.06);
  const scKickLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  scKickLeg.position.set(0.24, 0.6, 0.34);
  scooterGroup.add(scDeck, scStem, scBar, scWheelF, scWheelR, scBody, scHead, scHelmet, scKickLeg);

  // ============== 3. CRUISER BIKE ==============
  const bikeGroup = new THREE.Group();
  const bkWheelF = makeWheel(0.42, 0.12); bkWheelF.position.set(0, 0.42, -0.88);
  const bkWheelR = makeWheel(0.42, 0.12); bkWheelR.position.set(0, 0.42, 0.82);
  const bkFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 1.48), clearcoatMat(0xff006e, 0.18, 0.25));
  bkFrame.position.set(0, 0.72, -0.02); bkFrame.castShadow = true;
  const bkFork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8), chromeMat());
  bkFork.position.set(0, 0.9, -0.72);
  const bkBars = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.98, 8), chromeMat());
  bkBars.rotation.z = Math.PI / 2; bkBars.position.set(0, 1.28, -0.68);
  const bkLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), headlightMat);
  bkLight.position.set(0, 1.05, -0.88);
  const bkRider = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.36), clearcoatMat(0xffbe0b, 0.35, 0.05));
  bkRider.position.set(0, 1.44, 0.18); bkRider.castShadow = true;
  const bkHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), clearcoatMat(0xff006e));
  bkHelmet.position.set(0, 2.02, 0.1);
  bikeGroup.add(bkWheelF, bkWheelR, bkFrame, bkFork, bkBars, bkLight, bkRider, bkHelmet);

  // ============== 4. HERO CLEARCOAT ROCKET SHIP CARGO HIPPY VAN ==============
  const vanGroup = new THREE.Group();
  const vanBodyMat = clearcoatMat(0xffffff, 0.18, 0.12, tieDye);
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.05, 5.1), vanBodyMat);
  lowerHull.position.set(0, 1.0, 0); lowerHull.castShadow = true; lowerHull.receiveShadow = true;
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.95, 4.35), vanBodyMat);
  upperHull.position.set(0, 1.94, 0.24); upperHull.castShadow = true;

  // Glossy dark recessed windshields (front + split rear cargo doors!)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.64, 0.14), darkGlass);
  frontGlass.position.set(0, 1.92, -1.92);
  const rearGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.6, 0.12), darkGlass);
  rearGlassL.position.set(-0.54, 1.92, 2.41);
  const rearGlassR = rearGlassL.clone();
  rearGlassR.position.x = 0.54;

  // Chrome wrap bumpers + glowing JPLN MO license plate
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.26, 0.34), chromeMat());
  bumperF.position.set(0, 0.52, -2.56);
  const bumperR = bumperF.clone();
  bumperR.position.z = 2.56;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.28),
    new THREE.MeshBasicMaterial({ map: plateTex }),
  );
  plate.position.set(0, 0.52, 2.74);

  // Glowing blooming headlights & taillights
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.12), headlightMat);
  hlL.position.set(-0.82, 0.96, -2.56);
  const hlR = hlL.clone(); hlR.position.x = 0.82;
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.54, 0.12), taillightMat);
  tlL.position.set(-0.96, 1.04, 2.56);
  const tlR = tlL.clone(); tlR.position.x = 0.96;

  // Real dynamic headlight SpotLight shining across wet Joplin asphalt!
  const beamLight = new THREE.SpotLight(0xffe9b5, 42, 55, Math.PI / 5.2, 0.55, 1.3);
  beamLight.position.set(0, 1.15, -2.4);
  const beamTarget = new THREE.Object3D();
  beamTarget.position.set(0, 0.1, -24);
  vanGroup.add(beamLight, beamTarget);
  beamLight.target = beamTarget;

  // Subtle red rear glow (no hot glare dot on peace-sign door!)
  const tailGlow = new THREE.PointLight(0xff1e56, 2.0, 7, 1.8);
  tailGlow.position.set(0, 0.9, 4.2);
  vanGroup.add(tailGlow);

  // 4 alloy spinning wheels (front pair also steers!)
  const vanWheelFL = makeWheel(0.48, 0.34); vanWheelFL.position.set(-1.2, 0.48, -1.55);
  const vanWheelFR = makeWheel(0.48, 0.34); vanWheelFR.position.set(1.2, 0.48, -1.55);
  const vanWheelRL = makeWheel(0.48, 0.34); vanWheelRL.position.set(-1.2, 0.48, 1.55);
  const vanWheelRR = makeWheel(0.48, 0.34); vanWheelRR.position.set(1.2, 0.48, 1.55);
  const vanWheels = [vanWheelFL, vanWheelFR, vanWheelRL, vanWheelRR];

  // GIANT METALLIC SILVER ROOF-MOUNTED ROCKET + TWIN PLASMA THRUSTERS!
  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 2.6), chromeMat());
  roofRack.position.set(0, 2.46, 0.5);

  const rocket = new THREE.Group();
  rocket.position.set(0, 2.95, -0.2);
  const metalSilver = new THREE.MeshPhysicalMaterial({
    color: 0xe6ecf2,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const finMat = clearcoatMat(0xff006e, 0.2, 0.2);

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 3.6, 16), metalSilver);
  fuselage.rotation.x = Math.PI / 2; fuselage.castShadow = true;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.65, 16), finMat);
  nose.rotation.x = -Math.PI / 2; nose.position.z = -2.6;

  // Twin side pods + swept delta fins
  const podL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.4, 12), metalSilver);
  podL.rotation.x = Math.PI / 2; podL.position.set(-0.56, -0.05, 0.6);
  const podR = podL.clone(); podR.position.x = 0.56;

  const finL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 1.15), finMat);
  finL.position.set(-0.78, -0.08, 1.45); finL.rotation.z = 0.28;
  const finR = finL.clone(); finR.position.x = 0.78; finR.rotation.z = -0.28;
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 1.15), finMat);
  finTop.position.set(0, 0.62, 1.45);

  // Blooming plasma rocket exhaust flames (visible on Shift boost!)
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 3.6, 12),
    new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.9 }),
  );
  flameOuter.rotation.x = Math.PI / 2; flameOuter.position.z = 3.6;
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 2.5, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.96 }),
  );
  flameCore.rotation.x = Math.PI / 2; flameCore.position.z = 3.1;
  const flameTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  flameTip.position.z = 1.95;

  const boostLight = new THREE.PointLight(0xff7a1a, 0, 14, 1.8);
  boostLight.position.set(0, 0.2, 4.4);

  flameOuter.visible = false;
  flameCore.visible = false;
  flameTip.visible = false;

  rocket.add(fuselage, nose, podL, podR, finL, finR, finTop, flameOuter, flameCore, flameTip, boostLight);
  vanGroup.add(
    lowerHull, upperHull, frontGlass, rearGlassL, rearGlassR,
    bumperF, bumperR, plate, hlL, hlR, tlL, tlR,
    roofRack, rocket, ...vanWheels,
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

    // Live suspension rig: body roll on turns, nose dive on braking, squat on acceleration/boost!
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
      boostLight.intensity = isBoosting ? 6.5 + Math.sin(performance.now() * 0.06) * 2.5 : 0;

      if (isBoosting) {
        const flick = 0.84 + Math.sin(performance.now() * 0.06) * 0.34;
        flameOuter.scale.set(0.9 + flick * 0.2, flick * 1.4, 0.9 + flick * 0.2);
        flameCore.scale.set(1, 0.85 + flick * 0.45, 1);
      }
      // Taillight brighter when braking
      taillightMat.color.setHex(accelInput < -0.1 ? 0xff4d6d : 0xd90429);
    }
  };

  return { root, bodyPivot, setMode, update };
}

/**
 * Factory for crisp clearcoat AI traffic sedans/muscle cars cruising Joplin roads.
 */
export function createAiTrafficCar(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.72, 4.15),
    clearcoatMat(colorHex, 0.2, 0.25),
  );
  body.position.y = 0.68;
  body.castShadow = true;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.6, 2.0),
    new THREE.MeshPhysicalMaterial({ color: 0x101827, roughness: 0.1, clearcoat: 1.0 }),
  );
  cabin.position.set(0, 1.28, 0.18);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
  hlL.position.set(-0.62, 0.72, -2.09);
  const hlR = hlL.clone(); hlR.position.x = 0.62;

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xff1e56 }));
  tlL.position.set(-0.6, 0.72, 2.09);
  const tlR = tlL.clone(); tlR.position.x = 0.6;

  const wPositions: Array<[number, number]> = [[-0.95, -1.25], [0.95, -1.25], [-0.95, 1.25], [0.95, 1.25]];
  for (const [wx, wz] of wPositions) {
    const w = makeWheel(0.36, 0.24, 0x94a3b8);
    w.position.set(wx, 0.36, wz);
    g.add(w);
  }
  g.add(body, cabin, hlL, hlR, tlL, tlR);
  return g;
}

/**
 * Compact articulated sidewalk pedestrian strolling along Main St, 7th St, and parks.
 */
export function createPedestrian(shirtHex: number, pantsHex: number): { group: THREE.Group; legL: THREE.Mesh; legR: THREE.Mesh } {
  const group = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.64, 0.28), new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.7 }));
  torso.position.y = 1.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe6b891, roughness: 0.7 }));
  head.position.y = 1.66;
  const legMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.85 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.18), legMat);
  legL.position.set(-0.13, 0.42, 0);
  const legR = legL.clone();
  legR.position.x = 0.13;
  group.add(torso, head, legL, legR);
  return { group, legL, legR };
}
