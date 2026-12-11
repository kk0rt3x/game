import type { TrackDef, TrackObstacle, TrackRamp } from './types.js';

// Общая математика рельефа трассы (используется и сервером, и 3D-рендером)

export function getBaseSlopeY(track: TrackDef, z: number): number {
  return -z * track.slope;
}

export function isOverGap(track: TrackDef, x: number, z: number): boolean {
  for (const g of track.gaps) {
    if (z >= g.zStart && z <= g.zEnd) {
      if (g.bridgeX !== undefined && g.bridgeWidth !== undefined) {
        if (Math.abs(x - g.bridgeX) <= g.bridgeWidth * 0.5) {
          return false;
        }
      }
      return true;
    }
  }
  return false;
}

export function isOnIce(track: TrackDef, z: number): boolean {
  for (const iz of track.iceZones) {
    if (z >= iz.zStart && z <= iz.zEnd) return true;
  }
  return false;
}

export function findRampAt(track: TrackDef, x: number, z: number): { ramp: TrackRamp; t: number } | null {
  for (const r of track.ramps) {
    if (Math.abs(x - r.x) <= r.width * 0.5 && z >= r.z && z <= r.z + r.length) {
      const t = (z - r.z) / r.length;
      return { ramp: r, t };
    }
  }
  return null;
}

export function isOnBoostPad(track: TrackDef, x: number, z: number): boolean {
  for (const b of track.boostPads) {
    if (Math.abs(x - b.x) <= b.width * 0.5 && z >= b.z && z <= b.z + b.length) {
      return true;
    }
  }
  return false;
}

// Возвращает высоту дороги под точкой (x, z), либо null если под машиной пропасть
export function getSurfaceY(track: TrackDef, x: number, z: number): number | null {
  if (!track.hasGuardrails && Math.abs(x) > track.halfWidth + 0.6) {
    return null;
  }
  const rampHit = findRampAt(track, x, z);
  if (rampHit) {
    return getBaseSlopeY(track, z) + rampHit.t * rampHit.ramp.height;
  }
  if (isOverGap(track, x, z)) {
    return null;
  }
  return getBaseSlopeY(track, z);
}

// Актуальная позиция препятствия (для движущихся балок sweeper)
export function getObstaclePos(track: TrackDef, obs: TrackObstacle, raceTime: number): { x: number; y: number; z: number } {
  const x =
    obs.kind === 'sweeper' && obs.swingRange && obs.swingSpeed
      ? obs.x + Math.sin(raceTime * obs.swingSpeed + (obs.phase ?? 0)) * obs.swingRange
      : obs.x;
  const y = getBaseSlopeY(track, obs.z);
  return { x, y, z: obs.z };
}
