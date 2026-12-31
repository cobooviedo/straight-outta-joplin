import './style.css';
import { SoundEngine } from './audio';
import { LANDMARKS, SPAWN_LOCATION, TRAVERSAL_MODES, TRAVERSAL_MODE_ORDER } from './constants';
import { EffectsCanvas } from './effectsCanvas';
import { Joplin3DGameEngine } from './game3d';
import { haversineMeters, metersToMiles } from './geo';
import { JoplinMinimap } from './minimap';
import { loadProgress, resetProgress, saveProgress } from './storage';
import type { CameraMode, EraMode, PlayerProgress, RenderQualityMode, TraversalModeId } from './types';
import { getModeIconSvg, getUiIconSvg, getVehicleOverlaySvg } from './vehicleOverlays';

const QUALITY_ORDER: RenderQualityMode[] = ['ps1-320', 'ps1-480', 'hd'];
const QUALITY_LABELS: Record<RenderQualityMode, string> = {
  'ps1-320': 'PS1 320p',
  'ps1-480': 'PS1 480p',
  hd: 'HD Retro',
};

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
      <div id="world-3d"></div>
      <div class="retro-vignette"></div>
      <div class="era-2010-tint" id="era-tint"></div>
      <div class="warp-flash" id="warp-flash"></div>

      <canvas id="effects-canvas"></canvas>
      <div class="vehicle-layer hidden" id="vehicle-layer"></div>
      <div class="toast-container" id="toast-container"></div>

      <!-- Top-left dark-ink arcade HUD -->
      <div class="hud-top-left">
        <div class="arcade-title-plate">
          <span class="arcade-title-text">Straight Outta Joplin</span>
        </div>

        <div class="arcade-meta-strip">
          <span class="arcade-chip street" id="street-label">Main St</span>
          <span class="arcade-chip era-chip" id="era-chip">2026 MODERN</span>
          <span class="arcade-chip osm-chip" id="osm-chip" title="OpenStreetMap streaming status">GRID</span>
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

          <button type="button" class="arcade-btn" id="cam-toggle-btn" title="Toggle First-Person / 3rd-Person Chase Cam (C)">
            ${getUiIconSvg('cam')}
            <span id="cam-toggle-text">3rd Cam</span>
            <span class="kbd">C</span>
          </button>

          <button type="button" class="arcade-btn" id="quality-toggle-btn" title="Toggle PS1 render resolution (F)">
            ${getUiIconSvg('filter')}
            <span id="quality-toggle-text">PS1 320p</span>
            <span class="kbd">F</span>
          </button>

          <button type="button" class="arcade-btn" id="sound-toggle-btn" title="Mute/Unmute Web Audio SFX">
            <span id="sound-icon">${getUiIconSvg('sound-on')}</span>
            <span id="sound-label">SFX</span>
          </button>
        </div>
      </div>

      <!-- Top-right circular GTA/arcade radar & expandable teleport map -->
      <div class="minimap-panel" id="minimap-panel">
        <div class="minimap-expanded-bar">
          <div>
            <div class="expanded-title">JOPLIN FAST-TRAVEL MAP</div>
            <div class="expanded-sub">Click any road or landmark pin to teleport in 3D</div>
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

  const worldContainer = document.getElementById('world-3d') as HTMLElement;
  const eraTint = document.getElementById('era-tint') as HTMLElement;
  const warpFlash = document.getElementById('warp-flash') as HTMLElement;
  const effectsCanvasEl = document.getElementById('effects-canvas') as HTMLCanvasElement;
  const vehicleLayer = document.getElementById('vehicle-layer') as HTMLElement;
  const toastContainer = document.getElementById('toast-container') as HTMLElement;

  const streetLabel = document.getElementById('street-label') as HTMLElement;
  const eraChip = document.getElementById('era-chip') as HTMLElement;
  const osmChip = document.getElementById('osm-chip') as HTMLElement;
  const milesText = document.getElementById('miles-text') as HTMLElement;
  const landmarksText = document.getElementById('landmarks-text') as HTMLElement;

  const eraToggleBtn = document.getElementById('era-toggle-btn') as HTMLButtonElement;
  const eraToggleText = document.getElementById('era-toggle-text') as HTMLElement;
  const camToggleBtn = document.getElementById('cam-toggle-btn') as HTMLButtonElement;
  const camToggleText = document.getElementById('cam-toggle-text') as HTMLElement;
  const qualityToggleBtn = document.getElementById('quality-toggle-btn') as HTMLButtonElement;
  const qualityToggleText = document.getElementById('quality-toggle-text') as HTMLElement;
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
  const effects = new EffectsCanvas(effectsCanvasEl);
  let progress: PlayerProgress = loadProgress();
  sound.setMuted(progress.muted);

  let currentMode: TraversalModeId = progress.preferredMode;
  let currentEra: EraMode = progress.preferredEra;
  let currentQuality: RenderQualityMode = progress.preferredQuality;
  let currentCamera: CameraMode = progress.preferredCamera;
  let mapExpanded = false;
  let boostHeldByPointer = false;
  let lastBoostSoundActive = false;
  let sfxTimer = 0;
  let radarSyncTimer = 0;
  let saveTimer = 0;

  const keysDown = new Set<string>();

  const showToast = (message: string, kind: 'normal' | 'landmark' = 'normal'): void => {
    const el = document.createElement('div');
    el.className = kind === 'landmark' ? 'toast landmark' : 'toast';
    el.textContent = message;
    toastContainer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, kind === 'landmark' ? 3000 : 1800);
  };

  const triggerEraWarpFlash = (to2010: boolean): void => {
    warpFlash.classList.remove('active', 'to-2010');
    if (to2010) warpFlash.classList.add('to-2010');
    void warpFlash.offsetWidth;
    warpFlash.classList.add('active');
  };

  const engine = new Joplin3DGameEngine(
    worldContainer,
    currentEra,
    currentQuality,
    currentCamera,
    currentMode,
  );

  const minimap = new JoplinMinimap(
    mapContainer,
    (pos, heading) => {
      sound.unlock();
      sound.playTeleportWhoosh();
      effects.triggerBurst('ZAP!', '#00bbf9', 0.5, 0.34);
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
      const id = btn.dataset.landmarkId ?? '';
      btn.classList.toggle('visited', visitedSet.has(id));
    });
    minimap.updateVisitedLandmarks(progress.visitedLandmarkIds);
  };

  const checkLandmarks = (lat: number, lng: number): void => {
    const visitedSet = new Set(progress.visitedLandmarkIds);
    let newlyVisited = false;

    for (const lm of LANDMARKS) {
      if (visitedSet.has(lm.id)) continue;
      const dist = haversineMeters({ lat, lng }, { lat: lm.lat, lng: lm.lng });
      if (dist <= lm.radiusMeters) {
        progress.visitedLandmarkIds.push(lm.id);
        visitedSet.add(lm.id);
        newlyVisited = true;
        sound.playLandmarkFanfare();
        effects.triggerBurst('VISIT!', lm.color, 0.5, 0.28);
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
    eraTint.classList.toggle('active', is2010);
    eraChip.classList.toggle('era-2010', is2010);
    eraChip.textContent = is2010 ? '2010 PRE-TORNADO' : '2026 MODERN';
    eraToggleBtn.classList.toggle('is-2010', is2010);
    eraToggleBtn.classList.toggle('is-2026', !is2010);
    eraToggleText.textContent = is2010 ? '2010' : '2026';
  };

  const applyCameraUI = (): void => {
    const isFp = currentCamera === 'first-person';
    vehicleLayer.classList.toggle('hidden', !isFp);
    camToggleText.textContent = isFp ? '1st Cam' : '3rd Cam';
    engine.setCameraMode(currentCamera);
  };

  const applyQualityUI = (): void => {
    qualityToggleText.textContent = QUALITY_LABELS[currentQuality];
    engine.setRenderQuality(currentQuality);
  };

  const applySoundUI = (): void => {
    const muted = sound.isMuted();
    soundIcon.innerHTML = getUiIconSvg(muted ? 'sound-off' : 'sound-on');
    soundLabel.textContent = muted ? 'OFF' : 'SFX';
    soundToggleBtn.classList.toggle('active', muted);
  };

  const applyModeUI = (): void => {
    vehicleLayer.innerHTML = getVehicleOverlaySvg(currentMode);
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
      lastBoostSoundActive = false;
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
    effects.triggerBurst(currentEra === '2010' ? '2010!' : '2026!', currentEra === '2010' ? '#ffbe0b' : '#00f5d4', 0.5, 0.3);
    engine.setEra(currentEra);
    applyEraUI();
  };

  const toggleCamera = (): void => {
    currentCamera = currentCamera === 'third-person' ? 'first-person' : 'third-person';
    progress.preferredCamera = currentCamera;
    saveProgress(progress);
    applyCameraUI();
    showToast(currentCamera === 'third-person' ? 'PS1 Chase Cam' : 'First-Person Cam');
  };

  const cycleQuality = (): void => {
    const idx = QUALITY_ORDER.indexOf(currentQuality);
    currentQuality = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    progress.preferredQuality = currentQuality;
    saveProgress(progress);
    applyQualityUI();
    showToast(QUALITY_LABELS[currentQuality]);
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
    vehicleLayer.classList.remove('bell-ring');
    void vehicleLayer.offsetWidth;
    vehicleLayer.classList.add('bell-ring');
    effects.triggerBurst('DING!', '#ffbe0b', 0.44, 0.36);
  };

  const triggerHorn = (): void => {
    sound.unlock();
    if (currentMode === 'van') {
      sound.playVanHorn();
      effects.triggerBurst('HONK!', '#ff006e', 0.5, 0.34);
    } else {
      triggerBell();
    }
  };

  // Wire controls
  eraToggleBtn.addEventListener('click', toggleEra);
  camToggleBtn.addEventListener('click', toggleCamera);
  qualityToggleBtn.addEventListener('click', cycleQuality);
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
      effects.triggerBurst('WARP!', lm.color, 0.5, 0.32);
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
      case 'KeyC': toggleCamera(); break;
      case 'KeyM': toggleMap(); break;
      case 'KeyF': cycleQuality(); break;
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
    lastBoostSoundActive = false;
  });

  // Initial HUD sync
  applyEraUI();
  applyCameraUI();
  applyQualityUI();
  applySoundUI();
  applyModeUI();
  syncProgressUI();

  // True 60 FPS game loop!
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

    if (jumped) {
      sound.playJump();
    }

    if (movedMeters > 0.01 && movedMeters < 100) {
      progress.milesTraveled += metersToMiles(movedMeters);
      saveTimer += dtSec;
      if (saveTimer > 1.5) {
        saveTimer = 0;
        saveProgress(progress);
      }
    }

    // Mode SFX cadence
    sfxTimer += dtSec;
    if (hud.isMoving && !hud.isAirborne) {
      const sfxInterval =
        currentMode === 'walk'
          ? 0.42
          : currentMode === 'scooter'
            ? 0.56
            : currentMode === 'bike'
              ? 0.46
              : 0.34;
      if (sfxTimer >= sfxInterval) {
        sfxTimer = 0;
        if (currentMode === 'walk') sound.playFootstep(hud.isBoosting);
        else if (currentMode === 'scooter') sound.playScooterKick(hud.isBoosting);
        else if (currentMode === 'bike') sound.playBikeClick(hud.isBoosting);
        else if (!hud.isBoosting) sound.playVanCruise();
      }
    }

    // Rocket boost SFX
    if (hud.isBoosting && !lastBoostSoundActive) {
      sound.startRocketBoost();
      effects.triggerBurst('BOOST!', '#ff006e', 0.5, 0.28);
      lastBoostSoundActive = true;
    } else if (!hud.isBoosting && lastBoostSoundActive) {
      sound.stopRocketBoost();
      lastBoostSoundActive = false;
    }

    // First-person cockpit steering & gauges
    vehicleLayer.classList.toggle('is-moving', hud.isMoving);
    vehicleLayer.classList.toggle('is-boosting', hud.isBoosting);
    vehicleLayer.style.setProperty('--steer-deg', `${(hud.steerNormalized * 28).toFixed(1)}deg`);
    vehicleLayer.style.setProperty('--hanger-deg', `${(-hud.steerNormalized * 20).toFixed(1)}deg`);

    const needle = vehicleLayer.querySelector<SVGLineElement>('.van-speed-needle');
    if (needle) {
      const deg = -72 + Math.min(180, (hud.speedMph / 120) * 180);
      needle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }

    // HUD updates
    speedoNum.textContent = `${Math.round(hud.speedMph)}`;
    speedoHud.classList.toggle('boosting', hud.isBoosting);
    nitroFill.style.width = `${hud.nitro.toFixed(1)}%`;
    streetLabel.textContent = hud.streetName;
    milesText.textContent = `${progress.milesTraveled.toFixed(2)} MI`;
    osmChip.textContent = hud.usingOsmHere ? `OSM LIVE (${hud.osmChunksLoaded})` : 'JOPLIN GRID';
    osmChip.classList.toggle('live', hud.usingOsmHere);

    // Sync Leaflet radar cleanly (~15 Hz)
    radarSyncTimer += dtSec;
    if (radarSyncTimer >= 0.065) {
      radarSyncTimer = 0;
      minimap.updatePlayer({ lat: hud.lat, lng: hud.lng }, hud.headingDeg, true);
      checkLandmarks(hud.lat, hud.lng);
    }

    effects.render(dtSec, hud.isBoosting, hud.isMoving || hud.isDrifting, currentMode === 'van');
    window.requestAnimationFrame(tick);
  };

  window.requestAnimationFrame(tick);
}

initApp();
