export interface RawMessage {
  value: string;
  timestamp: Date;
}

/** Coordenada GeoJSON: sempre [longitude, latitude]. */
export type Position = [longitude: number, latitude: number];

export type LocationStatus = 'INSIDE' | 'OUTSIDE';

export type BBox = [minLon: number, minLat: number, maxLon: number, maxLat: number];

export interface Area {
  identifier: string;
  name: string;
  rings: Position[][];
  bbox: BBox;
}

export interface Telemetry {
  identifier: string;
  latitude: number;
  longitude: number;
  deviceId: number | null;
  plate: string | null;
}

export interface DeviceState {
  status: LocationStatus;
  since: Date;
}

export interface Transition {
  identifier: string;
  from: LocationStatus;
  to: LocationStatus;
  startedAt: Date;
  endedAt: Date;
  durationMs: number;
}
