import type { CameraMode, EraMode, PlayerProgress } from './types';

const STORAGE_KEY = 'straight-outta-joplin:progress:v5';

const DEFAULT_PROGRESS: PlayerProgress = {
  milesTraveled: 0,
  visitedLandmarkIds: [],
  preferredEra: '2026',
  preferredCamera: 'chase',
  muted: false,
};

function isEra(v: unknown): v is EraMode {
  return v === '2010' || v === '2026';
}

function isCamera(v: unknown): v is CameraMode {
  return v === 'chase' || v === 'hood';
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
      preferredCamera: isCamera(parsed.preferredCamera) ? parsed.preferredCamera : DEFAULT_PROGRESS.preferredCamera,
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
    // Ignore storage quota errors gracefully.
  }
}

export function resetProgress(keepPrefs: PlayerProgress): PlayerProgress {
  const next: PlayerProgress = {
    milesTraveled: 0,
    visitedLandmarkIds: [],
    preferredEra: keepPrefs.preferredEra,
    preferredCamera: keepPrefs.preferredCamera,
    muted: keepPrefs.muted,
  };
  saveProgress(next);
  return next;
}
