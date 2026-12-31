import * as THREE from 'three';
import { createTieDyeTexture } from './ps1Materials';
import type { TraversalModeId } from './types';

export interface PlayerAvatarRig {
  root: THREE.Group;
  setMode: (mode: TraversalModeId) => void;
  update: (
    dtSec: number,
    speed: number,
    steerNormalized: number,
    isBoosting: boolean,
    isAirborne: boolean,
  ) => void;
}

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  map?: THREE.Texture,
): THREE.Mesh {
  const mat = map
    ? new THREE.MeshLambertMaterial({ map, flatShading: true })
    : new THREE.MeshLambertMaterial({ color, flatShading: true });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

export function createPlayerAvatarRig(): PlayerAvatarRig {
  const root = new THREE.Group();
  const tieDyeTex = createTieDyeTexture();

  // ---- MODE 1: LOW-POLY PS1 WALKER ----
  const walkGroup = new THREE.Group();
  const walkTorso = box(0.62, 0.72, 0.36, 0x3a86ff, 0, 1.18, 0);
  const walkPack = box(0.46, 0.56, 0.24, 0xffbe0b, 0, 1.2, 0.28);
  const walkHead = box(0.44, 0.44, 0.44, 0xf7c8a0, 0, 1.82, 0);
  const walkCap = box(0.48, 0.14, 0.5, 0xff006e, 0, 2.04, -0.02);
  const walkBrim = box(0.46, 0.06, 0.26, 0xff006e, 0, 1.97, -0.32);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.46, 0);
  leftArmPivot.add(box(0.2, 0.58, 0.2, 0x3a86ff, 0, -0.26, 0));

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.46, 0);
  rightArmPivot.add(box(0.2, 0.58, 0.2, 0x3a86ff, 0, -0.26, 0));

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.82, 0);
  leftLegPivot.add(box(0.22, 0.68, 0.22, 0x1e293b, 0, -0.34, 0));
  leftLegPivot.add(box(0.24, 0.16, 0.32, 0xff006e, 0, -0.72, -0.05));

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.82, 0);
  rightLegPivot.add(box(0.22, 0.68, 0.22, 0x1e293b, 0, -0.34, 0));
  rightLegPivot.add(box(0.24, 0.16, 0.32, 0xff006e, 0, -0.72, -0.05));

  walkGroup.add(walkTorso, walkPack, walkHead, walkCap, walkBrim, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot);

  // ---- MODE 2: KICK SCOOTER ----
  const scooterGroup = new THREE.Group();
  scooterGroup.add(box(0.32, 0.1, 1.25, 0xffbe0b, 0, 0.24, 0)); // deck
  scooterGroup.add(box(0.08, 1.05, 0.08, 0xe2e8f0, 0, 0.78, -0.52)); // stem
  scooterGroup.add(box(0.76, 0.09, 0.09, 0x00bbf9, 0, 1.28, -0.52)); // T-bar
  const scWheelF = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.1, 8),
    new THREE.MeshLambertMaterial({ color: 0x09090b, flatShading: true }),
  );
  scWheelF.rotation.z = Math.PI / 2;
  scWheelF.position.set(0, 0.18, -0.56);
  const scWheelR = scWheelF.clone();
  scWheelR.position.set(0, 0.18, 0.56);
  // Rider
  scooterGroup.add(box(0.56, 0.68, 0.34, 0x00bbf9, 0, 1.28, 0.08));
  scooterGroup.add(box(0.4, 0.4, 0.4, 0xf7c8a0, 0, 1.88, 0.02));
  scooterGroup.add(box(0.44, 0.14, 0.44, 0xffbe0b, 0, 2.08, 0.02));
  scooterGroup.add(box(0.2, 0.54, 0.2, 0x1e293b, -0.06, 0.62, -0.08)); // standing leg
  const scooterKickLeg = box(0.2, 0.52, 0.2, 0x1e293b, 0.24, 0.58, 0.32);
  scooterGroup.add(scWheelF, scWheelR, scooterKickLeg);

  // ---- MODE 3: CRUISER BIKE ----
  const bikeGroup = new THREE.Group();
  const bikeWheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10);
  const bikeWheelMat = new THREE.MeshLambertMaterial({ color: 0x111827, flatShading: true });
  const bkWheelF = new THREE.Mesh(bikeWheelGeo, bikeWheelMat);
  bkWheelF.rotation.z = Math.PI / 2;
  bkWheelF.position.set(0, 0.42, -0.86);
  const bkWheelR = bkWheelF.clone();
  bkWheelR.position.set(0, 0.42, 0.78);
  bikeGroup.add(
    bkWheelF,
    bkWheelR,
    box(0.1, 0.52, 1.45, 0xff006e, 0, 0.74, -0.02), // main frame
    box(0.1, 0.7, 0.1, 0xcbd5e1, 0, 0.98, -0.66), // fork
    box(0.95, 0.08, 0.08, 0xe2e8f0, 0, 1.28, -0.66), // cruiser bars
    box(0.38, 0.24, 0.28, 0xb45309, 0, 1.12, -0.86), // basket
    box(0.34, 0.12, 0.44, 0x7f3f1d, 0, 1.06, 0.36), // seat
    box(0.58, 0.68, 0.36, 0xffbe0b, 0, 1.46, 0.18), // rider torso
    box(0.4, 0.4, 0.4, 0xf7c8a0, 0, 2.04, 0.12), // head
    box(0.44, 0.15, 0.44, 0xff006e, 0, 2.24, 0.12), // helmet
  );

  // ---- MODE 4: GIANT ROCKET SHIP CARGO HIPPY VAN ----
  const vanGroup = new THREE.Group();
  const vanBodyLower = box(2.45, 1.05, 5.2, 0xff006e, 0, 0.95, 0, tieDyeTex);
  const vanBodyUpper = box(2.36, 0.92, 4.45, 0xffbe0b, 0, 1.9, 0.22, tieDyeTex);
  const vanCabGlass = box(2.18, 0.62, 0.32, 0x0f172a, 0, 1.88, -1.96);
  const vanRoofRack = box(2.05, 0.14, 2.6, 0x94a3b8, 0, 2.42, 0.9);
  const vanBumperF = box(2.6, 0.24, 0.32, 0xe2e8f0, 0, 0.46, -2.66);
  const vanBumperR = box(2.6, 0.24, 0.32, 0xe2e8f0, 0, 0.46, 2.66);

  // Glowing headlights & taillights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xff006e });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.14), hlMat);
  hlL.position.set(-0.82, 0.98, -2.62);
  const hlR = hlL.clone();
  hlR.position.x = 0.82;
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.14), tlMat);
  tlL.position.set(-0.86, 0.98, 2.62);
  const tlR = tlL.clone();
  tlR.position.x = 0.86;

  // 4 chunkily spinning wheels
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 10);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111827, flatShading: true });
  const vanWheels: THREE.Mesh[] = [];
  const wheelPositions: Array<[number, number, number]> = [
    [-1.22, 0.48, -1.55],
    [1.22, 0.48, -1.55],
    [-1.22, 0.48, 1.55],
    [1.22, 0.48, 1.55],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    vanWheels.push(w);
    vanGroup.add(w);
  }

  // GIANT SILVER RETRO ROCKET ON TOP + HOOD
  const rocketGroup = new THREE.Group();
  rocketGroup.position.set(0, 2.86, -0.35);
  const rocketBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.56, 3.6, 8),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true }),
  );
  rocketBody.rotation.x = Math.PI / 2;
  const rocketNose = new THREE.Mesh(
    new THREE.ConeGeometry(0.48, 1.65, 8),
    new THREE.MeshLambertMaterial({ color: 0xff006e, flatShading: true }),
  );
  rocketNose.rotation.x = -Math.PI / 2;
  rocketNose.position.set(0, 0, -2.62);
  const finMat = new THREE.MeshLambertMaterial({ color: 0xff006e, flatShading: true });
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 1.1), finMat);
  finL.position.set(-0.66, -0.05, 1.4);
  finL.rotation.z = 0.25;
  const finR = finL.clone();
  finR.position.x = 0.66;
  finR.rotation.z = -0.25;
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 1.1), finMat);
  finTop.position.set(0, 0.58, 1.4);

  // Rear Rocket Exhaust Flame Cone (visible & animated on Shift Boost!)
  const flameCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 3.2, 8),
    new THREE.MeshBasicMaterial({ color: 0xffbe0b, transparent: true, opacity: 0.92 }),
  );
  flameCone.rotation.x = Math.PI / 2;
  flameCone.position.set(0, 0, 3.35);
  flameCone.visible = false;

  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 2.2, 8),
    new THREE.MeshBasicMaterial({ color: 0xff006e, transparent: true, opacity: 0.95 }),
  );
  flameInner.rotation.x = Math.PI / 2;
  flameInner.position.set(0, 0, 2.95);
  flameInner.visible = false;

  rocketGroup.add(rocketBody, rocketNose, finL, finR, finTop, flameCone, flameInner);
  vanGroup.add(vanBodyLower, vanBodyUpper, vanCabGlass, vanRoofRack, vanBumperF, vanBumperR, hlL, hlR, tlL, tlR, rocketGroup);

  root.add(walkGroup, scooterGroup, bikeGroup, vanGroup);

  let currentMode: TraversalModeId = 'van';
  let animPhase = 0;

  const setMode = (mode: TraversalModeId): void => {
    currentMode = mode;
    walkGroup.visible = mode === 'walk';
    scooterGroup.visible = mode === 'scooter';
    bikeGroup.visible = mode === 'bike';
    vanGroup.visible = mode === 'van';
  };

  setMode('van');

  const update = (
    dtSec: number,
    speed: number,
    steerNormalized: number,
    isBoosting: boolean,
    isAirborne: boolean,
  ): void => {
    const absSpeed = Math.abs(speed);
    animPhase += dtSec * (2.5 + absSpeed * 1.4);

    if (currentMode === 'walk') {
      const swing = absSpeed > 0.3 && !isAirborne ? Math.sin(animPhase * 1.6) * 0.65 : 0;
      leftArmPivot.rotation.x = -swing;
      rightArmPivot.rotation.x = swing;
      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      walkGroup.position.y = absSpeed > 0.3 && !isAirborne ? Math.abs(Math.sin(animPhase * 1.6)) * 0.08 : 0;
    } else if (currentMode === 'scooter') {
      scWheelF.rotation.x -= speed * dtSec * 3.5;
      scWheelR.rotation.x -= speed * dtSec * 3.5;
      scooterGroup.rotation.z = -steerNormalized * 0.22;
      scooterKickLeg.rotation.x = absSpeed > 0.8 && !isAirborne ? Math.sin(animPhase * 1.2) * 0.55 : 0;
    } else if (currentMode === 'bike') {
      bkWheelF.rotation.x -= speed * dtSec * 2.4;
      bkWheelR.rotation.x -= speed * dtSec * 2.4;
      bikeGroup.rotation.z = -steerNormalized * 0.28 * Math.min(1, absSpeed / 8);
    } else {
      for (const w of vanWheels) {
        w.rotation.x -= speed * dtSec * 2.1;
      }
      vanGroup.rotation.z = -steerNormalized * 0.075 * Math.min(1, absSpeed / 16);
      vanGroup.rotation.x = isBoosting ? -0.045 : 0;
      flameCone.visible = isBoosting;
      flameInner.visible = isBoosting;
      if (isBoosting) {
        const flick = 0.82 + Math.sin(performance.now() * 0.05) * 0.32;
        flameCone.scale.set(0.95 + flick * 0.2, flick * 1.35, 0.95 + flick * 0.2);
        flameInner.scale.set(1, 0.9 + flick * 0.4, 1);
      }
    }
  };

  return { root, setMode, update };
}
