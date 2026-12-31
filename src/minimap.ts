import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { JOPLIN_BOUNDS, LANDMARKS, SPAWN_LOCATION } from './constants';
import { toRadians } from './geo';
import type { Landmark, LatLngLiteral } from './types';

function computeConePolygon(origin: LatLngLiteral, headingDeg: number, rangeMeters: number, halfAngleDeg = 28): L.LatLngExpression[] {
  const points: L.LatLngExpression[] = [[origin.lat, origin.lng]];
  const cosLat = Math.cos(toRadians(origin.lat));
  const steps = 10;

  for (let i = 0; i <= steps; i++) {
    const angleDeg = headingDeg - halfAngleDeg + (i / steps) * halfAngleDeg * 2;
    const rad = toRadians(angleDeg);
    const dLat = (Math.cos(rad) * rangeMeters) / 111320;
    const dLng = (Math.sin(rad) * rangeMeters) / (111320 * cosLat);
    points.push([origin.lat + dLat, origin.lng + dLng]);
  }
  return points;
}

export class JoplinMinimap {
  private readonly map: L.Map;
  private readonly playerMarker: L.CircleMarker;
  private readonly headingCone: L.Polygon;
  private readonly landmarkMarkers = new Map<string, L.CircleMarker>();
  private currentPos: LatLngLiteral = { lat: SPAWN_LOCATION.lat, lng: SPAWN_LOCATION.lng };
  private currentHeading: number = SPAWN_LOCATION.heading;
  private expanded = false;

  constructor(
    container: HTMLElement,
    onTeleport: (pos: LatLngLiteral, heading?: number) => void,
    visitedIds: string[],
  ) {
    const bounds = L.latLngBounds(
      [JOPLIN_BOUNDS.south, JOPLIN_BOUNDS.west],
      [JOPLIN_BOUNDS.north, JOPLIN_BOUNDS.east],
    );

    this.map = L.map(container, {
      center: [SPAWN_LOCATION.lat, SPAWN_LOCATION.lng],
      zoom: 13,
      minZoom: 12,
      maxZoom: 18,
      maxBounds: bounds.pad(0.08),
      maxBoundsViscosity: 0.9,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OSM',
    }).addTo(this.map);

    // Subtle Joplin city boundary rectangle
    L.rectangle(bounds, {
      color: '#111111',
      weight: 2,
      dashArray: '6 4',
      fill: false,
      interactive: false,
    }).addTo(this.map);

    // Heading cone
    this.headingCone = L.polygon(computeConePolygon(this.currentPos, this.currentHeading, 360), {
      color: '#ff006e',
      weight: 1.5,
      fillColor: '#ffbe0b',
      fillOpacity: 0.42,
      interactive: false,
    }).addTo(this.map);

    // Landmark pins
    const visitedSet = new Set(visitedIds);
    for (const lm of LANDMARKS) {
      const marker = L.circleMarker([lm.lat, lm.lng], {
        radius: 7,
        color: '#111111',
        weight: 2.5,
        fillColor: visitedSet.has(lm.id) ? '#38b000' : lm.color,
        fillOpacity: 0.95,
      })
        .addTo(this.map)
        .bindTooltip(`<b>${lm.shortName}</b><br/>${lm.subtitle}`, { direction: 'top', offset: [0, -6] });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        onTeleport({ lat: lm.lat, lng: lm.lng }, lm.heading);
      });
      this.landmarkMarkers.set(lm.id, marker);
    }

    // Live player GPS dot
    this.playerMarker = L.circleMarker([SPAWN_LOCATION.lat, SPAWN_LOCATION.lng], {
      radius: 7.5,
      color: '#ffffff',
      weight: 3,
      fillColor: '#ff006e',
      fillOpacity: 1,
    }).addTo(this.map);

    // Click any road to teleport
    this.map.on('click', (ev: L.LeafletMouseEvent) => {
      onTeleport({ lat: ev.latlng.lat, lng: ev.latlng.lng });
    });
  }

  public updatePlayer(pos: LatLngLiteral, heading: number, follow = true): void {
    this.currentPos = pos;
    this.currentHeading = heading;
    this.playerMarker.setLatLng([pos.lat, pos.lng]);
    const coneRange = this.expanded ? 520 : 320;
    this.headingCone.setLatLngs(computeConePolygon(pos, heading, coneRange));
    if (follow && !this.expanded) {
      this.map.panTo([pos.lat, pos.lng], { animate: true, duration: 0.35 });
    }
  }

  public updateHeading(heading: number): void {
    this.currentHeading = heading;
    const coneRange = this.expanded ? 520 : 320;
    this.headingCone.setLatLngs(computeConePolygon(this.currentPos, heading, coneRange));
  }

  public updateVisitedLandmarks(visitedIds: string[], landmarks: Landmark[] = LANDMARKS): void {
    const visitedSet = new Set(visitedIds);
    for (const lm of landmarks) {
      const marker = this.landmarkMarkers.get(lm.id);
      if (!marker) continue;
      marker.setStyle({
        fillColor: visitedSet.has(lm.id) ? '#38b000' : lm.color,
        radius: visitedSet.has(lm.id) ? 8 : 7,
      });
    }
  }

  public setExpanded(expanded: boolean): void {
    this.expanded = expanded;
    window.setTimeout(() => {
      this.map.invalidateSize({ animate: false });
      if (expanded) {
        this.map.fitBounds(
          L.latLngBounds(
            [JOPLIN_BOUNDS.south, JOPLIN_BOUNDS.west],
            [JOPLIN_BOUNDS.north, JOPLIN_BOUNDS.east],
          ),
          { padding: [16, 16] },
        );
      } else {
        this.map.setView([this.currentPos.lat, this.currentPos.lng], 14, { animate: false });
      }
      this.updateHeading(this.currentHeading);
    }, 60);
  }
}
