export type EraMode = '2010' | '2026';

export type FilterMode = 'cartoon' | 'ink' | 'raw';

export type TraversalModeId = 'walk' | 'scooter' | 'bike' | 'van';

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface Landmark {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  lat: number;
  lng: number;
  heading: number;
  color: string;
  radiusMeters: number;
}

export interface TraversalModeConfig {
  id: TraversalModeId;
  key: '1' | '2' | '3' | '4';
  label: string;
  shortLabel: string;
  stepIntervalMs: number;
  boostIntervalMs: number;
  chainHops: number;
  boostChainHops: number;
  turnSpeedDegPerSec: number;
  defaultPitch: number;
  baseFovZoom: number;
  boostFovZoom: number;
  accentColor: string;
  hint: string;
}

export interface PanoState {
  panoId: string;
  lat: number;
  lng: number;
  heading: number;
  pitch: number;
  captureDate: string | null; // YYYY-MM
  hasPre2011: boolean;
  post2011OnlyIn2010Mode: boolean;
  description: string;
  linksCount: number;
}

export interface PlayerProgress {
  milesTraveled: number;
  visitedLandmarkIds: string[];
  preferredEra: EraMode;
  preferredFilter: FilterMode;
  preferredMode: TraversalModeId;
  muted: boolean;
}
