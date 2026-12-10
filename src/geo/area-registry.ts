import { readFile } from 'node:fs/promises';
import type { Area, Position } from '../domain/types.ts';
import { computeBBox } from './point-in-polygon.ts';

export class AreaConfigError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AreaConfigError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPosition(value: unknown): value is [number, number, ...unknown[]] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function parseRing(raw: unknown, where: string): Position[] {
  if (!Array.isArray(raw)) throw new AreaConfigError(`${where}: anel inválido`);
  if (raw.length < 4) throw new AreaConfigError(`${where}: anel com menos de 4 posições`);
  const ring: Position[] = [];
  for (const point of raw as unknown[]) {
    if (!isPosition(point)) throw new AreaConfigError(`${where}: coordenada não numérica`);
    ring.push([point[0], point[1]]);
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first === undefined || last === undefined || first[0] !== last[0] || first[1] !== last[1]) {
    throw new AreaConfigError(`${where}: anel não fechado`);
  }
  return ring;
}

function parseFeature(raw: unknown, index: number, seen: Map<string, Area>): Area {
  const where = `feature[${String(index)}]`;
  if (!isRecord(raw)) throw new AreaConfigError(`${where}: feature inválida`);
  const props = isRecord(raw['properties']) ? raw['properties'] : {};
  const identifier = props['identifier'];
  if (typeof identifier !== 'string' || identifier === '') {
    throw new AreaConfigError(`${where}: identifier ausente`);
  }
  if (seen.has(identifier)) {
    throw new AreaConfigError(`${where}: identifier duplicado '${identifier}'`);
  }
  const geometry = raw['geometry'];
  if (!isRecord(geometry) || geometry['type'] !== 'Polygon') {
    throw new AreaConfigError(`${where}: geometria deve ser Polygon`);
  }
  const coordinates = geometry['coordinates'];
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    throw new AreaConfigError(`${where}: polígono sem anéis`);
  }
  const rings = (coordinates as unknown[]).map((rawRing) => parseRing(rawRing, where));
  const outer = rings[0];
  if (outer === undefined) throw new AreaConfigError(`${where}: polígono sem anéis`);
  const areaName = props['area_name'];
  const name = typeof areaName === 'string' && areaName !== '' ? areaName : identifier;
  return { identifier, name, rings, bbox: computeBBox(outer) };
}

export class AreaRegistry {
  private readonly areas: Map<string, Area>;

  private constructor(areas: Map<string, Area>) {
    this.areas = areas;
  }

  static fromGeoJson(data: unknown): AreaRegistry {
    if (
      !isRecord(data) ||
      data['type'] !== 'FeatureCollection' ||
      !Array.isArray(data['features'])
    ) {
      throw new AreaConfigError('GeoJSON deve ser uma FeatureCollection');
    }
    if (data['features'].length === 0) throw new AreaConfigError('nenhuma área configurada');
    const areas = new Map<string, Area>();
    (data['features'] as unknown[]).forEach((raw, index) => {
      const area = parseFeature(raw, index, areas);
      areas.set(area.identifier, area);
    });
    return new AreaRegistry(areas);
  }

  static async load(filePath: string): Promise<AreaRegistry> {
    let data: unknown;
    try {
      data = JSON.parse(await readFile(filePath, 'utf8'));
    } catch (error) {
      throw new AreaConfigError(`Não foi possível ler as áreas de ${filePath}`, { cause: error });
    }
    try {
      return AreaRegistry.fromGeoJson(data);
    } catch (error) {
      if (error instanceof AreaConfigError) {
        throw new AreaConfigError(`${filePath}: ${error.message}`, { cause: error });
      }
      throw error;
    }
  }

  find(identifier: string): Area | undefined {
    return this.areas.get(identifier);
  }

  get size(): number {
    return this.areas.size;
  }
}
