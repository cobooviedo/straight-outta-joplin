import * as THREE from 'three';
import { createPlateTexture, createTieDyeClearcoatTexture, createTireTreadTexture } from './pbrTextures';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  update: (
    dtSec: number,
    forwardSpeed: number,
    steerInput: number,
    accelInput: number,
    isBoosting: boolean,
    isDrifting: boolean,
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

/**
 * Weathered 1970s Rocket Ship Cargo Hippy Van — sole playable vehicle.
 * Features faded dusty tie-dye paint, rusted rocker trim, scuffed steel bumpers,
 * grooved rubber tires, recessed glass taillights, and a brushed-steel/scorched-metal
 * roof rocket with recessed nozzle throats and amber/white combustion flames.
 */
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

  const vanGroup = new THREE.Group();
  const vanBodyMat = carPaintMat(0xdcd8ce, 0.54, 0.12, 0.34, 0.44, tieDye);
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.05, 5.1), vanBodyMat);
  lowerHull.position.set(0, 1.0, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.95, 4.35), vanBodyMat);
  upperHull.position.set(0, 1.94, 0.24);
  upperHull.castShadow = true;

  const rockerL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 4.9), bumperTrimMat);
  rockerL.position.set(-1.22, 0.58, 0);
  const rockerR = rockerL.clone();
  rockerR.position.x = 1.22;

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.64, 0.14), darkGlass);
  frontGlass.position.set(0, 1.92, -1.92);
  const rearGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.6, 0.12), darkGlass);
  rearGlassL.position.set(-0.54, 1.92, 2.41);
  const rearGlassR = rearGlassL.clone();
  rearGlassR.position.x = 0.54;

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

  const hlBezelMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.7, metalness: 0.6 });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.12), headlightMat);
  hlL.position.set(-0.82, 0.96, -2.56);
  const hlR = hlL.clone();
  hlR.position.x = 0.82;
  const tlBezL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.1), hlBezelMat);
  tlBezL.position.set(-0.96, 1.04, 2.54);
  const tlBezR = tlBezL.clone();
  tlBezR.position.x = 0.96;
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.5, 0.12), taillightMat);
  tlL.position.set(-0.96, 1.04, 2.56);
  const tlR = tlL.clone();
  tlR.position.x = 0.96;

  const beamLight = new THREE.SpotLight(0xffe6bd, 34, 52, Math.PI / 5.2, 0.6, 1.4);
  beamLight.position.set(0, 1.15, -2.4);
  const beamTarget = new THREE.Object3D();
  beamTarget.position.set(0, 0.1, -24);
  vanGroup.add(beamLight, beamTarget);
  beamLight.target = beamTarget;

  const tailGlow = new THREE.PointLight(0xb91c1c, 1.2, 6, 2.0);
  tailGlow.position.set(0, 0.9, 4.1);
  vanGroup.add(tailGlow);

  const vanWheelFL = makeWheel(0.48, 0.34);
  vanWheelFL.position.set(-1.2, 0.48, -1.55);
  const vanWheelFR = makeWheel(0.48, 0.34);
  vanWheelFR.position.set(1.2, 0.48, -1.55);
  const vanWheelRL = makeWheel(0.48, 0.34);
  vanWheelRL.position.set(-1.2, 0.48, 1.55);
  const vanWheelRR = makeWheel(0.48, 0.34);
  vanWheelRR.position.set(1.2, 0.48, 1.55);
  const vanWheels = [vanWheelFL, vanWheelFR, vanWheelRL, vanWheelRR];

  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 2.6), weatheredChromeMat());
  roofRack.position.set(0, 2.46, 0.5);
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x3b352d, roughness: 0.9, metalness: 0.3 });
  const strapF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.12), strapMat);
  strapF.position.set(0, 2.68, -0.4);
  const strapR = strapF.clone();
  strapR.position.z = 1.0;

  const rocket = new THREE.Group();
  rocket.position.set(0, 2.95, -0.2);
  const brushedSteel = new THREE.MeshStandardMaterial({ color: 0x8e9399, metalness: 0.82, roughness: 0.42 });
  const scorchedMetal = new THREE.MeshStandardMaterial({ color: 0x36322f, metalness: 0.65, roughness: 0.72 });
  const rustRedFin = carPaintMat(0x8c352a, 0.52, 0.28, 0.22, 0.55);
  const nozzleThroatMat = new THREE.MeshBasicMaterial({ color: 0x161412 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 3.6, 16), brushedSteel);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  const rearBell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.9, 16), scorchedMetal);
  rearBell.rotation.x = Math.PI / 2;
  rearBell.position.z = 1.55;
  const mainThroat = new THREE.Mesh(new THREE.CircleGeometry(0.36, 14), nozzleThroatMat);
  mainThroat.position.z = 2.01;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.65, 16), rustRedFin);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.6;

  const podL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.4, 12), brushedSteel);
  podL.rotation.x = Math.PI / 2;
  podL.position.set(-0.56, -0.05, 0.6);
  const podR = podL.clone();
  podR.position.x = 0.56;
  const podNozL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.45, 12), scorchedMetal);
  podNozL.rotation.x = Math.PI / 2;
  podNozL.position.set(-0.56, -0.05, 1.85);
  const podNozR = podNozL.clone();
  podNozR.position.x = 0.56;
  const podThroatL = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), nozzleThroatMat);
  podThroatL.position.set(-0.56, -0.05, 2.09);
  const podThroatR = podThroatL.clone();
  podThroatR.position.x = 0.56;

  const finL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 1.15), rustRedFin);
  finL.position.set(-0.78, -0.08, 1.45);
  finL.rotation.z = 0.28;
  const finR = finL.clone();
  finR.position.x = 0.78;
  finR.rotation.z = -0.28;
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 1.15), rustRedFin);
  finTop.position.set(0, 0.62, 1.45);

  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.52, 3.2, 12),
    new THREE.MeshBasicMaterial({ color: 0xe6721e, transparent: true, opacity: 0.78 }),
  );
  flameOuter.rotation.x = Math.PI / 2;
  flameOuter.position.z = 3.4;
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 2.1, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.92 }),
  );
  flameCore.rotation.x = Math.PI / 2;
  flameCore.position.z = 2.85;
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

  rocket.add(
    fuselage, rearBell, mainThroat, nose, podL, podR, podNozL, podNozR,
    podThroatL, podThroatR, finL, finR, finTop, flameOuter, flameCore, flameTip, boostLight,
  );
  vanGroup.add(
    lowerHull, upperHull, rockerL, rockerR, frontGlass, rearGlassL, rearGlassR,
    bumperF, bumperR, rustStripR, plate, hlL, hlR, tlBezL, tlBezR, tlL, tlR,
    roofRack, strapF, strapR, rocket, ...vanWheels,
  );

  bodyPivot.add(vanGroup);

  let roll = 0;
  let pitch = 0;

  const update = (
    dtSec: number,
    forwardSpeed: number,
    steerInput: number,
    accelInput: number,
    isBoosting: boolean,
    isDrifting: boolean,
  ): void => {
    const absS = Math.abs(forwardSpeed);
    const targetRoll = -steerInput * (isDrifting ? 0.14 : 0.08) * Math.min(1, absS / 14);
    const targetPitch = isBoosting
      ? -0.075
      : accelInput > 0.1
        ? -0.032
        : accelInput < -0.1
          ? 0.055
          : 0;

    roll += (targetRoll - roll) * Math.min(1, dtSec * 10);
    pitch += (targetPitch - pitch) * Math.min(1, dtSec * 9);
    bodyPivot.rotation.z = roll;
    bodyPivot.rotation.x = pitch;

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
    taillightMat.emissiveIntensity = accelInput < -0.1 ? 2.4 : 0.65;
  };

  return { root, bodyPivot, update };
}

/**
 * Factory for grounded Midwest AI traffic / parallel-parked sedans & pickups.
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
  const hlR = hlL.clone();
  hlR.position.x = 0.62;

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xc2272d }));
  tlL.position.set(-0.6, 0.72, 2.09);
  const tlR = tlL.clone();
  tlR.position.x = 0.6;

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
