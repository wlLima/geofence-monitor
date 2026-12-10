import type { Area, BBox, Position } from '../domain/types.ts';

const COLLINEAR_EPSILON = 1e-12;

export function computeBBox(ring: Position[]): BBox {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLon, minLat, maxLon, maxLat];
}

/** Ponto sobre o segmento start-end (colinear dentro de uma tolerância e dentro da caixa do segmento). */
export function isOnSegment(point: Position, start: Position, end: Position): boolean {
  const [pointLon, pointLat] = point;
  const [startLon, startLat] = start;
  const [endLon, endLat] = end;

  const cross =
    (endLon - startLon) * (pointLat - startLat) - (endLat - startLat) * (pointLon - startLon);
  if (Math.abs(cross) > COLLINEAR_EPSILON) return false;

  return (
    pointLon >= Math.min(startLon, endLon) &&
    pointLon <= Math.max(startLon, endLon) &&
    pointLat >= Math.min(startLat, endLat) &&
    pointLat <= Math.max(startLat, endLat)
  );
}

export function locateInRing(ring: Position[], point: Position): 'INSIDE' | 'OUTSIDE' | 'BOUNDARY' {
  const [pointLon, pointLat] = point;
  let inside = false;
  for (let i = 0; i < ring.length - 1; i++) {
    const start = ring[i];
    const end = ring[i + 1];
    if (start === undefined || end === undefined) continue;
    if (isOnSegment(point, start, end)) return 'BOUNDARY';

    const [startLon, startLat] = start;
    const [endLon, endLat] = end;
    if (startLat > pointLat !== endLat > pointLat) {
      const crossingLon =
        startLon + ((pointLat - startLat) * (endLon - startLon)) / (endLat - startLat);
      if (pointLon < crossingLon) inside = !inside;
    }
  }
  return inside ? 'INSIDE' : 'OUTSIDE';
}

function isOutsideBBox(point: Position, bbox: BBox): boolean {
  const [pointLon, pointLat] = point;
  const [minLon, minLat, maxLon, maxLat] = bbox;
  return pointLon < minLon || pointLon > maxLon || pointLat < minLat || pointLat > maxLat;
}

export function containsPoint(area: Pick<Area, 'rings' | 'bbox'>, point: Position): boolean {
  if (isOutsideBBox(point, area.bbox)) return false;

  const [outer, ...holes] = area.rings;
  if (outer === undefined) return false;
  const outerResult = locateInRing(outer, point);
  if (outerResult === 'OUTSIDE') return false;
  if (outerResult === 'BOUNDARY') return true;

  for (const hole of holes) {
    if (locateInRing(hole, point) === 'INSIDE') return false;
  }
  return true;
}
