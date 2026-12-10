import type { DeviceState, LocationStatus, Transition } from '../domain/types.ts';

export type TransitionResult =
  | { kind: 'INITIAL'; next: DeviceState }
  | { kind: 'UNCHANGED'; next: DeviceState }
  | { kind: 'TRANSITION'; next: DeviceState; transition: Transition }
  | { kind: 'OUT_OF_ORDER'; next: DeviceState };

/** Função pura: não muta `previous`; devolve o próximo estado e o tipo de evento. */
export function detectTransition(
  identifier: string,
  previous: DeviceState | undefined,
  status: LocationStatus,
  eventTime: Date,
): TransitionResult {
  if (previous === undefined) {
    return { kind: 'INITIAL', next: { status, since: eventTime } };
  }

  if (eventTime.getTime() < previous.since.getTime()) {
    return { kind: 'OUT_OF_ORDER', next: previous };
  }

  if (previous.status === status) {
    return { kind: 'UNCHANGED', next: previous };
  }

  return {
    kind: 'TRANSITION',
    next: { status, since: eventTime },
    transition: {
      identifier,
      from: previous.status,
      to: status,
      startedAt: previous.since,
      endedAt: eventTime,
      durationMs: eventTime.getTime() - previous.since.getTime(),
    },
  };
}
