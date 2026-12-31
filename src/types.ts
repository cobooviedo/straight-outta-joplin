export type EraMode = '2010' | '2026';

export type MapStyleMode = 'cartoon' | 'satellite';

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
  baseZoom: number;
  boostZoomDelta: number;
  pitch: number;
  maxSpeed: number; // m/s
  boostMaxSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  deceleration: number;
  turnRate: number; // deg/s
  driftGrip: number;
  jumpVelocity: number;
  accentColor: string;
}

export interface PlayerProgress {
  milesTraveled: number;
  visitedLandmarkIds: string[];
  preferredEra: EraMode;
  preferredMapStyle: MapStyleMode;
  preferredMode: TraversalModeId;
  muted: boolean;
}

export interface MapHudState {
  lat: number;
  lng: number;
  headingDeg: number;
  speedMph: number;
  isMoving: boolean;
  isBoosting: boolean;
  isDrifting: boolean;
  isAirborne: boolean;
  jumpHeight: number; // 0..1 normalized for canvas shadow/lift
  nitro: number; // 0..100
  steerNormalized: number; // -1..1
  slipAngleDeg: number; // visual drift twist
  streetName: string;
}
