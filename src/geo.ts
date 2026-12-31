import { JOPLIN_BOUNDS } from './constants';
import type { LatLngLiteral } from './types';

const EARTH_RADIUS_METERS = 6371000;
const METERS_PER_MILE = 1609.344;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalizeHeading(heading: number): number {
  const mod = heading % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function smallestAngleDiff(targetDeg: number, currentDeg: number): number {
  let diff = normalizeHeading(targetDeg) - normalizeHeading(currentDeg);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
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

export function parseYearMonth(ym: string | null): number | null {
  if (!ym) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return null;
  }
  return year * 12 + (month - 1);
}

export function formatDateToYearMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
