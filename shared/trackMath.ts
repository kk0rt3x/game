import type { TrackDef, TrackObstacle, TrackRamp, TrackShortcut } from './types.js';

// Общая математика рельефа и поворотов трассы (используется и сервером, и 3D-рендером)

export function getBaseSlopeY(track: TrackDef, z: number): number {
  return -z * track.slope;
}

// Плавное смещение центра дороги по X на координате Z (изгибы/повороты)
export function getTrackCenterX(track: TrackDef, z: number): number {
  if (!track.curves || track.curves.length === 0) return 0;
  let cx = 0;
  for (const c of track.curves) {
    if (z <= c.zStart || z >= c.zEnd) continue;
    const t = (z - c.zStart) / (c.zEnd - c.zStart);
    // Гладкая C1-волна: 0 на концах, c.amp в центре
    cx += c.amp * 0.5 * (1 - Math.cos(Math.PI * 2 * t));
  }
  return cx;
}

// Производная dX/dZ для визуального угла сегмента дороги
export function getTrackSlopeX(track: TrackDef, z: number): number {
  const eps = 0.5;
  return (getTrackCenterX(track, z + eps) - getTrackCenterX(track, z - eps)) / (2 * eps);
}

export function findShortcutAt(track: TrackDef, worldX: number, z: number): TrackShortcut | null {
  if (!track.shortcuts) return null;
  const cx = getTrackCenterX(track, z);
  for (const sc of track.shortcuts) {
    if (z >= sc.zStart - 2 && z <= sc.zEnd + 2) {
      const scCenter = cx + sc.xOffset;
      // Перекрытие +1.4 м со стороны дороги, чтобы не было щели на стыке!
      if (Math.abs(worldX - scCenter) <= sc.width * 0.5 + 1.4) {
        return sc;
      }
    }
  }
  return null;
}

export function isOverGap(track: TrackDef, worldX: number, z: number): boolean {
  const localX = worldX - getTrackCenterX(track, z);
  for (const g of track.gaps) {
    if (z >= g.zStart && z <= g.zEnd) {
      if (g.bridgeX !== undefined && g.bridgeWidth !== undefined) {
        if (Math.abs(localX - g.bridgeX) <= g.bridgeWidth * 0.5) {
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

export function findRampAt(track: TrackDef, worldX: number, z: number): { ramp: TrackRamp; t: number } | null {
  const localX = worldX - getTrackCenterX(track, z);
  for (const r of track.ramps) {
    if (Math.abs(localX - r.x) <= r.width * 0.5 && z >= r.z && z <= r.z + r.length) {
      const t = (z - r.z) / r.length;
      return { ramp: r, t };
    }
  }
  return null;
}

export function isOnBoostPad(track: TrackDef, worldX: number, z: number): boolean {
  const sc = findShortcutAt(track, worldX, z);
  if (sc?.hasBoost) return true;

  const localX = worldX - getTrackCenterX(track, z);
  for (const b of track.boostPads) {
    if (Math.abs(localX - b.x) <= b.width * 0.5 && z >= b.z && z <= b.z + b.length) {
      return true;
    }
  }
  return false;
}

// Возвращает высоту дороги под мировой точкой (worldX, z), либо null если под машиной пропасть
export function getSurfaceY(track: TrackDef, worldX: number, z: number): number | null {
  // Боковой шорткат всегда даёт опору (чуть приподнят для зрелищности)
  const sc = findShortcutAt(track, worldX, z);
  if (sc) {
    return getBaseSlopeY(track, z) + 0.15;
  }

  const localX = worldX - getTrackCenterX(track, z);
  if (!track.hasGuardrails && Math.abs(localX) > track.halfWidth + 0.6) {
    return null;
  }
  const rampHit = findRampAt(track, worldX, z);
  if (rampHit) {
    return getBaseSlopeY(track, z) + rampHit.t * rampHit.ramp.height;
  }
  if (isOverGap(track, worldX, z)) {
    return null;
  }
  return getBaseSlopeY(track, z);
}

// Актуальная мировая позиция препятствия (для движущихся балок sweeper)
export function getObstaclePos(
  track: TrackDef,
  obs: TrackObstacle,
  raceTime: number,
): { x: number; y: number; z: number } {
  const cx = getTrackCenterX(track, obs.z);
  const localX =
    obs.kind === 'sweeper' && obs.swingRange && obs.swingSpeed
      ? obs.x + Math.sin(raceTime * obs.swingSpeed + (obs.phase ?? 0)) * obs.swingRange
      : obs.x;
  const y = getBaseSlopeY(track, obs.z);
  return { x: cx + localX, y, z: obs.z };
}
