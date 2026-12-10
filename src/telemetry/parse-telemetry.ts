import type { Telemetry } from '../domain/types.ts';

export type ParseResult = { ok: true; value: Telemetry } | { ok: false; error: string };

/** Aceita number finito ou string não vazia que Number() converte em finito. */
function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function parseTelemetry(raw: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'JSON inválido' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, error: 'payload não é um objeto JSON' };
  }
  const payload = data as Record<string, unknown>;

  const identifier = payload['identifier'];
  if (typeof identifier !== 'string' || identifier.trim() === '') {
    return { ok: false, error: 'identifier ausente ou vazio' };
  }
  const latitude = toFiniteNumber(payload['latitude']);
  if (latitude === null || latitude < -90 || latitude > 90) {
    return { ok: false, error: 'latitude ausente, inválida ou fora de [-90, 90]' };
  }
  const longitude = toFiniteNumber(payload['longitude']);
  if (longitude === null || longitude < -180 || longitude > 180) {
    return { ok: false, error: 'longitude ausente, inválida ou fora de [-180, 180]' };
  }

  return {
    ok: true,
    value: {
      identifier,
      latitude,
      longitude,
      deviceId: toFiniteNumber(payload['device_id']),
      plate: toStringOrNull(payload['plate']),
    },
  };
}
