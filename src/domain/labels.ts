import type { LocationStatus } from './types.ts';

export function statusLabel(status: LocationStatus): 'DENTRO' | 'FORA' {
  return status === 'INSIDE' ? 'DENTRO' : 'FORA';
}

/** Rótulo do movimento que leva ao estado `to`. */
export function movementLabel(to: LocationStatus): 'ENTRADA' | 'SAIDA' {
  return to === 'INSIDE' ? 'ENTRADA' : 'SAIDA';
}
