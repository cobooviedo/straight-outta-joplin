export type EraMode = '2010' | '2026';

export type RenderQualityMode = 'ps1-320' | 'ps1-480' | 'hd';

export type CameraMode = 'first-person' | 'third-person';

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
  maxSpeed: number; // meters per second
  boostMaxSpeed: number;
  reverseSpeed: number;
  acceleration: number; // m/s^2
  deceleration: number;
  turnRate: number; // rad/s
  driftGrip: number; // lateral friction
  jumpVelocity: number;
  eyeHeight: number;
  accentColor: string;
}

export interface PlayerProgress {
  milesTraveled: number;
  visitedLandmarkIds: string[];
  preferredEra: EraMode;
  preferredQuality: RenderQualityMode;
  preferredCamera: CameraMode;
  preferredMode: TraversalModeId;
  muted: boolean;
}

export interface WorldHudState {
  lat: number;
  lng: number;
  headingDeg: number;
  speedMph: number;
  isMoving: boolean;
  isBoosting: boolean;
  isDrifting: boolean;
  isAirborne: boolean;
  nitro: number; // 0..100
  steerNormalized: number; // -1..1
  streetName: string;
  osmChunksLoaded: number;
  usingOsmHere: boolean;
}
