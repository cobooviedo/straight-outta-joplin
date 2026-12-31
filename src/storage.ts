import type { CameraMode, EraMode, PlayerProgress, RenderQualityMode, TraversalModeId } from './types';

const STORAGE_KEY = 'straight-outta-joplin:progress:v2';

const DEFAULT_PROGRESS: PlayerProgress = {
  milesTraveled: 0,
  visitedLandmarkIds: [],
  preferredEra: '2026',
  preferredQuality: 'ps1-320',
  preferredCamera: 'third-person',
  preferredMode: 'van',
  muted: false,
};

function isEra(v: unknown): v is EraMode {
  return v === '2010' || v === '2026';
}

function isQuality(v: unknown): v is RenderQualityMode {
  return v === 'ps1-320' || v === 'ps1-480' || v === 'hd';
}

function isCamera(v: unknown): v is CameraMode {
  return v === 'first-person' || v === 'third-person';
}

function isMode(v: unknown): v is TraversalModeId {
  return v === 'walk' || v === 'scooter' || v === 'bike' || v === 'van';
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      milesTraveled:
        typeof parsed.milesTraveled === 'number' && Number.isFinite(parsed.milesTraveled) && parsed.milesTraveled >= 0
          ? parsed.milesTraveled
          : 0,
      visitedLandmarkIds: Array.isArray(parsed.visitedLandmarkIds)
        ? parsed.visitedLandmarkIds.filter((id): id is string => typeof id === 'string')
        : [],
      preferredEra: isEra(parsed.preferredEra) ? parsed.preferredEra : DEFAULT_PROGRESS.preferredEra,
      preferredQuality: isQuality(parsed.preferredQuality) ? parsed.preferredQuality : DEFAULT_PROGRESS.preferredQuality,
      preferredCamera: isCamera(parsed.preferredCamera) ? parsed.preferredCamera : DEFAULT_PROGRESS.preferredCamera,
      preferredMode: isMode(parsed.preferredMode) ? parsed.preferredMode : DEFAULT_PROGRESS.preferredMode,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

export function resetProgress(keepPrefs: PlayerProgress): PlayerProgress {
  const next: PlayerProgress = {
    milesTraveled: 0,
    visitedLandmarkIds: [],
    preferredEra: keepPrefs.preferredEra,
    preferredQuality: keepPrefs.preferredQuality,
    preferredCamera: keepPrefs.preferredCamera,
    preferredMode: keepPrefs.preferredMode,
    muted: keepPrefs.muted,
  };
  saveProgress(next);
  return next;
}
