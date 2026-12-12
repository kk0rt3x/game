import type { DownhillEngine } from './engine.js';
import { SeededRng } from './rng.js';
import { getObstaclePos, getTrackCenterX } from './trackMath.js';
import type { PlayerInput, RacerState } from './types.js';

// ИИ-боты для гонщиков: объезжают пропасти и препятствия, охотятся за ящиками и бустами, применяют гаджеты
export class DownhillBotAI {
  private rng: SeededRng;
  private gadgetDelay = new Map<string, number>();

  constructor(seed = Date.now() + 31) {
    this.rng = new SeededRng(seed);
  }

  public tick(engine: DownhillEngine, dt: number): void {
    const snap = engine.getSnapshot();
    if (snap.phase !== 'racing' || snap.paused) return;
    const track = engine.getTrack();

    for (const bot of snap.racers) {
      if (!bot.isBot || bot.finished || bot.respawnTimer > 0) continue;

      const lookCx = getTrackCenterX(track, bot.z + 16);
      let desiredX = lookCx;

      // 1. Если впереди пропасть — целимся либо в трамплин перед ней, либо в мост
      let gapTarget: number | null = null;
      for (const g of track.gaps) {
        if (g.zStart > bot.z && g.zStart - bot.z < 55) {
          const gCx = getTrackCenterX(track, g.zStart);
          const ramp = track.ramps.find((rmp) => rmp.z + rmp.length <= g.zStart + 6 && g.zStart - rmp.z < 40);
          if (ramp && Math.abs(bot.x - (gCx + ramp.x)) < 10) {
            gapTarget = gCx + ramp.x;
          } else if (g.bridgeX !== undefined) {
            gapTarget = gCx + g.bridgeX;
          }
          break;
        }
      }

      if (gapTarget !== null) {
        desiredX = gapTarget;
      } else {
        // 2. Иначе ищем ближайший ящик или буст-панель впереди
        let bestTarget: number | null = null;
        let bestDist = 48;

        if (!bot.gadget) {
          for (const c of snap.crates) {
            if (c.respawnTimer > 0) continue;
            const dz = c.z - bot.z;
            if (dz > 4 && dz < bestDist) {
              bestDist = dz;
              bestTarget = c.x;
            }
          }
        }
        if (bestTarget === null) {
          for (const b of track.boostPads) {
            const dz = b.z - bot.z;
            if (dz > 4 && dz < 45) {
              bestTarget = getTrackCenterX(track, b.z) + b.x;
              break;
            }
          }
        }
        desiredX = bestTarget ?? lookCx + Math.sin(snap.raceTime * 0.6 + bot.place) * (track.halfWidth * 0.3);
      }

      // 3. Объезд ближайшего препятствия
      for (const obs of track.obstacles) {
        const dz = obs.z - bot.z;
        if (dz > 0 && dz < 26) {
          const pos = getObstaclePos(track, obs, snap.raceTime);
          if (Math.abs(desiredX - pos.x) < obs.radius + 3.0) {
            desiredX = pos.x >= lookCx ? pos.x - obs.radius - 4.2 : pos.x + obs.radius + 4.2;
          }
        }
      }

      // Держимся внутри безопасных краёв извилистой дороги
      const safeEdge = track.halfWidth - 2.6;
      desiredX = Math.max(lookCx - safeEdge, Math.min(lookCx + safeEdge, desiredX));

      const dx = desiredX - bot.x;
      const steer = Math.max(-1, Math.min(1, dx * 0.25));

      // 4. Умное применение гаджета
      let useGadget = false;
      if (bot.gadget) {
        const left = (this.gadgetDelay.get(bot.id) ?? this.rng.range(0.7, 2.2)) - dt;
        if (left <= 0) {
          useGadget = this.shouldUseGadget(bot, snap.racers);
          if (useGadget) {
            this.gadgetDelay.delete(bot.id);
          } else {
            this.gadgetDelay.set(bot.id, 0.4);
          }
        } else {
          this.gadgetDelay.set(bot.id, left);
        }
      }

      const input: PlayerInput = {
        throttle: 1,
        steer,
        useGadget,
        jump: false,
        drift: Math.abs(steer) > 0.75,
      };
      engine.setInput(bot.id, input);
    }
  }

  private shouldUseGadget(bot: RacerState, racers: RacerState[]): boolean {
    if (!bot.gadget) return false;
    if (bot.gadget === 'nitro' || bot.gadget === 'laser') return true;
    if (bot.gadget === 'mine') {
      return racers.some((r) => r.id !== bot.id && bot.z - r.z > 3 && bot.z - r.z < 28);
    }
    if (bot.gadget === 'shockwave') {
      return racers.some((r) => r.id !== bot.id && Math.hypot(r.x - bot.x, r.z - bot.z) < 10);
    }
    if (bot.gadget === 'rocket' || bot.gadget === 'harpoon') {
      return racers.some((r) => r.id !== bot.id && r.z - bot.z > 4 && r.z - bot.z < 45);
    }
    return true;
  }
}
