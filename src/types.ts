export type EraMode = '2010' | '2026';

export type CameraMode = 'chase' | 'hood';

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

export interface VehicleConfig {
  label: string;
  maxSpeed: number; // m/s
  boostMaxSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  deceleration: number;
  turnRate: number; // rad/s
  driftGrip: number;
}

export interface PlayerProgress {
  milesTraveled: number;
  visitedLandmarkIds: string[];
  preferredEra: EraMode;
  preferredCamera: CameraMode;
  muted: boolean;
}

export interface GameHudState {
  lat: number;
  lng: number;
  headingDeg: number;
  speedMph: number;
  isMoving: boolean;
  isBoosting: boolean;
  isDrifting: boolean;
  isAirborne: boolean;
  isSlowMo: boolean;
  nitro: number; // 0..100
  streetName: string;
  osmLoaded: boolean;
  nearHighview: boolean;
  cutawayActive: boolean;
}
