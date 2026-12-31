import * as THREE from 'three';
import {
  createContactShadowTexture,
  createPlateTexture,
  createTieDyeClearcoatTexture,
  createTireTreadTexture,
} from './pbrTextures';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  shadowPlane: THREE.Mesh;
  update: (
    dtSec: number,
    forwardSpeed: number,
    steerInput: number,
    accelInput: number,
    isBoosting: boolean,
    isDrifting: boolean,
    heightAboveGround: number,
  ) => void;
}

const sharedTireTread = createTireTreadTexture();
const sharedContactShadow = createContactShadowTexture();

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
    color: 0xaab0b8,
    metalness: 0.85,
    roughness: 0.28,
  });
}

function makeWheel(radius: number, width: number, rimColor = 0x8b9096): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 18),
    new THREE.MeshStandardMaterial({
      color: 0x222428,
      map: sharedTireTread,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12),
    new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.78, roughness: 0.3 }),
  );
  rim.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.05, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c524a, metalness: 0.6, roughness: 0.44 }),
  );
  hub.rotation.z = Math.PI / 2;
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.03, radius * 0.86, radius * 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.55, roughness: 0.5 }),
  );
  g.add(tire, rim, hub, spoke);
  return g;
}

/**
 * Sculpted, beveled 1970s Rocket Ship Cargo Hippy Van:
 * - Chamfered ExtrudeGeometry body with curved roofline & sloped windshield cab
 * - Wheel-arch flares with dark inner wheel wells
 * - Chrome drip rails, side mirrors, door handles, sculpted grille & headlight bezels
 * - Recessed dark sky-reflective tinted glass windows
 * - Multi-element taillights (chrome bezel + red brake lens + amber turn signal)
 * - Tubular steel roof rack strapping a multi-stage brushed-aluminum rocket with riveted bands
 * - Grounded soft contact-shadow plane directly beneath tires
 */
export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Grounded contact shadow directly underneath the van so it never looks floating
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 6.7),
    new THREE.MeshBasicMaterial({
      map: sharedContactShadow,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.13, 0);
  root.add(shadowPlane);

  const tieDye = createTieDyeClearcoatTexture();
  const plateTex = createPlateTexture('JPLN MO');
  const darkReflectiveGlass = new THREE.MeshPhysicalMaterial({
    color: 0x162230,
    metalness: 0.72,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const trimBlack = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.65, metalness: 0.4 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x8f1a20,
    emissive: 0xcc1818,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.12,
  });
  const amberSignalMat = new THREE.MeshStandardMaterial({
    color: 0xb8741c,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.22,
  });
  const rustTrimMat = new THREE.MeshStandardMaterial({ color: 0x5d4c40, roughness: 0.74, metalness: 0.42 });
  const chrome = weatheredChromeMat();

  const vanGroup = new THREE.Group();

  // Sculpted beveled side profile extruded across van width (`X`), rotated so `-Z` is front!
  const profile = new THREE.Shape();
  profile.moveTo(-2.35, 0.56);   // rear bottom corner
  profile.lineTo(1.98, 0.56);    // front bottom under grille
  profile.lineTo(2.38, 0.66);    // sculpted front bumper chin
  profile.quadraticCurveTo(2.55, 1.02, 2.38, 1.38); // rounded van nose/hood curve
  profile.lineTo(1.88, 1.48);    // hood cowl
  profile.lineTo(1.42, 2.24);    // sloped front windshield cab
  profile.quadraticCurveTo(1.18, 2.48, 0.72, 2.48); // curved front roofline
  profile.lineTo(-2.05, 2.46);   // long cargo roof
  profile.quadraticCurveTo(-2.42, 2.44, -2.42, 2.08); // curved rear roof edge
  profile.lineTo(-2.44, 0.76);   // vertical cargo rear doors
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 2.12,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.12,
    bevelSegments: 4,
    curveSegments: 8,
  });
  // Rotate so shape +X points toward -Z (forward), and center across X
  bodyGeo.translate(0, 0, -1.06);
  bodyGeo.rotateY(Math.PI / 2);
  // Normalize UVs cleanly so tie-dye swirl wraps richly over the sculpted rear & sides
  const posAttr = bodyGeo.attributes.position;
  const uvAttr = bodyGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    if (Math.abs(pz) > 2.28) {
      uvAttr.setXY(i, (px + 1.25) / 2.5, (py - 0.5) / 2.1);
    } else {
      uvAttr.setXY(i, (pz + 2.5) / 5.0, (py - 0.5) / 2.1);
    }
  }
  uvAttr.needsUpdate = true;

  const vanBodyMat = carPaintMat(0xdcd8ce, 0.42, 0.14, 0.56, 0.28, tieDye);
  const vanBody = new THREE.Mesh(bodyGeo, vanBodyMat);
  vanBody.castShadow = true;
  vanBody.receiveShadow = true;
  vanGroup.add(vanBody);

  // Dark inner wheel wells & sculpted fender flares
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.96 });
  for (const [wx, wz] of [[-1.12, -1.52], [1.12, -1.52], [-1.12, 1.48], [1.12, 1.48]] as const) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.42, 14, 1, false, 0, Math.PI), wellMat);
    well.rotation.z = Math.PI / 2;
    well.position.set(wx, 0.52, wz);
    const flare = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 14, Math.PI), trimBlack);
    flare.rotation.y = Math.PI / 2;
    flare.position.set(wx > 0 ? wx + 0.15 : wx - 0.15, 0.52, wz);
    vanGroup.add(well, flare);
  }

  // Rusted lower rocker trim + chrome drip rails along both sides of the curved roof
  for (const side of [-1, 1]) {
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 4.65), rustTrimMat);
    rocker.position.set(side * 1.24, 0.58, 0.06);
    const dripRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 3.6), chrome);
    dripRail.position.set(side * 1.18, 2.42, 0.42);
    // Side mirror arm & housing
    const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), chrome);
    mArm.position.set(side * 1.32, 1.66, -1.45);
    const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.18), chrome);
    mHead.position.set(side * 1.46, 1.72, -1.42);
    // Door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.22), chrome);
    handle.position.set(side * 1.26, 1.34, -0.82);
    vanGroup.add(rocker, dripRail, mArm, mHead, handle);
  }

  // Recessed rear split cargo windows (dark sky-reflective tinted glass + black rubber gaskets!)
  for (const side of [-1, 1]) {
    const gasket = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.09), trimBlack);
    gasket.position.set(side * 0.54, 1.9, 2.54);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.56, 0.11), darkReflectiveGlass);
    pane.position.set(side * 0.54, 1.9, 2.55);
    const rearHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), chrome);
    rearHandle.position.set(side * 0.09, 1.24, 2.58);
    vanGroup.add(gasket, pane, rearHandle);
  }
  // Vertical split-door seam down the back center
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.84, 0.06), trimBlack);
  seam.position.set(0, 1.48, 2.56);
  vanGroup.add(seam);

  // Sloped front windshield (reflective glass)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.72, 0.08), darkReflectiveGlass);
  frontGlass.position.set(0, 1.86, -1.78);
  frontGlass.rotation.x = 0.54;
  vanGroup.add(frontGlass);

  // Front grille + round chrome headlight bezels
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.12), trimBlack);
  grille.position.set(0, 0.94, -2.6);
  vanGroup.add(grille);
  for (const side of [-1, 1]) {
    const hBez = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.14, 14), chrome);
    hBez.rotation.x = Math.PI / 2;
    hBez.position.set(side * 0.88, 0.98, -2.56);
    const hLens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), headlightMat);
    hLens.rotation.y = Math.PI;
    hLens.position.set(side * 0.88, 0.98, -2.64);
    vanGroup.add(hBez, hLens);
  }

  // Sculpted wrap bumpers + dusty JPLN MO license plate
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.24, 0.34), chrome);
  bumperF.position.set(0, 0.52, -2.58);
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 0.38), chrome);
  bumperR.position.set(0, 0.52, 2.6);
  const rustStripR = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.07, 0.4), rustTrimMat);
  rustStripR.position.set(0, 0.42, 2.6);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.28),
    new THREE.MeshBasicMaterial({ map: plateTex }),
  );
  plate.position.set(0, 0.52, 2.8);
  vanGroup.add(bumperF, bumperR, rustStripR, plate);

  // Recessed multi-element taillights: chrome bezel + red brake lens + amber turn signal
  for (const side of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.12), chrome);
    bezel.position.set(side * 0.98, 1.04, 2.54);
    const redLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.13), brakeMat);
    redLens.position.set(side * 0.98, 1.13, 2.56);
    const amberLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.13), amberSignalMat);
    amberLens.position.set(side * 0.98, 0.84, 2.56);
    vanGroup.add(bezel, redLens, amberLens);
  }

  // Dynamic halogen headlight SpotLight + subtle rear brake light bounce
  const beamLight = new THREE.SpotLight(0xffe6bd, 38, 56, Math.PI / 5.0, 0.58, 1.35);
  beamLight.position.set(0, 1.15, -2.5);
  const beamTarget = new THREE.Object3D();
  beamTarget.position.set(0, 0.1, -26);
  vanGroup.add(beamLight, beamTarget);
  beamLight.target = beamTarget;

  const tailGlow = new THREE.PointLight(0xd91a1a, 1.4, 6.5, 2.0);
  tailGlow.position.set(0, 0.9, 4.1);
  vanGroup.add(tailGlow);

  // 4 grooved rubber wheels with metallic rims
  const vanWheelFL = makeWheel(0.47, 0.34);
  vanWheelFL.position.set(-1.16, 0.47, -1.52);
  const vanWheelFR = makeWheel(0.47, 0.34);
  vanWheelFR.position.set(1.16, 0.47, -1.52);
  const vanWheelRL = makeWheel(0.47, 0.34);
  vanWheelRL.position.set(-1.16, 0.47, 1.48);
  const vanWheelRR = makeWheel(0.47, 0.34);
  vanWheelRR.position.set(1.16, 0.47, 1.48);
  const vanWheels = [vanWheelFL, vanWheelFR, vanWheelRL, vanWheelRR];

  // Detailed tubular steel roof rack strapping a multi-stage brushed-aluminum rocket!
  const rack = new THREE.Group();
  rack.position.set(0, 2.58, 0.3);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 8), chrome);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * 0.92, 0.1, 0);
    rack.add(rail);
    for (const lz of [-1.2, 0, 1.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.24, 6), trimBlack);
      leg.position.set(side * 0.92, -0.02, lz);
      rack.add(leg);
    }
  }
  for (const cz of [-1.1, -0.35, 0.45, 1.2]) {
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.88, 8), chrome);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, 0.08, cz);
    rack.add(cross);
  }
  vanGroup.add(rack);

  // Multi-stage brushed aluminum rocket with riveted bands + scorched exhaust cones
  const rocket = new THREE.Group();
  rocket.position.set(0, 3.12, -0.1);
  const brushedAlum = new THREE.MeshStandardMaterial({ color: 0xa3a9b2, metalness: 0.88, roughness: 0.32 });
  const scorchedMetal = new THREE.MeshStandardMaterial({ color: 0x302c29, metalness: 0.68, roughness: 0.7 });
  const rustRedFin = carPaintMat(0x8c352a, 0.46, 0.28, 0.35, 0.45);
  const nozzleThroatMat = new THREE.MeshBasicMaterial({ color: 0x12100e });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, 3.7, 18), brushedAlum);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  // Riveted dark-steel stage collar bands
  for (const bz of [-1.35, -0.25, 0.85]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.5 + bz * 0.02, 0.038, 6, 18), trimBlack);
    band.position.z = bz;
    rocket.add(band);
  }
  const rearBell = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.46, 0.9, 18), scorchedMetal);
  rearBell.rotation.x = Math.PI / 2;
  rearBell.position.z = 1.6;
  const mainThroat = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), nozzleThroatMat);
  mainThroat.position.z = 2.06;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.7, 18), rustRedFin);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.68;

  // Twin side booster pods + swept delta fins
  const podL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.4, 14), brushedAlum);
  podL.rotation.x = Math.PI / 2;
  podL.position.set(-0.56, -0.05, 0.62);
  const podR = podL.clone();
  podR.position.x = 0.56;
  const podNozL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.23, 0.45, 14), scorchedMetal);
  podNozL.rotation.x = Math.PI / 2;
  podNozL.position.set(-0.56, -0.05, 1.88);
  const podNozR = podNozL.clone();
  podNozR.position.x = 0.56;
  const podThroatL = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), nozzleThroatMat);
  podThroatL.position.set(-0.56, -0.05, 2.11);
  const podThroatR = podThroatL.clone();
  podThroatR.position.x = 0.56;

  const finL = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.13, 1.18), rustRedFin);
  finL.position.set(-0.8, -0.08, 1.48);
  finL.rotation.z = 0.26;
  const finR = finL.clone();
  finR.position.x = 0.8;
  finR.rotation.z = -0.26;
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.88, 1.18), rustRedFin);
  finTop.position.set(0, 0.64, 1.48);

  // Hot realistic combustion flame cones (bloom strictly on boost!)
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.52, 3.2, 12),
    new THREE.MeshBasicMaterial({ color: 0xe6721e, transparent: true, opacity: 0.78 }),
  );
  flameOuter.rotation.x = Math.PI / 2;
  flameOuter.position.z = 3.45;
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 2.15, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.94 }),
  );
  flameCore.rotation.x = Math.PI / 2;
  flameCore.position.z = 2.9;
  const flameTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff9e6 }),
  );
  flameTip.position.z = 2.08;

  const boostLight = new THREE.PointLight(0xff8c32, 0, 14, 1.8);
  boostLight.position.set(0, 0.2, 4.4);

  flameOuter.visible = false;
  flameCore.visible = false;
  flameTip.visible = false;

  rocket.add(
    fuselage, rearBell, mainThroat, nose, podL, podR, podNozL, podNozR,
    podThroatL, podThroatR, finL, finR, finTop, flameOuter, flameCore, flameTip, boostLight,
  );
  vanGroup.add(rocket, ...vanWheels);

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
    heightAboveGround: number,
  ): void => {
    const absS = Math.abs(forwardSpeed);
    const targetRoll = -steerInput * (isDrifting ? 0.16 : 0.09) * Math.min(1, absS / 12);
    const targetPitch = isBoosting
      ? -0.078
      : accelInput > 0.1
        ? -0.036
        : accelInput < -0.1
          ? 0.062
          : 0;

    roll += (targetRoll - roll) * Math.min(1, dtSec * 9);
    pitch += (targetPitch - pitch) * Math.min(1, dtSec * 8);
    bodyPivot.rotation.z = roll;
    bodyPivot.rotation.x = pitch;

    for (const w of vanWheels) w.rotation.x -= forwardSpeed * dtSec * 2.15;
    vanWheelFL.rotation.y = -steerInput * 0.42;
    vanWheelFR.rotation.y = -steerInput * 0.42;

    // Grounded contact shadow stays flush on y=0.13 and fades smoothly when airborne
    shadowPlane.position.y = -heightAboveGround + 0.13;
    const sm = shadowPlane.material as THREE.MeshBasicMaterial;
    sm.opacity = Math.max(0.18, 0.92 - heightAboveGround * 0.08);

    flameOuter.visible = isBoosting;
    flameCore.visible = isBoosting;
    flameTip.visible = isBoosting;
    boostLight.intensity = isBoosting ? 5.6 + Math.sin(performance.now() * 0.06) * 2.2 : 0;

    if (isBoosting) {
      const flick = 0.84 + Math.sin(performance.now() * 0.06) * 0.32;
      flameOuter.scale.set(0.9 + flick * 0.2, flick * 1.35, 0.9 + flick * 0.2);
      flameCore.scale.set(1, 0.85 + flick * 0.4, 1);
    }
    const brakingOrDrifting = accelInput < -0.1 || isDrifting;
    brakeMat.emissiveIntensity = brakingOrDrifting ? 2.8 : 0.72;
    amberSignalMat.emissiveIntensity = isDrifting ? 1.8 : 0.3;
  };

  return { root, bodyPivot, shadowPlane, update };
}

/**
 * Factory for grounded Midwest AI traffic / parallel-parked sedans & pickups
 * (includes a soft grounded contact shadow plane underneath every car!).
 */
export function createAiTrafficCar(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 5.2),
    new THREE.MeshBasicMaterial({ map: sharedContactShadow, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.12;
  g.add(shadow);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.72, 4.15),
    carPaintMat(colorHex, 0.42, 0.22, 0.5, 0.36),
  );
  body.position.y = 0.68;
  body.castShadow = true;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.6, 2.0),
    new THREE.MeshPhysicalMaterial({ color: 0x162230, metalness: 0.7, roughness: 0.08, clearcoat: 1.0 }),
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
