import { VEHICLES } from './config.js';
import type { BuildSlotId, ModuleId, VehicleBuild, VehicleTypeId } from './types.js';

export const MAX_BUILD_BUDGET = 10;

export interface ModuleDef {
  id: ModuleId;
  slot: BuildSlotId;
  name: string;
  cost: number;
  weight: number;
  desc: string;
}

export const BUILD_MODULES: Record<ModuleId, ModuleDef> = {
  none: { id: 'none', slot: 'front', name: 'Пусто', cost: 0, weight: 0, desc: 'Снять деталь — меньше вес' },

  // Нос
  ram_plow: { id: 'ram_plow', slot: 'front', name: 'Таран-ковш', cost: 3, weight: 0.35, desc: 'Сносит врагов и стены без торможения' },
  spike_bumper: { id: 'spike_bumper', slot: 'front', name: 'Шипованный бампер', cost: 2, weight: 0.15, desc: '+22 урона при лобовом ударе' },

  // Корма
  turbo_jet: { id: 'turbo_jet', slot: 'rear', name: 'Турбина', cost: 3, weight: 0.18, desc: '+14% макс. скорость и +24% разгон' },
  double_boost: { id: 'double_boost', slot: 'rear', name: 'Бак нитро', cost: 3, weight: 0.2, desc: 'Авто-рывок каждые 9 с и +40% к бустам' },

  // Крыша
  spoiler: { id: 'spoiler', slot: 'top', name: 'Спойлер', cost: 2, weight: 0.08, desc: '+22% управляемость в поворотах' },
  steel_cage: { id: 'steel_cage', slot: 'top', name: 'Каркас брони', cost: 2, weight: 0.28, desc: '+40% прочность кузова' },
  magnet_crate: { id: 'magnet_crate', slot: 'top', name: 'Магнит ящиков', cost: 2, weight: 0.1, desc: 'Подбор ящиков с дистанции 2.5x' },

  // Борта (левый и правый)
  glider_wing: { id: 'glider_wing', slot: 'sideL', name: 'Крыло', cost: 2, weight: 0.06, desc: 'Планирование и ускорение в воздухе' },
  side_spikes: { id: 'side_spikes', slot: 'sideL', name: 'Шипы', cost: 2, weight: 0.12, desc: '+16 урона при боковом контакте' },
  armor_plate: { id: 'armor_plate', slot: 'sideL', name: 'Бронеплита', cost: 1, weight: 0.22, desc: '+22% прочность и масса тарана' },

  // Ходовая
  wheels_std: { id: 'wheels_std', slot: 'wheels', name: 'Стандарт', cost: 0, weight: 0, desc: 'Сбалансированные колёса' },
  wheels_spring: { id: 'wheels_spring', slot: 'wheels', name: 'Пружины', cost: 2, weight: 0.05, desc: 'Прыжок на Space и +30% трамплины' },
  wheels_ski: { id: 'wheels_ski', slot: 'wheels', name: 'Лыжи', cost: 2, weight: -0.08, desc: '+8% скорость и ход по льду' },
  wheels_monster: { id: 'wheels_monster', slot: 'wheels', name: 'Монстр-шины', cost: 3, weight: 0.25, desc: '+22% зацеп и +18% прочность' },
};

export const SLOT_OPTIONS: Record<BuildSlotId, ModuleId[]> = {
  front: ['none', 'ram_plow', 'spike_bumper'],
  rear: ['none', 'turbo_jet', 'double_boost'],
  top: ['none', 'spoiler', 'steel_cage', 'magnet_crate'],
  sideL: ['none', 'glider_wing', 'side_spikes', 'armor_plate'],
  sideR: ['none', 'glider_wing', 'side_spikes', 'armor_plate'],
  wheels: ['wheels_std', 'wheels_spring', 'wheels_ski', 'wheels_monster'],
};

export const SLOT_LABELS: Record<BuildSlotId, string> = {
  front: 'Нос',
  rear: 'Корма',
  top: 'Крыша',
  sideL: 'Левый борт',
  sideR: 'Правый борт',
  wheels: 'Ходовая',
};

export function createDefaultBuild(chassis: VehicleTypeId = 'bathtub'): VehicleBuild {
  return {
    chassis,
    front: 'none',
    rear: 'turbo_jet',
    top: 'spoiler',
    sideL: 'none',
    sideR: 'none',
    wheels: 'wheels_std',
  };
}

export function createEmptyBuild(chassis: VehicleTypeId = 'bathtub'): VehicleBuild {
  return {
    chassis,
    front: 'none',
    rear: 'none',
    top: 'none',
    sideL: 'none',
    sideR: 'none',
    wheels: 'wheels_std',
  };
}

export interface ComputedBuildStats {
  cost: number;
  overBudget: boolean;
  weight: number;
  speedMult: number;
  accelMult: number;
  steerMult: number;
  hpMult: number;
  ramPower: number;
  wingCount: number; // 0, 1, 2
  hasJump: boolean;
  hasMagnet: boolean;
  hasAutoBoost: boolean;
  hasRamPlow: boolean;
  spikeBonusDmg: number;
  iceBonus: boolean;
}

export function computeBuildStats(build: VehicleBuild): ComputedBuildStats {
  const v = VEHICLES[build.chassis];
  const mods: ModuleId[] = [build.front, build.rear, build.top, build.sideL, build.sideR, build.wheels];

  let cost = 0;
  let extraWeight = 0;
  for (const m of mods) {
    const def = BUILD_MODULES[m];
    if (def) {
      cost += def.cost;
      extraWeight += def.weight;
    }
  }

  const weight = Math.max(0.65, v.weight + extraWeight);
  // Тяжёлые детали дают таран, но чуть замедляют разгон — есть реальный смысл снимать лишнее!
  const weightPenalty = Math.max(0, (weight - 1.0) * 0.14);

  let speedMult = v.speedMult - weightPenalty * 0.45;
  let accelMult = v.accelMult - weightPenalty;
  let steerMult = v.steerMult - weightPenalty * 0.4;
  let hpMult = v.hpMult;
  let ramPower = weight;
  let wingCount = 0;
  let spikeBonusDmg = 0;

  if (build.front === 'ram_plow') ramPower *= 1.55;
  if (build.front === 'spike_bumper') spikeBonusDmg += 22;

  if (build.rear === 'turbo_jet') {
    speedMult *= 1.14;
    accelMult *= 1.24;
  }

  if (build.top === 'spoiler') steerMult *= 1.22;
  if (build.top === 'steel_cage') hpMult *= 1.4;

  for (const s of [build.sideL, build.sideR]) {
    if (s === 'glider_wing') wingCount++;
    if (s === 'side_spikes') spikeBonusDmg += 16;
    if (s === 'armor_plate') hpMult *= 1.22;
  }

  if (build.wheels === 'wheels_ski') speedMult *= 1.08;
  if (build.wheels === 'wheels_monster') {
    steerMult *= 1.22;
    hpMult *= 1.18;
  }

  return {
    cost,
    overBudget: cost > MAX_BUILD_BUDGET,
    weight,
    speedMult: Math.max(0.75, speedMult),
    accelMult: Math.max(0.7, accelMult),
    steerMult: Math.max(0.7, steerMult),
    hpMult,
    ramPower,
    wingCount,
    hasJump: build.wheels === 'wheels_spring',
    hasMagnet: build.top === 'magnet_crate',
    hasAutoBoost: build.rear === 'double_boost',
    hasRamPlow: build.front === 'ram_plow',
    spikeBonusDmg,
    iceBonus: build.wheels === 'wheels_ski',
  };
}

export function sanitizeBuild(raw: unknown, fallbackChassis: VehicleTypeId = 'bathtub'): VehicleBuild {
  const def = createDefaultBuild(fallbackChassis);
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<VehicleBuild>;
  const chassis: VehicleTypeId =
    r.chassis && r.chassis in VEHICLES ? r.chassis : fallbackChassis;

  const pick = <T extends ModuleId>(slot: BuildSlotId, val: unknown, fb: T): T =>
    typeof val === 'string' && SLOT_OPTIONS[slot].includes(val as ModuleId) ? (val as T) : fb;

  const candidate: VehicleBuild = {
    chassis,
    front: pick('front', r.front, 'none'),
    rear: pick('rear', r.rear, 'none'),
    top: pick('top', r.top, 'none'),
    sideL: pick('sideL', r.sideL, 'none'),
    sideR: pick('sideR', r.sideR, 'none'),
    wheels: pick('wheels', r.wheels, 'wheels_std'),
  };

  if (computeBuildStats(candidate).overBudget) {
    return createDefaultBuild(chassis);
  }
  return candidate;
}
