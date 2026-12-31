import { JOPLIN_BOUNDS, SPAWN_LOCATION } from './constants';
import type { LatLngLiteral } from './types';

const EARTH_RADIUS_METERS = 6371000;
const METERS_PER_MILE = 1609.344;
const METERS_PER_DEG_LAT = 111320;
const COS_ORIGIN_LAT = Math.cos((SPAWN_LOCATION.lat * Math.PI) / 180);
const METERS_PER_DEG_LNG = METERS_PER_DEG_LAT * COS_ORIGIN_LAT;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalizeHeading(heading: number): number {
  const mod = heading % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function angularDiffDeg(a: number, b: number): number {
  const diff = Math.abs(normalizeHeading(a) - normalizeHeading(b));
  return diff > 180 ? 360 - diff : diff;
}

export function haversineMeters(a: LatLngLiteral, b: LatLngLiteral): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function metersToMiles(meters: number): number {
  return meters / METERS_PER_MILE;
}

/**
 * Tangent-plane conversion anchored at Downtown Joplin (4th & Main).
 * +X = East, -Z = North (+Z = South) matching Three.js right-handed space.
 */
export function latLngToWorld(lat: number, lng: number): { x: number; z: number } {
  return {
    x: (lng - SPAWN_LOCATION.lng) * METERS_PER_DEG_LNG,
    z: (SPAWN_LOCATION.lat - lat) * METERS_PER_DEG_LAT,
  };
}

export function worldToLatLng(x: number, z: number): LatLngLiteral {
  return {
    lat: SPAWN_LOCATION.lat - z / METERS_PER_DEG_LAT,
    lng: SPAWN_LOCATION.lng + x / METERS_PER_DEG_LNG,
  };
}

export function isWithinJoplinBounds(pos: LatLngLiteral): boolean {
  return (
    pos.lat <= JOPLIN_BOUNDS.north &&
    pos.lat >= JOPLIN_BOUNDS.south &&
    pos.lng <= JOPLIN_BOUNDS.east &&
    pos.lng >= JOPLIN_BOUNDS.west
  );
}

export function clampToJoplinBounds(pos: LatLngLiteral): LatLngLiteral {
  return {
    lat: Math.min(JOPLIN_BOUNDS.north, Math.max(JOPLIN_BOUNDS.south, pos.lat)),
    lng: Math.min(JOPLIN_BOUNDS.east, Math.max(JOPLIN_BOUNDS.west, pos.lng)),
  };
}

export function getJoplinWorldBounds(): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const nw = latLngToWorld(JOPLIN_BOUNDS.north, JOPLIN_BOUNDS.west);
  const se = latLngToWorld(JOPLIN_BOUNDS.south, JOPLIN_BOUNDS.east);
  return {
    minX: Math.min(nw.x, se.x),
    maxX: Math.max(nw.x, se.x),
    minZ: Math.min(nw.z, se.z),
    maxZ: Math.max(nw.z, se.z),
  };
}
