import type { DeviceState } from '../domain/types.ts';

/** Estado em memória por dispositivo (perdido ao reiniciar o processo). */
export class DeviceStateStore {
  private readonly states = new Map<string, DeviceState>();

  get(identifier: string): DeviceState | undefined {
    return this.states.get(identifier);
  }

  set(identifier: string, state: DeviceState): void {
    this.states.set(identifier, state);
  }

  get size(): number {
    return this.states.size;
  }
}
