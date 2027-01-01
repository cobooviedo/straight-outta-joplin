import type { Landmark, VehicleConfig } from './types';

export const JOPLIN_BOUNDS = {
  north: 37.145,
  south: 37.025,
  east: -94.42,
  west: -94.59,
} as const;

export const SPAWN_LOCATION = {
  lat: 37.0842,
  lng: -94.5133,
  heading: 180,
} as const;

export const HIGHVIEW_HOUSE_ANCHOR = {
  lat: 37.06827,
  lng: -94.4802,
} as const;

export const LANDMARKS: Landmark[] = [
  {
    id: 'downtown-main',
    name: 'Downtown Main Street',
    shortName: '4th & Main',
    subtitle: 'Historic brick downtown core',
    lat: 37.0842,
    lng: -94.5133,
    heading: 180,
    color: '#ffbe0b',
    radiusMeters: 165,
  },
  {
    id: 'cunningham-park',
    name: 'Cunningham Park',
    shortName: 'Cunningham',
    subtitle: '26th & Maiden Ln memorial park',
    lat: 37.0642,
    lng: -94.52615,
    heading: 92,
    color: '#fb5607',
    radiusMeters: 225,
  },
  {
    id: 'rangeline-corridor',
    name: 'Rangeline Road Corridor',
    shortName: 'Rangeline',
    subtitle: 'Strip plazas & cruiser boulevard',
    lat: 37.0806,
    lng: -94.4773,
    heading: 0,
    color: '#ff006e',
    radiusMeters: 225,
  },
  {
    id: 'route66-mural-park',
    name: 'Route 66 Mural Park',
    shortName: 'Rt 66 Mural',
    subtitle: '7th & Main Mother Road art',
    lat: 37.0826,
    lng: -94.5133,
    heading: 270,
    color: '#00bbf9',
    radiusMeters: 145,
  },
  {
    id: 'schifferdecker-park',
    name: 'Schifferdecker Park',
    shortName: 'Schifferdecker',
    subtitle: 'Westside woods & mineral museum',
    lat: 37.0897,
    lng: -94.5444,
    heading: 250,
    color: '#38b000',
    radiusMeters: 245,
  },
  {
    id: 'grand-falls',
    name: 'Grand Falls',
    shortName: 'Grand Falls',
    subtitle: 'Shoal Creek chert cascade',
    lat: 37.0378,
    lng: -94.5425,
    heading: 185,
    color: '#00f5d4',
    radiusMeters: 265,
  },
  {
    id: 'mssu-campus',
    name: 'Missouri Southern State Univ.',
    shortName: 'MSSU',
    subtitle: 'Lions campus & Newman Rd',
    lat: 37.0947,
    lng: -94.4586,
    heading: 90,
    color: '#9b5de5',
    radiusMeters: 265,
  },
  {
    id: 'highview-2020',
    name: '2020 S Highview Ave',
    shortName: '2020 Highview',
    subtitle: '2007 childhood ranch • [E] Peek',
    lat: 37.06796,
    lng: -94.48032,
    heading: 22,
    color: '#f472b6',
    radiusMeters: 65,
  },
];

export const ROCKET_VAN_CONFIG: VehicleConfig = {
  label: 'Rocket Hippy Van',
  maxSpeed: 34.0,
  boostMaxSpeed: 58.0,
  reverseSpeed: 14.0,
  acceleration: 32,
  deceleration: 14,
  turnRate: 1.98,
  driftGrip: 4.9,
};
