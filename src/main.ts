import './style.css';
import { SoundEngine } from './audio';
import { LANDMARKS, SPAWN_LOCATION } from './constants';
import { haversineMeters, metersToMiles } from './geo';
import { HudBurstCanvas } from './hudBurstCanvas';
import { JoplinMinimap } from './minimap';
import { PbrGameEngine } from './pbrGameEngine';
import { loadProgress, resetProgress, saveProgress } from './storage';
import type { CameraMode, EraMode, PlayerProgress } from './types';
import { getUiIconSvg } from './vehicleOverlays';

function buildGameShell(app: HTMLElement): void {
  const landmarkButtonsHtml = LANDMARKS.map(
    (lm) => `
      <button type="button" class="landmark-btn" data-landmark-id="${lm.id}">
        <span class="landmark-dot" style="background:${lm.color}"></span>
        <span class="landmark-text">
          <span class="landmark-name">${lm.shortName}</span>
          <span class="landmark-sub">${lm.subtitle}</span>
        </span>
      </button>
    `,
  ).join('');

  app.innerHTML = `
    <div class="game-shell" id="game-shell">
      <div id="pbr-root"></div>
      <div class="warp-flash" id="warp-flash"></div>
      <canvas id="burst-canvas"></canvas>
      <div class="toast-container" id="toast-container"></div>

      <!-- Top-left dark-ink arcade HUD -->
      <div class="hud-top-left">
        <div class="arcade-title-plate">
          <span class="arcade-title-text">Straight Outta Joplin</span>
        </div>

        <div class="arcade-meta-strip">
          <span class="arcade-chip street" id="street-label">Main St</span>
          <span class="arcade-chip era-chip" id="era-chip">2026 DAYLIGHT</span>
        </div>

        <div class="arcade-meta-strip">
          <span class="arcade-chip stat" title="Total distance traveled (saved locally)">
            ${getUiIconSvg('compass')}
            <span id="miles-text">0.00 MI</span>
          </span>
          <span class="arcade-chip stat" title="Joplin landmarks visited (saved locally)">
            ${getUiIconSvg('star')}
            <span id="landmarks-text">0/${LANDMARKS.length}</span>
          </span>
        </div>

        <div class="hud-controls-row">
          <button type="button" class="arcade-btn era-btn is-2026" id="era-toggle-btn" title="Switch 2010 Pre-Tornado vs 2026 Daylight (T)">
            ${getUiIconSvg('clock')}
            <span id="era-toggle-text">2026</span>
            <span class="kbd">T</span>
          </button>

          <button type="button" class="arcade-btn" id="cam-toggle-btn" title="Toggle Low Chase Cam / Hood Cam (C)">
            ${getUiIconSvg('cam')}
            <span id="cam-toggle-text">Chase</span>
            <span class="kbd">C</span>
          </button>

          <button type="button" class="arcade-btn" id="sound-toggle-btn" title="Mute/Unmute procedural Web Audio SFX">
            <span id="sound-icon">${getUiIconSvg('sound-on')}</span>
            <span id="sound-label">SFX</span>
          </button>
        </div>
      </div>

      <!-- Top-right circular Leaflet radar & expandable teleport map -->
      <div class="minimap-panel" id="minimap-panel">
        <div class="minimap-expanded-bar">
          <div>
            <div class="expanded-title">JOPLIN FAST-TRAVEL MAP</div>
            <div class="expanded-sub">Click any road or landmark pin to teleport</div>
          </div>
          <button type="button" class="arcade-btn" id="reset-progress-btn" title="Reset miles and visited landmarks">
            ${getUiIconSvg('reset')}
            <span>Reset</span>
          </button>
        </div>

        <div class="radar-frame">
          <span class="radar-compass-n">N</span>
          <div id="leaflet-map"></div>
          <div class="radar-sweep-ring"></div>
        </div>

        <button type="button" class="map-toggle-pill" id="map-toggle-btn" title="Expand or collapse full-city map (M)">
          ${getUiIconSvg('map')}
          <span id="map-toggle-text">[M] Full Map</span>
        </button>

        <div class="landmarks-drawer">
          <div class="landmarks-drawer-top">LANDMARKS</div>
          <div class="landmarks-grid" id="landmarks-grid">
            ${landmarkButtonsHtml}
          </div>
        </div>
      </div>

      <!-- Bottom-left Speedometer & Nitro Bar -->
      <div class="speedo-hud" id="speedo-hud">
        <div class="speedo-readout">
          <span class="speedo-num" id="speedo-num">0</span>
          <span class="speedo-unit">MPH</span>
        </div>
        <div class="nitro-bar-col visible" id="nitro-col">
          <div class="nitro-label-row">
            <span>NITRO</span>
            <span>SHIFT</span>
          </div>
          <div class="nitro-track">
            <div class="nitro-fill" id="nitro-fill"></div>
          </div>
        </div>
      </div>

      <!-- Bottom-right Rocket Van Controls Strip -->
      <button type="button" class="highview-prompt hidden" id="highview-prompt" title="Toggle 2020 S Highview Ave Roof Cutaway (E)">
        <span class="kbd">E</span>
        <span id="highview-prompt-text">Peek Inside — 2020 S Highview Ave</span>
      </button>

      <div class="hud-bottom-right">
        <div class="controls-strip">
          <button type="button" class="arcade-btn" id="drift-btn" title="Hold Space to handbrake drift">
            <span>Drift</span>
            <span class="kbd">Space</span>
          </button>
          <button type="button" class="arcade-btn" id="horn-btn" title="Honk retro van horn (H)">
            <span>Horn</span>
            <span class="kbd">H</span>
          </button>
          <button type="button" class="arcade-btn boost-control" id="boost-btn" title="Hold Shift for Rocket Boost">
            ${getUiIconSvg('rocket')}
            <span>Boost</span>
            <span class="kbd">Shift</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function initApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  buildGameShell(app);

  const pbrRoot = document.getElementById('pbr-root') as HTMLElement;
  const warpFlash = document.getElementById('warp-flash') as HTMLElement;
  const burstCanvasEl = document.getElementById('burst-canvas') as HTMLCanvasElement;
  const toastContainer = document.getElementById('toast-container') as HTMLElement;

  const streetLabel = document.getElementById('street-label') as HTMLElement;
  const eraChip = document.getElementById('era-chip') as HTMLElement;
  const milesText = document.getElementById('miles-text') as HTMLElement;
  const landmarksText = document.getElementById('landmarks-text') as HTMLElement;

  const eraToggleBtn = document.getElementById('era-toggle-btn') as HTMLButtonElement;
  const eraToggleText = document.getElementById('era-toggle-text') as HTMLElement;
  const camToggleBtn = document.getElementById('cam-toggle-btn') as HTMLButtonElement;
  const camToggleText = document.getElementById('cam-toggle-text') as HTMLElement;
  const soundToggleBtn = document.getElementById('sound-toggle-btn') as HTMLButtonElement;
  const soundIcon = document.getElementById('sound-icon') as HTMLElement;
  const soundLabel = document.getElementById('sound-label') as HTMLElement;

  const minimapPanel = document.getElementById('minimap-panel') as HTMLElement;
  const mapContainer = document.getElementById('leaflet-map') as HTMLElement;
  const mapToggleBtn = document.getElementById('map-toggle-btn') as HTMLButtonElement;
  const mapToggleText = document.getElementById('map-toggle-text') as HTMLElement;
  const resetProgressBtn = document.getElementById('reset-progress-btn') as HTMLButtonElement;
  const speedoHud = document.getElementById('speedo-hud') as HTMLElement;
  const speedoNum = document.getElementById('speedo-num') as HTMLElement;
  const nitroFill = document.getElementById('nitro-fill') as HTMLElement;
  const driftBtn = document.getElementById('drift-btn') as HTMLButtonElement;
  const hornBtn = document.getElementById('horn-btn') as HTMLButtonElement;
  const boostBtn = document.getElementById('boost-btn') as HTMLButtonElement;
  const highviewPrompt = document.getElementById('highview-prompt') as HTMLButtonElement;
  const highviewPromptText = document.getElementById('highview-prompt-text') as HTMLElement;

  const sound = new SoundEngine();
  const burstFx = new HudBurstCanvas(burstCanvasEl);
  let progress: PlayerProgress = loadProgress();
  sound.setMuted(progress.muted);

  let currentEra: EraMode = progress.preferredEra;
  let currentCamera: CameraMode = progress.preferredCamera;
  let mapExpanded = false;
  let boostHeldByPointer = false;
  let driftHeldByPointer = false;
  let lastBoostActive = false;
  let sfxTimer = 0;
  let radarSyncTimer = 0;
  let saveTimer = 0;

  const keysDown = new Set<string>();

  const showToast = (message: string, kind: 'normal' | 'landmark' = 'normal'): void => {
    const el = document.createElement('div');
    el.className = kind === 'landmark' ? 'toast landmark' : 'toast';
    el.textContent = message;
    toastContainer.appendChild(el);
    window.setTimeout(() => el.remove(), kind === 'landmark' ? 3000 : 1700);
  };

  const triggerEraWarpFlash = (): void => {
    warpFlash.classList.remove('active');
    void warpFlash.offsetWidth;
    warpFlash.classList.add('active');
  };

  const engine = new PbrGameEngine(pbrRoot, currentEra, currentCamera, {
    onCrash: () => {
      sound.playCrash(0.95);
      burstFx.trigger('CRASH!', '#fb5607', 0.5, 0.36);
    },
    onJump: () => sound.playJump(),
    onRampLaunch: () => {
      sound.playSlowMoWhoosh();
      burstFx.trigger('AIR TIME!', '#00f5d4', 0.5, 0.32);
    },
    onRampLand: () => {
      sound.playCrash(0.6);
      burstFx.trigger('STOMP!', '#ffbe0b', 0.5, 0.42);
    },
  });

  const minimap = new JoplinMinimap(
    mapContainer,
    (pos, heading) => {
      sound.unlock();
      sound.playTeleportWhoosh();
      burstFx.trigger('WARP!', '#00bbf9', 0.5, 0.36);
      engine.teleportTo(pos.lat, pos.lng, heading);
      minimap.updatePlayer(pos, heading ?? SPAWN_LOCATION.heading, true);
    },
    progress.visitedLandmarkIds,
  );

  const syncProgressUI = (): void => {
    milesText.textContent = `${progress.milesTraveled.toFixed(2)} MI`;
    landmarksText.textContent = `${progress.visitedLandmarkIds.length}/${LANDMARKS.length}`;
    const visitedSet = new Set(progress.visitedLandmarkIds);
    document.querySelectorAll<HTMLButtonElement>('.landmark-btn').forEach((btn) => {
      btn.classList.toggle('visited', visitedSet.has(btn.dataset.landmarkId ?? ''));
    });
    minimap.updateVisitedLandmarks(progress.visitedLandmarkIds);
  };

  const checkLandmarks = (lat: number, lng: number): void => {
    const visitedSet = new Set(progress.visitedLandmarkIds);
    let newlyVisited = false;
    for (const lm of LANDMARKS) {
      if (visitedSet.has(lm.id)) continue;
      if (haversineMeters({ lat, lng }, { lat: lm.lat, lng: lm.lng }) <= lm.radiusMeters) {
        progress.visitedLandmarkIds.push(lm.id);
        visitedSet.add(lm.id);
        newlyVisited = true;
        sound.playLandmarkFanfare();
        burstFx.trigger('VISIT!', lm.color, 0.5, 0.3);
        showToast(`Landmark: ${lm.name}!`, 'landmark');
      }
    }
    if (newlyVisited) {
      saveProgress(progress);
      syncProgressUI();
    }
  };

  const applyEraUI = (): void => {
    const is2010 = currentEra === '2010';
    eraChip.classList.toggle('era-2010', is2010);
    eraChip.textContent = is2010 ? '2010 PRE-TORNADO' : '2026 DAYLIGHT';
    eraToggleBtn.classList.toggle('is-2010', is2010);
    eraToggleBtn.classList.toggle('is-2026', !is2010);
    eraToggleText.textContent = is2010 ? '2010' : '2026';
  };

  const applyCameraUI = (): void => {
    camToggleText.textContent = currentCamera === 'chase' ? 'Chase' : 'Hood';
    engine.setCameraMode(currentCamera);
  };

  const applySoundUI = (): void => {
    const muted = sound.isMuted();
    soundIcon.innerHTML = getUiIconSvg(muted ? 'sound-off' : 'sound-on');
    soundLabel.textContent = muted ? 'OFF' : 'SFX';
    soundToggleBtn.classList.toggle('active', muted);
  };

  const toggleEra = (): void => {
    currentEra = currentEra === '2026' ? '2010' : '2026';
    progress.preferredEra = currentEra;
    saveProgress(progress);
    sound.unlock();
    sound.playEraWarp(currentEra === '2010');
    triggerEraWarpFlash();
    burstFx.trigger(currentEra === '2010' ? '2010!' : '2026!', currentEra === '2010' ? '#ffbe0b' : '#00f5d4', 0.5, 0.34);
    engine.setEra(currentEra);
    applyEraUI();
  };

  const toggleCamera = (): void => {
    currentCamera = currentCamera === 'chase' ? 'hood' : 'chase';
    progress.preferredCamera = currentCamera;
    saveProgress(progress);
    applyCameraUI();
    showToast(currentCamera === 'chase' ? 'Low 3D Chase Cam' : 'Hood Bumper Cam');
  };

  const toggleMap = (): void => {
    mapExpanded = !mapExpanded;
    minimapPanel.classList.toggle('expanded', mapExpanded);
    mapToggleText.textContent = mapExpanded ? '[M] Close' : '[M] Full Map';
    minimap.setExpanded(mapExpanded);
  };

  const triggerHorn = (): void => {
    sound.unlock();
    sound.playVanHorn();
    burstFx.trigger('HONK!', '#ff006e', 0.5, 0.38);
  };

  const toggleHighviewCutaway = (): void => {
    if (!engine.isNearHighview() && !engine.isCutawayActive()) return;
    sound.unlock();
    const active = engine.toggleHighviewCutaway();
    sound.playTeleportWhoosh();
    burstFx.trigger(active ? 'INSIDE!' : 'EXTERIOR!', active ? '#f472b6' : '#00f5d4', 0.5, 0.34);
  };

  highviewPrompt.addEventListener('click', toggleHighviewCutaway);

  let cutawayDragging = false;
  let lastDragX = 0;
  let lastDragY = 0;
  pbrRoot.addEventListener('pointerdown', (e) => {
    if (!engine.isCutawayActive()) return;
    cutawayDragging = true;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!cutawayDragging || !engine.isCutawayActive()) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    engine.adjustCutawayOrbit(-dx * 0.008, dy * 0.006, 0);
  });
  window.addEventListener('pointerup', () => { cutawayDragging = false; });
  pbrRoot.addEventListener('wheel', (e) => {
    if (!engine.isCutawayActive()) return;
    e.preventDefault();
    engine.adjustCutawayOrbit(0, 0, e.deltaY * 0.02);
  }, { passive: false });

  eraToggleBtn.addEventListener('click', toggleEra);
  camToggleBtn.addEventListener('click', toggleCamera);
  mapToggleBtn.addEventListener('click', toggleMap);
  soundToggleBtn.addEventListener('click', () => {
    sound.unlock();
    const nextMuted = !sound.isMuted();
    sound.setMuted(nextMuted);
    progress.muted = nextMuted;
    saveProgress(progress);
    applySoundUI();
  });

  document.querySelectorAll<HTMLButtonElement>('.landmark-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      const lm = LANDMARKS.find((item) => item.id === btn.dataset.landmarkId);
      if (!lm) return;
      sound.playTeleportWhoosh();
      burstFx.trigger('WARP!', lm.color, 0.5, 0.34);
      engine.teleportTo(lm.lat, lm.lng, lm.heading);
      minimap.updatePlayer({ lat: lm.lat, lng: lm.lng }, lm.heading, true);
      if (mapExpanded) toggleMap();
    });
  });

  resetProgressBtn.addEventListener('click', () => {
    if (!window.confirm('Reset your saved miles traveled and visited Joplin landmarks?')) return;
    progress = resetProgress(progress);
    syncProgressUI();
    showToast('Stats Reset');
  });

  hornBtn.addEventListener('click', triggerHorn);
  driftBtn.addEventListener('pointerdown', () => { sound.unlock(); driftHeldByPointer = true; });
  boostBtn.addEventListener('pointerdown', () => { sound.unlock(); boostHeldByPointer = true; });
  window.addEventListener('pointerup', () => { boostHeldByPointer = false; driftHeldByPointer = false; });
  window.addEventListener('pointercancel', () => { boostHeldByPointer = false; driftHeldByPointer = false; });
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });

  window.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    sound.unlock();
    const code = e.code;
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
      e.preventDefault();
    }
    keysDown.add(code);
    if (e.repeat) return;

    switch (code) {
      case 'KeyT': toggleEra(); break;
      case 'KeyC': toggleCamera(); break;
      case 'KeyM': toggleMap(); break;
      case 'KeyH': triggerHorn(); break;
      case 'KeyE': toggleHighviewCutaway(); break;
      case 'Escape': if (engine.isCutawayActive()) engine.exitHighviewCutaway(); break;
      default: break;
    }
  });

  window.addEventListener('keyup', (e) => keysDown.delete(e.code));
  window.addEventListener('blur', () => {
    keysDown.clear();
    boostHeldByPointer = false;
    driftHeldByPointer = false;
    sound.stopRocketBoost();
    lastBoostActive = false;
  });

  applyEraUI();
  applyCameraUI();
  applySoundUI();
  syncProgressUI();

  let prev = performance.now();
  const tick = (now: number): void => {
    const dtSec = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
    prev = now;

    const { hud, movedMeters } = engine.step(dtSec, {
      forward: keysDown.has('KeyW') || keysDown.has('ArrowUp'),
      backward: keysDown.has('KeyS') || keysDown.has('ArrowDown'),
      left: keysDown.has('KeyA') || keysDown.has('ArrowLeft'),
      right: keysDown.has('KeyD') || keysDown.has('ArrowRight'),
      boost: keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || boostHeldByPointer,
      space: keysDown.has('Space') || driftHeldByPointer,
    });

    if (movedMeters > 0.01 && movedMeters < 120) {
      progress.milesTraveled += metersToMiles(movedMeters);
      saveTimer += dtSec;
      if (saveTimer > 1.5) {
        saveTimer = 0;
        saveProgress(progress);
      }
    }

    sfxTimer += dtSec;
    if (hud.isMoving && !hud.isAirborne && !hud.isBoosting) {
      if (sfxTimer >= 0.34) {
        sfxTimer = 0;
        sound.playVanCruise();
      }
    }

    if (hud.isBoosting && !lastBoostActive) {
      sound.startRocketBoost();
      burstFx.trigger('BOOST!', '#ff006e', 0.5, 0.34);
      lastBoostActive = true;
    } else if (!hud.isBoosting && lastBoostActive) {
      sound.stopRocketBoost();
      lastBoostActive = false;
    }

    speedoHud.classList.toggle('boosting', hud.isBoosting);
    speedoNum.textContent = `${Math.round(hud.speedMph)}`;
    nitroFill.style.width = `${hud.nitro.toFixed(1)}%`;
    streetLabel.textContent = hud.streetName;
    milesText.textContent = `${progress.milesTraveled.toFixed(2)} MI`;

    const showPrompt = hud.nearHighview || hud.cutawayActive;
    highviewPrompt.classList.toggle('hidden', !showPrompt);
    highviewPrompt.classList.toggle('is-cutaway', hud.cutawayActive);
    highviewPromptText.textContent = hud.cutawayActive
      ? 'Return to Van • Drag / A-D to Orbit'
      : 'Peek Inside — 2020 S Highview Ave';

    radarSyncTimer += dtSec;
    if (radarSyncTimer >= 0.065) {
      radarSyncTimer = 0;
      minimap.updatePlayer({ lat: hud.lat, lng: hud.lng }, hud.headingDeg, true);
      checkLandmarks(hud.lat, hud.lng);
    }

    burstFx.render(dtSec, hud.isBoosting, hud.isSlowMo);
    window.requestAnimationFrame(tick);
  };

  window.requestAnimationFrame(tick);
}

initApp();
