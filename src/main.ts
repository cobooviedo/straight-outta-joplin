import './style.css';
import { SoundEngine } from './audio';
import { LANDMARKS, SPAWN_LOCATION, TRAVERSAL_MODES, TRAVERSAL_MODE_ORDER } from './constants';
import { haversineMeters, metersToMiles } from './geo';
import { JoplinMapEngine } from './mapEngine';
import { JoplinMinimap } from './minimap';
import { loadProgress, resetProgress, saveProgress } from './storage';
import type { EraMode, MapStyleMode, PlayerProgress, TraversalModeId } from './types';
import { VehicleEffectsCanvas } from './vehicleCanvas';
import { getModeIconSvg, getUiIconSvg } from './vehicleOverlays';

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

  const modeButtonsHtml = TRAVERSAL_MODE_ORDER.map((id) => {
    const cfg = TRAVERSAL_MODES[id];
    return `
      <button
        type="button"
        class="mode-btn"
        data-mode="${id}"
        style="--mode-accent:${cfg.accentColor}"
        title="${cfg.label} (${cfg.key})"
      >
        <span class="kbd">${cfg.key}</span>
        ${getModeIconSvg(id)}
        <span class="mode-text">${cfg.shortLabel}</span>
      </button>
    `;
  }).join('');

  app.innerHTML = `
    <div class="game-shell" id="game-shell">
      <div id="maplibre-root"></div>
      <div class="edge-vignette"></div>
      <div class="warp-flash" id="warp-flash"></div>
      <canvas id="vehicle-canvas"></canvas>
      <div class="toast-container" id="toast-container"></div>

      <!-- Top-left slanted arcade HUD -->
      <div class="hud-top-left">
        <div class="arcade-title-plate">
          <span class="arcade-title-text">Straight Outta Joplin</span>
        </div>

        <div class="arcade-meta-strip">
          <span class="arcade-chip street" id="street-label">Main St</span>
          <span class="arcade-chip era-chip" id="era-chip">2026 MODERN</span>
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
          <button type="button" class="arcade-btn era-btn is-2026" id="era-toggle-btn" title="Switch 2010 Pre-Tornado vs 2026 Modern (T)">
            ${getUiIconSvg('clock')}
            <span id="era-toggle-text">2026</span>
            <span class="kbd">T</span>
          </button>

          <button type="button" class="arcade-btn" id="style-toggle-btn" title="Toggle Cartoon Vector 3D vs Satellite + 3D Buildings (F)">
            ${getUiIconSvg('layers')}
            <span id="style-toggle-text">Cartoon 3D</span>
            <span class="kbd">F</span>
          </button>

          <button type="button" class="arcade-btn" id="sound-toggle-btn" title="Mute/Unmute procedural Web Audio SFX">
            <span id="sound-icon">${getUiIconSvg('sound-on')}</span>
            <span id="sound-label">SFX</span>
          </button>
        </div>
      </div>

      <!-- Top-right circular radar & expandable Joplin fast-travel map -->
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
        <div class="nitro-bar-col" id="nitro-col">
          <div class="nitro-label-row">
            <span>NITRO</span>
            <span>SHIFT</span>
          </div>
          <div class="nitro-track">
            <div class="nitro-fill" id="nitro-fill"></div>
          </div>
        </div>
      </div>

      <!-- Bottom-right slim vehicle dock -->
      <div class="hud-bottom-right">
        <div class="quick-actions">
          <button type="button" class="arcade-btn" id="horn-btn" title="Bike bell (Space) / Van horn (H)">
            <span id="action-btn-label">Horn</span>
            <span class="kbd" id="action-btn-key">H</span>
          </button>
          <button type="button" class="arcade-btn" id="boost-btn" title="Hold Shift for Rocket Boost / Sprint">
            ${getUiIconSvg('rocket')}
            <span>Boost</span>
            <span class="kbd">Shift</span>
          </button>
        </div>
        <div class="mode-bar" id="mode-bar">
          ${modeButtonsHtml}
        </div>
      </div>
    </div>
  `;
}

function initApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  buildGameShell(app);

  const gameShell = document.getElementById('game-shell') as HTMLElement;
  const maplibreRoot = document.getElementById('maplibre-root') as HTMLElement;
  const warpFlash = document.getElementById('warp-flash') as HTMLElement;
  const vehicleCanvasEl = document.getElementById('vehicle-canvas') as HTMLCanvasElement;
  const toastContainer = document.getElementById('toast-container') as HTMLElement;

  const streetLabel = document.getElementById('street-label') as HTMLElement;
  const eraChip = document.getElementById('era-chip') as HTMLElement;
  const milesText = document.getElementById('miles-text') as HTMLElement;
  const landmarksText = document.getElementById('landmarks-text') as HTMLElement;

  const eraToggleBtn = document.getElementById('era-toggle-btn') as HTMLButtonElement;
  const eraToggleText = document.getElementById('era-toggle-text') as HTMLElement;
  const styleToggleBtn = document.getElementById('style-toggle-btn') as HTMLButtonElement;
  const styleToggleText = document.getElementById('style-toggle-text') as HTMLElement;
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
  const nitroCol = document.getElementById('nitro-col') as HTMLElement;
  const nitroFill = document.getElementById('nitro-fill') as HTMLElement;
  const actionBtn = document.getElementById('horn-btn') as HTMLButtonElement;
  const actionBtnLabel = document.getElementById('action-btn-label') as HTMLElement;
  const actionBtnKey = document.getElementById('action-btn-key') as HTMLElement;
  const boostBtn = document.getElementById('boost-btn') as HTMLButtonElement;

  const sound = new SoundEngine();
  const canvasFx = new VehicleEffectsCanvas(vehicleCanvasEl);
  let progress: PlayerProgress = loadProgress();
  sound.setMuted(progress.muted);

  let currentMode: TraversalModeId = progress.preferredMode;
  let currentEra: EraMode = progress.preferredEra;
  let currentStyle: MapStyleMode = progress.preferredMapStyle;
  let mapExpanded = false;
  let boostHeldByPointer = false;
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

  const triggerEraWarpFlash = (to2010: boolean): void => {
    warpFlash.classList.remove('active', 'to-2010');
    if (to2010) warpFlash.classList.add('to-2010');
    void warpFlash.offsetWidth;
    warpFlash.classList.add('active');
  };

  const engine = new JoplinMapEngine(maplibreRoot, currentEra, currentStyle, currentMode);

  const minimap = new JoplinMinimap(
    mapContainer,
    (pos, heading) => {
      sound.unlock();
      sound.playTeleportWhoosh();
      canvasFx.triggerBurst('ZAP!', '#00bbf9', 0.5, 0.36);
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
        canvasFx.triggerBurst('VISIT!', lm.color, 0.5, 0.3);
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
    gameShell.classList.toggle('era-2010', is2010);
    eraChip.classList.toggle('era-2010', is2010);
    eraChip.textContent = is2010 ? '2010 PRE-TORNADO' : '2026 MODERN';
    eraToggleBtn.classList.toggle('is-2010', is2010);
    eraToggleBtn.classList.toggle('is-2026', !is2010);
    eraToggleText.textContent = is2010 ? '2010' : '2026';
  };

  const applyStyleUI = (): void => {
    styleToggleText.textContent = currentStyle === 'cartoon' ? 'Cartoon 3D' : 'Sat + 3D';
    styleToggleBtn.classList.toggle('active', currentStyle === 'satellite');
    engine.setMapStyle(currentStyle);
  };

  const applySoundUI = (): void => {
    const muted = sound.isMuted();
    soundIcon.innerHTML = getUiIconSvg(muted ? 'sound-off' : 'sound-on');
    soundLabel.textContent = muted ? 'OFF' : 'SFX';
    soundToggleBtn.classList.toggle('active', muted);
  };

  const applyModeUI = (): void => {
    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === currentMode);
    });
    nitroCol.classList.toggle('visible', currentMode === 'van');

    if (currentMode === 'bike') {
      actionBtnLabel.textContent = 'Bell';
      actionBtnKey.textContent = 'Space';
    } else if (currentMode === 'van') {
      actionBtnLabel.textContent = 'Horn';
      actionBtnKey.textContent = 'H';
    } else {
      actionBtnLabel.textContent = 'Hop';
      actionBtnKey.textContent = 'Space';
    }

    if (currentMode !== 'van') {
      sound.stopRocketBoost();
      lastBoostActive = false;
    }
    engine.setMode(currentMode);
  };

  const setMode = (nextMode: TraversalModeId): void => {
    if (currentMode === nextMode) return;
    currentMode = nextMode;
    progress.preferredMode = nextMode;
    saveProgress(progress);
    applyModeUI();
    showToast(TRAVERSAL_MODES[nextMode].label);
  };

  const toggleEra = (): void => {
    currentEra = currentEra === '2026' ? '2010' : '2026';
    progress.preferredEra = currentEra;
    saveProgress(progress);
    sound.unlock();
    sound.playEraWarp(currentEra === '2010');
    triggerEraWarpFlash(currentEra === '2010');
    canvasFx.triggerBurst(currentEra === '2010' ? '2010!' : '2026!', currentEra === '2010' ? '#ffbe0b' : '#00f5d4', 0.5, 0.34);
    engine.setEra(currentEra);
    applyEraUI();
  };

  const toggleStyle = (): void => {
    currentStyle = currentStyle === 'cartoon' ? 'satellite' : 'cartoon';
    progress.preferredMapStyle = currentStyle;
    saveProgress(progress);
    applyStyleUI();
    showToast(currentStyle === 'cartoon' ? 'Cartoon Vector 3D' : 'Satellite + 3D Buildings');
  };

  const toggleMap = (): void => {
    mapExpanded = !mapExpanded;
    minimapPanel.classList.toggle('expanded', mapExpanded);
    mapToggleText.textContent = mapExpanded ? '[M] Close' : '[M] Full Map';
    minimap.setExpanded(mapExpanded);
  };

  const triggerBell = (): void => {
    sound.unlock();
    sound.playBikeBell();
    canvasFx.triggerBurst('DING!', '#ffbe0b', 0.5, 0.42);
  };

  const triggerHorn = (): void => {
    sound.unlock();
    if (currentMode === 'van') {
      sound.playVanHorn();
      canvasFx.triggerBurst('HONK!', '#ff006e', 0.5, 0.4);
    } else {
      triggerBell();
    }
  };

  // Wire controls
  eraToggleBtn.addEventListener('click', toggleEra);
  styleToggleBtn.addEventListener('click', toggleStyle);
  mapToggleBtn.addEventListener('click', toggleMap);
  soundToggleBtn.addEventListener('click', () => {
    sound.unlock();
    const nextMuted = !sound.isMuted();
    sound.setMuted(nextMuted);
    progress.muted = nextMuted;
    saveProgress(progress);
    applySoundUI();
  });

  document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      const m = btn.dataset.mode as TraversalModeId | undefined;
      if (m) setMode(m);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.landmark-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      const lm = LANDMARKS.find((item) => item.id === btn.dataset.landmarkId);
      if (!lm) return;
      sound.playTeleportWhoosh();
      canvasFx.triggerBurst('WARP!', lm.color, 0.5, 0.36);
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

  actionBtn.addEventListener('click', () => {
    if (currentMode === 'van') triggerHorn();
    else triggerBell();
  });

  boostBtn.addEventListener('pointerdown', () => {
    sound.unlock();
    boostHeldByPointer = true;
  });
  window.addEventListener('pointerup', () => { boostHeldByPointer = false; });
  window.addEventListener('pointercancel', () => { boostHeldByPointer = false; });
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
      case 'Digit1': setMode('walk'); break;
      case 'Digit2': setMode('scooter'); break;
      case 'Digit3': setMode('bike'); break;
      case 'Digit4': setMode('van'); break;
      case 'KeyT': toggleEra(); break;
      case 'KeyF': toggleStyle(); break;
      case 'KeyM': toggleMap(); break;
      case 'KeyH': triggerHorn(); break;
      case 'Space':
        if (currentMode === 'bike') triggerBell();
        break;
      default: break;
    }
  });

  window.addEventListener('keyup', (e) => keysDown.delete(e.code));
  window.addEventListener('blur', () => {
    keysDown.clear();
    boostHeldByPointer = false;
    sound.stopRocketBoost();
    lastBoostActive = false;
  });

  // Initial sync
  applyEraUI();
  applyStyleUI();
  applySoundUI();
  applyModeUI();
  syncProgressUI();

  // 60 FPS game loop
  let prevFrame = performance.now();
  const tick = (now: number): void => {
    const dtSec = Math.min(0.05, Math.max(0.001, (now - prevFrame) / 1000));
    prevFrame = now;

    const { hud, movedMeters, jumped } = engine.step(dtSec, {
      forward: keysDown.has('KeyW') || keysDown.has('ArrowUp'),
      backward: keysDown.has('KeyS') || keysDown.has('ArrowDown'),
      left: keysDown.has('KeyA') || keysDown.has('ArrowLeft'),
      right: keysDown.has('KeyD') || keysDown.has('ArrowRight'),
      boost: keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || boostHeldByPointer,
      space: keysDown.has('Space'),
    });

    if (jumped) sound.playJump();

    if (movedMeters > 0.01 && movedMeters < 120) {
      progress.milesTraveled += metersToMiles(movedMeters);
      saveTimer += dtSec;
      if (saveTimer > 1.5) {
        saveTimer = 0;
        saveProgress(progress);
      }
    }

    sfxTimer += dtSec;
    if (hud.isMoving && !hud.isAirborne) {
      const sfxInterval =
        currentMode === 'walk'
          ? 0.42
          : currentMode === 'scooter'
            ? 0.54
            : currentMode === 'bike'
              ? 0.45
              : 0.34;
      if (sfxTimer >= sfxInterval) {
        sfxTimer = 0;
        if (currentMode === 'walk') sound.playFootstep(hud.isBoosting);
        else if (currentMode === 'scooter') sound.playScooterKick(hud.isBoosting);
        else if (currentMode === 'bike') sound.playBikeClick(hud.isBoosting);
        else if (!hud.isBoosting) sound.playVanCruise();
      }
    }

    if (hud.isBoosting && !lastBoostActive) {
      sound.startRocketBoost();
      canvasFx.triggerBurst('BOOST!', '#ff006e', 0.5, 0.38);
      lastBoostActive = true;
    } else if (!hud.isBoosting && lastBoostActive) {
      sound.stopRocketBoost();
      lastBoostActive = false;
    }

    gameShell.classList.toggle('is-boosting', hud.isBoosting);
    speedoHud.classList.toggle('boosting', hud.isBoosting);
    speedoNum.textContent = `${Math.round(hud.speedMph)}`;
    nitroFill.style.width = `${hud.nitro.toFixed(1)}%`;
    streetLabel.textContent = hud.streetName;
    milesText.textContent = `${progress.milesTraveled.toFixed(2)} MI`;

    radarSyncTimer += dtSec;
    if (radarSyncTimer >= 0.065) {
      radarSyncTimer = 0;
      minimap.updatePlayer({ lat: hud.lat, lng: hud.lng }, hud.headingDeg, true);
      checkLandmarks(hud.lat, hud.lng);
    }

    canvasFx.render(dtSec, currentMode, hud);
    window.requestAnimationFrame(tick);
  };

  window.requestAnimationFrame(tick);
}

initApp();
