import './style.css';
import { SoundEngine } from './audio';
import { LANDMARKS, TRAVERSAL_MODES, TRAVERSAL_MODE_ORDER } from './constants';
import { EffectsCanvas } from './effectsCanvas';
import { haversineMeters, metersToMiles } from './geo';
import { getConfiguredApiKey, loadGoogleMapsApi, MissingApiKeyError } from './mapsLoader';
import { JoplinMinimap } from './minimap';
import { loadProgress, resetProgress, saveProgress } from './storage';
import { StreetViewEngine } from './streetViewEngine';
import type { EraMode, FilterMode, PanoState, PlayerProgress, TraversalModeId } from './types';
import { createCartoonFilterDefs, getModeIconSvg, getUiIconSvg, getVehicleOverlaySvg } from './vehicleOverlays';

const FILTER_ORDER: FilterMode[] = ['cartoon', 'ink', 'raw'];
const FILTER_LABELS: Record<FilterMode, string> = {
  cartoon: 'Cartoon Classic',
  ink: 'Heavy Comic Ink',
  raw: 'Raw Street View',
};

function renderConfigErrorScreen(app: HTMLElement, title: string, detail: string): void {
  app.innerHTML = `
    <div class="overlay-screen">
      <div class="comic-card">
        <div class="card-badge">Config Required</div>
        <h1>${title}</h1>
        <p>${detail}</p>
        <p>
          <strong>Straight Outta Joplin</strong> reads exclusively from
          <code>import.meta.env.VITE_GOOGLE_MAPS_API_KEY</code> at build time (no in-browser key prompt).
        </p>
        <pre># Local dev (.env.local — gitignored)
VITE_GOOGLE_MAPS_API_KEY=your_restricted_maps_js_key

# GitHub Pages deployment
Repository Secret: VITE_GOOGLE_MAPS_API_KEY</pre>
        <p>
          Ensure <code>maps-backend.googleapis.com</code> is enabled and the key is restricted by HTTP referrer to
          <code>localhost</code> and your <code>*.github.io</code> domain.
        </p>
      </div>
    </div>
  `;
}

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
    ${createCartoonFilterDefs()}

    <div class="game-shell" id="game-shell">
      <div class="sv-stage filter-cartoon era-2026" id="sv-stage">
        <div id="streetview-container"></div>
      </div>

      <div class="halftone-layer" id="halftone-layer"></div>
      <div class="era-vignette" id="era-vignette"></div>

      <canvas id="effects-canvas"></canvas>

      <div class="vehicle-layer" id="vehicle-layer"></div>

      <div class="toast-container" id="toast-container"></div>

      <!-- Top-left comic HUD -->
      <div class="hud-top-left">
        <div class="brand-strip">
          <div class="game-title-badge">Straight Outta Joplin</div>
          <div class="capture-date-badge" id="capture-date-badge" title="Real Google Street View capture date">
            ${getUiIconSvg('clock')}
            <span id="capture-date-text">---- --</span>
          </div>
          <div class="post-2011-badge hidden" id="post-2011-badge" title="No pre-May 2011 imagery exists on this road">
            Post-2011 Only
          </div>
        </div>

        <div class="stats-row">
          <div class="stat-pill" title="Total distance traveled (saved locally)">
            ${getUiIconSvg('compass')}
            <span id="miles-text">0.00 mi</span>
          </div>
          <div class="stat-pill" title="Joplin landmarks visited (saved locally)">
            ${getUiIconSvg('star')}
            <span id="landmarks-text">0 / ${LANDMARKS.length}</span>
          </div>
        </div>

        <div class="street-label" id="street-label">Downtown Joplin · Main St &amp; 4th St</div>

        <div class="hud-controls-row">
          <button type="button" class="comic-btn era-btn is-2026" id="era-toggle-btn" title="Switch 2010 pre-tornado vs 2026 modern imagery (T)">
            ${getUiIconSvg('clock')}
            <span id="era-toggle-text">2026 Modern</span>
            <span class="kbd">T</span>
          </button>

          <button type="button" class="comic-btn" id="filter-toggle-btn" title="Toggle visual filter (F)">
            ${getUiIconSvg('filter')}
            <span id="filter-toggle-text">Cartoon Classic</span>
            <span class="kbd">F</span>
          </button>

          <button type="button" class="comic-btn" id="sound-toggle-btn" title="Mute/Unmute procedural Web Audio SFX">
            <span id="sound-icon">${getUiIconSvg('sound-on')}</span>
            <span id="sound-label">SFX On</span>
          </button>
        </div>
      </div>

      <!-- Top-right Leaflet minimap & expandable teleport drawer -->
      <div class="minimap-panel" id="minimap-panel">
        <div class="minimap-header">
          <span class="minimap-header-title">
            ${getUiIconSvg('map')}
            <span>JOPLIN MAP</span>
          </span>
          <div class="minimap-header-actions">
            <button type="button" class="minimap-mini-btn" id="map-toggle-btn" title="Expand or collapse full-city map (M)">
              <span id="map-toggle-text">Expand</span>
              <span class="kbd">M</span>
            </button>
          </div>
        </div>
        <div id="leaflet-map"></div>
        <div class="minimap-tip">Click any road on the map to teleport inside Joplin</div>
        <div class="landmarks-drawer">
          <div class="landmarks-drawer-top">
            <span>FAST-TRAVEL LANDMARKS</span>
            <button type="button" class="minimap-mini-btn" id="reset-progress-btn" title="Reset miles and visited landmarks">
              ${getUiIconSvg('reset')}
              <span>Reset Stats</span>
            </button>
          </div>
          <div class="landmarks-grid" id="landmarks-grid">
            ${landmarkButtonsHtml}
          </div>
        </div>
      </div>

      <!-- Right quick-action buttons -->
      <div class="action-rail">
        <button type="button" class="comic-btn" id="horn-btn" title="Bike bell (Space) / Van horn (H)">
          <span id="action-btn-label">Horn</span>
          <span class="kbd" id="action-btn-key">H</span>
        </button>
        <button type="button" class="comic-btn" id="boost-btn" title="Hold Shift for Rocket Boost / Sprint">
          ${getUiIconSvg('rocket')}
          <span>Boost</span>
          <span class="kbd">Shift</span>
        </button>
      </div>

      <!-- Bottom centered traversal mode selector -->
      <div class="hud-bottom">
        <div class="mode-bar" id="mode-bar">
          ${modeButtonsHtml}
        </div>
        <div class="mode-hint-bar" id="mode-hint-bar"></div>
      </div>

      <!-- Loading screen while Google Maps Street View initializes -->
      <div class="overlay-screen" id="loading-screen">
        <div class="comic-card" style="text-align:center;">
          <div class="card-badge loading">Route 66 Loading</div>
          <h1>Straight Outta Joplin</h1>
          <p>Spinning up Downtown Joplin (4th &amp; Main), cartoon ink shaders, and procedural Web Audio...</p>
          <div class="spinner"></div>
        </div>
      </div>
    </div>
  `;
}

async function initApp(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  if (!getConfiguredApiKey()) {
    renderConfigErrorScreen(
      app,
      'Missing Google Maps API Key',
      'No Maps JavaScript API key was found in this build.',
    );
    return;
  }

  buildGameShell(app);

  const gameShell = document.getElementById('game-shell') as HTMLElement;
  const svStage = document.getElementById('sv-stage') as HTMLElement;
  const svContainer = document.getElementById('streetview-container') as HTMLElement;
  const halftoneLayer = document.getElementById('halftone-layer') as HTMLElement;
  const eraVignette = document.getElementById('era-vignette') as HTMLElement;
  const effectsCanvasEl = document.getElementById('effects-canvas') as HTMLCanvasElement;
  const vehicleLayer = document.getElementById('vehicle-layer') as HTMLElement;
  const toastContainer = document.getElementById('toast-container') as HTMLElement;
  const loadingScreen = document.getElementById('loading-screen') as HTMLElement;

  const captureDateBadge = document.getElementById('capture-date-badge') as HTMLElement;
  const captureDateText = document.getElementById('capture-date-text') as HTMLElement;
  const post2011Badge = document.getElementById('post-2011-badge') as HTMLElement;
  const milesText = document.getElementById('miles-text') as HTMLElement;
  const landmarksText = document.getElementById('landmarks-text') as HTMLElement;
  const streetLabel = document.getElementById('street-label') as HTMLElement;

  const eraToggleBtn = document.getElementById('era-toggle-btn') as HTMLButtonElement;
  const eraToggleText = document.getElementById('era-toggle-text') as HTMLElement;
  const filterToggleBtn = document.getElementById('filter-toggle-btn') as HTMLButtonElement;
  const filterToggleText = document.getElementById('filter-toggle-text') as HTMLElement;
  const soundToggleBtn = document.getElementById('sound-toggle-btn') as HTMLButtonElement;
  const soundIcon = document.getElementById('sound-icon') as HTMLElement;
  const soundLabel = document.getElementById('sound-label') as HTMLElement;

  const minimapPanel = document.getElementById('minimap-panel') as HTMLElement;
  const mapContainer = document.getElementById('leaflet-map') as HTMLElement;
  const mapToggleBtn = document.getElementById('map-toggle-btn') as HTMLButtonElement;
  const mapToggleText = document.getElementById('map-toggle-text') as HTMLElement;
  const resetProgressBtn = document.getElementById('reset-progress-btn') as HTMLButtonElement;
  const modeHintBar = document.getElementById('mode-hint-bar') as HTMLElement;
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
  let currentFilter: FilterMode = progress.preferredFilter;
  let mapExpanded = false;
  let boostHeldByPointer = false;
  let lastStepTime = 0;
  let lastBoostSoundActive = false;
  let steerVisualAngle = 0;

  const keysDown = new Set<string>();

  const showToast = (message: string, kind: 'normal' | 'landmark' = 'normal'): void => {
    const el = document.createElement('div');
    el.className = kind === 'landmark' ? 'toast landmark' : 'toast';
    el.textContent = message;
    toastContainer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, kind === 'landmark' ? 3200 : 2200);
  };

  const syncProgressUI = (): void => {
    milesText.textContent = `${progress.milesTraveled.toFixed(2)} mi`;
    landmarksText.textContent = `${progress.visitedLandmarkIds.length} / ${LANDMARKS.length}`;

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
        showToast(`Landmark Visited: ${lm.name}!`, 'landmark');
      }
    }

    if (newlyVisited) {
      saveProgress(progress);
      syncProgressUI();
    }
  };

  const applyVisualFilter = (): void => {
    svStage.classList.remove('filter-cartoon', 'filter-ink', 'filter-raw');
    svStage.classList.add(`filter-${currentFilter}`);
    filterToggleText.textContent = FILTER_LABELS[currentFilter];

    halftoneLayer.classList.toggle('hidden', currentFilter === 'raw');
    halftoneLayer.classList.toggle('heavy', currentFilter === 'ink');
  };

  const applyEraUI = (): void => {
    svStage.classList.toggle('era-2010', currentEra === '2010');
    svStage.classList.toggle('era-2026', currentEra === '2026');
    eraVignette.classList.toggle('era-2010', currentEra === '2010');
    captureDateBadge.classList.toggle('era-2010', currentEra === '2010');

    eraToggleBtn.classList.toggle('is-2010', currentEra === '2010');
    eraToggleBtn.classList.toggle('is-2026', currentEra === '2026');
    eraToggleText.textContent = currentEra === '2010' ? '2010 Pre-Tornado' : '2026 Modern';
  };

  const applySoundUI = (): void => {
    const muted = sound.isMuted();
    soundIcon.innerHTML = getUiIconSvg(muted ? 'sound-off' : 'sound-on');
    soundLabel.textContent = muted ? 'Muted' : 'SFX On';
    soundToggleBtn.classList.toggle('active', muted);
  };

  const applyModeUI = (): void => {
    const cfg = TRAVERSAL_MODES[currentMode];
    vehicleLayer.innerHTML = getVehicleOverlaySvg(currentMode);
    modeHintBar.textContent = cfg.hint;

    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === currentMode);
    });

    if (currentMode === 'bike') {
      actionBtnLabel.textContent = 'Bell';
      actionBtnKey.textContent = 'Space';
    } else if (currentMode === 'van') {
      actionBtnLabel.textContent = 'Horn';
      actionBtnKey.textContent = 'H';
    } else {
      actionBtnLabel.textContent = 'Ding';
      actionBtnKey.textContent = 'Space';
    }

    if (currentMode !== 'van') {
      sound.stopRocketBoost();
      lastBoostSoundActive = false;
    }
  };

  let maps: typeof google.maps;
  try {
    maps = await loadGoogleMapsApi();
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      renderConfigErrorScreen(
        app,
        'Missing Google Maps API Key',
        'No Maps JavaScript API key was found in this build.',
      );
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unable to load Google Maps API.';
    renderConfigErrorScreen(app, 'Maps API Load Error', msg);
    return;
  }

  let engine: StreetViewEngine;

  const minimap = new JoplinMinimap(
    mapContainer,
    (pos, heading) => {
      sound.unlock();
      sound.playTeleportWhoosh();
      effects.triggerBurst('ZAP!', '#00bbf9', 0.5, 0.36);
      void engine.teleportTo(pos, heading ?? engine.getHeading(), TRAVERSAL_MODES[currentMode].defaultPitch, true);
    },
    progress.visitedLandmarkIds,
  );

  engine = new StreetViewEngine(svContainer, maps, currentEra, {
    onStateChange: (state: PanoState, distanceMovedMeters: number, isTeleport: boolean) => {
      if (!isTeleport && distanceMovedMeters > 0.5 && distanceMovedMeters < 800) {
        progress.milesTraveled += metersToMiles(distanceMovedMeters);
        saveProgress(progress);
      }

      captureDateText.textContent = state.captureDate ?? 'DATE N/A';
      post2011Badge.classList.toggle('hidden', !state.post2011OnlyIn2010Mode);
      streetLabel.textContent = state.description || 'Joplin, MO';

      minimap.updatePlayer({ lat: state.lat, lng: state.lng }, state.heading, true);
      checkLandmarks(state.lat, state.lng);
      syncProgressUI();
    },
    onNotice: (message: string) => showToast(message),
    onPovChange: (heading: number) => {
      minimap.updateHeading(heading);
    },
  });

  // Initial UI sync
  applyVisualFilter();
  applyEraUI();
  applySoundUI();
  applyModeUI();
  syncProgressUI();

  // Spawn Downtown Joplin
  await engine.spawn();
  engine.setZoom(TRAVERSAL_MODES[currentMode].baseFovZoom);
  loadingScreen.classList.add('hidden');

  const setMode = (nextMode: TraversalModeId): void => {
    if (currentMode === nextMode) return;
    currentMode = nextMode;
    progress.preferredMode = nextMode;
    saveProgress(progress);
    applyModeUI();
    const cfg = TRAVERSAL_MODES[nextMode];
    engine.setPitch(cfg.defaultPitch);
    engine.setZoom(cfg.baseFovZoom);
    showToast(`${cfg.label} Mode`);
  };

  const toggleEra = (): void => {
    currentEra = currentEra === '2026' ? '2010' : '2026';
    progress.preferredEra = currentEra;
    saveProgress(progress);
    sound.unlock();
    sound.playEraWarp(currentEra === '2010');
    effects.triggerBurst(currentEra === '2010' ? '2010!' : '2026!', currentEra === '2010' ? '#ffbe0b' : '#00f5d4', 0.5, 0.3);
    applyEraUI();
    void engine.setEra(currentEra);
  };

  const cycleFilter = (): void => {
    const idx = FILTER_ORDER.indexOf(currentFilter);
    currentFilter = FILTER_ORDER[(idx + 1) % FILTER_ORDER.length];
    progress.preferredFilter = currentFilter;
    saveProgress(progress);
    applyVisualFilter();
    showToast(FILTER_LABELS[currentFilter]);
  };

  const toggleMap = (): void => {
    mapExpanded = !mapExpanded;
    minimapPanel.classList.toggle('expanded', mapExpanded);
    mapToggleText.textContent = mapExpanded ? 'Shrink' : 'Expand';
    minimap.setExpanded(mapExpanded);
  };

  const triggerBell = (): void => {
    sound.unlock();
    sound.playBikeBell();
    vehicleLayer.classList.remove('bell-ring');
    void vehicleLayer.offsetWidth;
    vehicleLayer.classList.add('bell-ring');
    effects.triggerBurst('DING!', '#ffbe0b', 0.42, 0.36);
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

  // Wire UI buttons
  eraToggleBtn.addEventListener('click', toggleEra);
  filterToggleBtn.addEventListener('click', cycleFilter);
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
      void engine.teleportTo({ lat: lm.lat, lng: lm.lng }, lm.heading, TRAVERSAL_MODES[currentMode].defaultPitch, true);
      if (mapExpanded) toggleMap();
    });
  });

  resetProgressBtn.addEventListener('click', () => {
    if (!window.confirm('Reset your saved miles traveled and visited Joplin landmarks?')) return;
    progress = resetProgress(progress);
    syncProgressUI();
    showToast('Progress Reset');
  });

  actionBtn.addEventListener('click', () => {
    if (currentMode === 'van') triggerHorn();
    else triggerBell();
  });

  boostBtn.addEventListener('pointerdown', () => {
    sound.unlock();
    boostHeldByPointer = true;
  });
  window.addEventListener('pointerup', () => {
    boostHeldByPointer = false;
  });
  window.addEventListener('pointercancel', () => {
    boostHeldByPointer = false;
  });

  // Unlock Web Audio on first click anywhere
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });

  // Keyboard controls
  window.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    sound.unlock();
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    keysDown.add(code);

    if (e.repeat) return;

    switch (code) {
      case 'Digit1':
        setMode('walk');
        break;
      case 'Digit2':
        setMode('scooter');
        break;
      case 'Digit3':
        setMode('bike');
        break;
      case 'Digit4':
        setMode('van');
        break;
      case 'KeyT':
        toggleEra();
        break;
      case 'KeyM':
        toggleMap();
        break;
      case 'KeyF':
        cycleFilter();
        break;
      case 'Space':
        triggerBell();
        break;
      case 'KeyH':
        triggerHorn();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    keysDown.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keysDown.clear();
    boostHeldByPointer = false;
    sound.stopRocketBoost();
    lastBoostSoundActive = false;
  });

  // Main real-time loop
  let prevFrame = performance.now();
  const tick = (now: number): void => {
    const dtSec = Math.min(0.05, Math.max(0.001, (now - prevFrame) / 1000));
    prevFrame = now;

    const cfg = TRAVERSAL_MODES[currentMode];
    const forward = keysDown.has('KeyW') || keysDown.has('ArrowUp');
    const backward = keysDown.has('KeyS') || keysDown.has('ArrowDown');
    const left = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
    const right = keysDown.has('KeyD') || keysDown.has('ArrowRight');
    const shiftHeld = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || boostHeldByPointer;
    const isMoving = forward || backward;
    const isVanBoost = currentMode === 'van' && shiftHeld;
    const isAnyBoost = shiftHeld && (isMoving || currentMode === 'van');

    // Steering
    const turnDir = (right ? 1 : 0) - (left ? 1 : 0);
    if (turnDir !== 0) {
      engine.adjustHeading(turnDir * cfg.turnSpeedDegPerSec * dtSec);
    }

    // Smooth steering wheel / handlebar feedback
    const targetSteer = turnDir * 24;
    steerVisualAngle += (targetSteer - steerVisualAngle) * Math.min(1, dtSec * 12);
    const vanWheel = vehicleLayer.querySelector<SVGGElement>('.van-wheel');
    if (vanWheel) {
      vanWheel.style.transform = `rotate(${steerVisualAngle.toFixed(1)}deg)`;
    }

    // Speedometer needle & thrust gauge on Hippy Van
    const needle = vehicleLayer.querySelector<SVGLineElement>('.van-speed-needle');
    if (needle) {
      const targetDeg = isVanBoost ? 105 : isMoving ? 32 : -72;
      needle.style.transform = `rotate(${targetDeg}deg)`;
    }
    const thrustBar = vehicleLayer.querySelector<SVGRectElement>('.van-thrust-bar');
    if (thrustBar) {
      thrustBar.setAttribute('width', isVanBoost ? '48' : isMoving ? '26' : '12');
      thrustBar.setAttribute('fill', isVanBoost ? '#ffbe0b' : '#ff006e');
    }

    // Rocket boost audio + FOV punch + screen shake
    if (isVanBoost && !lastBoostSoundActive) {
      sound.startRocketBoost();
      effects.triggerBurst('BOOST!', '#ff006e', 0.5, 0.28);
      lastBoostSoundActive = true;
    } else if (!isVanBoost && lastBoostSoundActive) {
      sound.stopRocketBoost();
      lastBoostSoundActive = false;
    }

    gameShell.classList.toggle('is-boosting', isVanBoost);
    vehicleLayer.classList.toggle('is-moving', isMoving);
    vehicleLayer.classList.toggle('is-boosting', isVanBoost);

    const targetScale = isVanBoost ? 1.07 : isAnyBoost ? 1.03 : 1;
    svStage.style.transform = `scale(${targetScale})`;

    // Movement stepping along Street View link graph
    const interval = isAnyBoost ? cfg.boostIntervalMs : cfg.stepIntervalMs;
    if (isMoving && now - lastStepTime >= interval) {
      lastStepTime = now;
      const direction: 1 | -1 = forward ? 1 : -1;
      const hops = isAnyBoost ? cfg.boostChainHops : cfg.chainHops;

      // Play procedural mode SFX immediately for responsive game feel
      switch (currentMode) {
        case 'walk':
          sound.playFootstep(isAnyBoost);
          break;
        case 'scooter':
          sound.playScooterKick(isAnyBoost);
          break;
        case 'bike':
          sound.playBikeClick(isAnyBoost);
          break;
        case 'van':
          if (!isVanBoost) sound.playVanCruise();
          break;
      }

      void engine.step(direction, hops);
    }

    // Auto-cruise forward gently when holding Shift alone in Rocket Van
    if (isVanBoost && !isMoving && now - lastStepTime >= cfg.boostIntervalMs) {
      lastStepTime = now;
      void engine.step(1, cfg.boostChainHops);
    }

    effects.render(dtSec, isVanBoost, isMoving || isVanBoost, currentMode === 'van');
    window.requestAnimationFrame(tick);
  };

  window.requestAnimationFrame(tick);
}

void initApp();
