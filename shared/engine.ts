import {
  computeBuildStats,
  createDefaultBuild,
  SLOT_OPTIONS,
} from './buildStats.js';
import { BOT_NAMES, GAME_CONFIG, GADGETS, UPGRADES } from './config.js';
import { SeededRng } from './rng.js';
import {
  findRampAt,
  getBaseSlopeY,
  getObstaclePos,
  getSurfaceY,
  getTrackCenterX,
  isOnBoostPad,
  isOnIce,
} from './trackMath.js';
import { getTrackByIndex } from './tracks/index.js';
import type {
  CrateLiveState,
  DraftChoiceState,
  GadgetId,
  GameEvent,
  GameEventType,
  GameMode,
  GameSnapshot,
  HarpoonBeamState,
  KillFeedEntry,
  LaserStrikeState,
  MatchPhase,
  MineState,
  PartSlot,
  PlayerInput,
  ProjectileState,
  RacerState,
  RoundMutatorId,
  TeamId,
  TrackDef,
  UpgradeId,
  VehicleBuild,
  VehicleTypeId,
} from './types.js';

const ALL_UPGRADES: UpgradeId[] = [
  'ram_plow',
  'glider_wings',
  'turbo_jet',
  'steel_cage',
  'spring_wheels',
  'magnet_crate',
  'spike_bumpers',
  'double_boost',
];
const ALL_VEHICLES: VehicleTypeId[] = ['bathtub', 'sofa', 'cart', 'coffin'];
const ALL_PARTS: PartSlot[] = ['roof', 'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'];
const PLAYER_COLORS = [
  '#ff5252',
  '#38b6ff',
  '#ffd15c',
  '#52e07a',
  '#c77dff',
  '#ff8c42',
  '#00e5c3',
  '#ff6eb4',
];

const MUTATOR_LABELS: Record<RoundMutatorId, string> = {
  normal: '',
  low_grav: 'Лунная гравитация',
  rocket_party: 'Ракетный хаос',
  turbo_madness: 'Турбо-режим',
  ice_age: 'Сплошной лёд',
};
const RANDOM_MUTATORS: RoundMutatorId[] = ['low_grav', 'rocket_party', 'turbo_madness', 'ice_age'];

export interface RacerSetup {
  id: string;
  name: string;
  vehicle: VehicleTypeId;
  build?: VehicleBuild;
  isBot: boolean;
  team?: TeamId | null;
}

export class DownhillEngine {
  private rng: SeededRng;
  private mode: GameMode;
  private phase: MatchPhase = 'countdown';
  private paused = false;
  private roundIndex = 0;
  private totalRounds: number = GAME_CONFIG.TOTAL_ROUNDS;
  private track: TrackDef;
  private mutator: RoundMutatorId = 'normal';
  private rocketRainTimer = 0;

  private phaseTimer: number = GAME_CONFIG.COUNTDOWN_SEC;
  private raceTime = 0;
  private simTime = 0;
  private firstFinishTime: number | null = null;
  private finishCounter = 0;
  private lastCountdownInt = 4;

  private racers: RacerState[] = [];
  private inputs = new Map<string, PlayerInput>();
  private crates: CrateLiveState[] = [];
  private projectiles: ProjectileState[] = [];
  private mines: MineState[] = [];
  private lasers: LaserStrikeState[] = [];
  private harpoons: HarpoonBeamState[] = [];
  private brokenWalls = new Set<string>();
  private draftChoices: DraftChoiceState[] = [];
  private teamScores: [number, number] = [0, 0];

  private events: GameEvent[] = [];
  private feed: KillFeedEntry[] = [];
  private nextId = 1;

  constructor(
    setups: RacerSetup[],
    mode: GameMode = 'ffa',
    seed = Date.now(),
    totalRounds: number = GAME_CONFIG.TOTAL_ROUNDS,
  ) {
    this.rng = new SeededRng(seed);
    this.mode = mode;
    this.totalRounds = Math.max(1, Math.min(5, totalRounds));
    this.track = getTrackByIndex(0);

    setups.forEach((s, idx) => {
      const build = s.build ?? (s.isBot ? this.rollBotBuild(s.vehicle) : createDefaultBuild(s.vehicle));
      const stats = computeBuildStats(build);
      const team: TeamId | null =
        mode === 'teams2v2' ? (s.team ?? ((idx % 2) as TeamId)) : null;
      const colorHex =
        team === 0 ? '#38b6ff' : team === 1 ? '#ff5252' : PLAYER_COLORS[idx % PLAYER_COLORS.length];

      this.racers.push({
        id: s.id,
        name: s.name,
        isBot: s.isBot,
        team,
        vehicle: build.chassis,
        build,
        colorHex,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        grounded: true,
        airTime: 0,
        doingTrick: false,
        hp: Math.round(GAME_CONFIG.MAX_HP * stats.hpMult),
        maxHp: Math.round(GAME_CONFIG.MAX_HP * stats.hpMult),
        brokenParts: [],
        respawnTimer: 0,
        invulnTimer: 0,
        boostTimer: 0,
        nitroTimer: 0,
        stunTimer: 0,
        autoBoostTimer: 0,
        driftCharge: 0,
        dashCooldown: 0,
        dashTimer: 0,
        tumbling: false,
        gadget: null,
        upgrades: [],
        place: idx + 1,
        finished: false,
        finishTime: null,
        finishOrder: null,
        score: 0,
        kills: 0,
      });
    });

    this.setupRound(0);
  }

  private rollBotBuild(chassis: VehicleTypeId): VehicleBuild {
    const b = createDefaultBuild(chassis);
    b.front = this.rng.pick(SLOT_OPTIONS.front) as VehicleBuild['front'];
    b.rear = this.rng.pick(SLOT_OPTIONS.rear) as VehicleBuild['rear'];
    b.top = this.rng.pick(SLOT_OPTIONS.top) as VehicleBuild['top'];
    const side = this.rng.pick(SLOT_OPTIONS.sideL) as VehicleBuild['sideL'];
    b.sideL = side;
    b.sideR = side;
    b.wheels = this.rng.pick(SLOT_OPTIONS.wheels) as VehicleBuild['wheels'];
    if (computeBuildStats(b).overBudget) {
      b.sideL = 'none';
      b.sideR = 'none';
    }
    if (computeBuildStats(b).overBudget) {
      b.front = 'none';
    }
    return b;
  }

  public static createSoloSetups(
    playerName: string,
    vehicle: VehicleTypeId,
    mode: GameMode,
    botCount: number,
    seed = Date.now(),
    playerBuild?: VehicleBuild,
  ): RacerSetup[] {
    const rng = new SeededRng(seed);
    const totalBots =
      mode === 'duel' ? 1 : mode === 'teams2v2' ? 3 : Math.max(1, Math.min(7, botCount));
    const names = rng.shuffle(BOT_NAMES);
    const setups: RacerSetup[] = [
      {
        id: 'player1',
        name: playerName.trim() || 'Игрок',
        vehicle: playerBuild?.chassis ?? vehicle,
        build: playerBuild,
        isBot: false,
        team: mode === 'teams2v2' ? 0 : null,
      },
    ];
    for (let i = 0; i < totalBots; i++) {
      setups.push({
        id: `bot_${i + 1}`,
        name: names[i % names.length],
        vehicle: ALL_VEHICLES[Math.floor(rng.next() * ALL_VEHICLES.length)],
        isBot: true,
        team: mode === 'teams2v2' ? (((i + 1) % 2) as TeamId) : null,
      });
    }
    return setups;
  }

  private setupRound(roundIdx: number): void {
    this.roundIndex = roundIdx;
    this.track = getTrackByIndex(roundIdx);
    this.mutator = roundIdx === 0 ? 'normal' : this.rng.pick(RANDOM_MUTATORS);
    this.rocketRainTimer = 5.0;
    this.phase = 'countdown';
    this.phaseTimer = GAME_CONFIG.COUNTDOWN_SEC;
    this.lastCountdownInt = 4;
    this.raceTime = 0;
    this.firstFinishTime = null;
    this.finishCounter = 0;
    this.projectiles = [];
    this.mines = [];
    this.lasers = [];
    this.harpoons = [];
    this.brokenWalls.clear();
    this.draftChoices = [];

    // Расставляем ящики с гаджетами с учётом поворотов трассы
    this.crates = this.track.crates.map((c) => ({
      id: c.id,
      x: getTrackCenterX(this.track, c.z) + c.x,
      y: getBaseSlopeY(this.track, c.z) + 1.2,
      z: c.z,
      respawnTimer: 0,
    }));

    // Расставляем машины на стартовой решётке (отстающие в общем зачёте чуть впереди)
    const ordered = [...this.racers].sort((a, b) => a.score - b.score);
    const cols = Math.min(4, ordered.length);
    ordered.forEach((r, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const spacingX = 4.6;
      const startX = (col - (cols - 1) / 2) * spacingX;
      const startZ = 8 - row * 5.2;
      const bStats = computeBuildStats(r.build);
      const hpMult = r.upgrades.includes('steel_cage') ? 1.45 : 1.0;

      r.x = startX;
      r.z = startZ;
      r.y = getBaseSlopeY(this.track, startZ);
      r.vx = 0;
      r.vy = 0;
      r.vz = 0;
      r.yaw = 0;
      r.pitch = -Math.atan(this.track.slope);
      r.roll = 0;
      r.grounded = true;
      r.airTime = 0;
      r.doingTrick = false;
      r.maxHp = Math.round(GAME_CONFIG.MAX_HP * bStats.hpMult * hpMult);
      r.hp = r.maxHp;
      r.brokenParts = [];
      r.respawnTimer = 0;
      r.invulnTimer = 1.5;
      r.boostTimer = 0;
      r.nitroTimer = 0;
      r.stunTimer = 0;
      r.autoBoostTimer = 0;
      r.driftCharge = 0;
      r.dashCooldown = 0;
      r.dashTimer = 0;
      r.tumbling = false;
      r.gadget = null;
      r.finished = false;
      r.finishTime = null;
      r.finishOrder = null;
    });

    this.pushFeed(`Раунд ${roundIdx + 1}/${this.totalRounds}: ${this.track.name}!`, 'info');
  }

  public getTrack(): TrackDef {
    return this.track;
  }

  public getRacers(): readonly RacerState[] {
    return this.racers;
  }

  public isFinished(): boolean {
    return this.phase === 'tournament_end';
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public setInput(racerId: string, input: PlayerInput): void {
    this.inputs.set(racerId, {
      throttle: clamp(input.throttle, -1, 1),
      steer: clamp(input.steer, -1, 1),
      useGadget: Boolean(input.useGadget),
      jump: Boolean(input.jump),
      drift: Boolean(input.drift),
      dash: Boolean(input.dash),
    });
  }

  public pickUpgrade(racerId: string, upgrade: UpgradeId): void {
    if (this.phase !== 'draft') return;
    const choice = this.draftChoices.find((d) => d.racerId === racerId);
    if (!choice || choice.picked) return;
    if (!choice.options.includes(upgrade)) return;

    const racer = this.racers.find((r) => r.id === racerId);
    if (!racer) return;

    choice.picked = upgrade;
    if (!racer.upgrades.includes(upgrade)) {
      racer.upgrades.push(upgrade);
    }
    this.emitEvent('draft_pick', racer.x, racer.y, racer.z, racer.id, undefined, UPGRADES[upgrade].name);
  }

  public tick(dt: number): void {
    if (this.paused || this.phase === 'tournament_end') return;

    this.simTime += dt;
    this.events = this.events.filter((e) => this.simTime - e.time < 0.7);
    this.feed = this.feed.filter((f) => this.simTime - f.time < 6.0);

    if (this.phase === 'countdown') {
      this.phaseTimer -= dt;
      const curInt = Math.ceil(this.phaseTimer);
      if (curInt < this.lastCountdownInt && curInt > 0) {
        this.lastCountdownInt = curInt;
        this.emitEvent('countdown', 0, 0, 0, undefined, undefined, String(curInt));
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'racing';
        this.phaseTimer = GAME_CONFIG.ROUND_TIME_LIMIT_SEC;
        this.emitEvent('go', 0, 0, 0, undefined, undefined, 'ПОГНАЛИ!');
      }
      return;
    }

    if (this.phase === 'racing') {
      const subDt = dt / GAME_CONFIG.SIM_SUBSTEPS;
      for (let s = 0; s < GAME_CONFIG.SIM_SUBSTEPS; s++) {
        this.stepPhysics(subDt);
      }
      this.updatePlaces();
      this.checkRoundEnd(dt);
      return;
    }

    if (this.phase === 'round_end') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (this.roundIndex + 1 < this.totalRounds) {
          this.startDraftPhase();
        } else {
          this.phase = 'tournament_end';
        }
      }
      return;
    }

    if (this.phase === 'draft') {
      this.phaseTimer -= dt;
      // Боты выбирают апгрейд через ~1.5 с
      if (this.phaseTimer < GAME_CONFIG.DRAFT_TIME_SEC - 1.4) {
        for (const d of this.draftChoices) {
          if (d.picked) continue;
          const racer = this.racers.find((r) => r.id === d.racerId);
          if (racer?.isBot && d.options.length > 0) {
            this.pickUpgrade(racer.id, this.rng.pick(d.options));
          }
        }
      }
      const allPicked = this.draftChoices.every((d) => d.picked !== null);
      if (allPicked || this.phaseTimer <= 0) {
        // Автовыбор тем, кто не успел
        for (const d of this.draftChoices) {
          if (!d.picked && d.options.length > 0) {
            this.pickUpgrade(d.racerId, d.options[0]);
          }
        }
        this.setupRound(this.roundIndex + 1);
      }
    }
  }

  private startDraftPhase(): void {
    this.phase = 'draft';
    this.phaseTimer = GAME_CONFIG.DRAFT_TIME_SEC;
    const maxScore = Math.max(...this.racers.map((r) => r.score), 1);

    this.draftChoices = this.racers.map((r) => {
      const available = ALL_UPGRADES.filter((u) => !r.upgrades.includes(u));
      const pool = available.length >= 3 ? available : ALL_UPGRADES;
      const isTrailing = r.score < maxScore * 0.75;
      const shuffled = this.rng.shuffle(pool);
      if (isTrailing) {
        // Отстающим гарантируем редкий апгрейд среди 3 вариантов
        shuffled.sort((a, b) => Number(UPGRADES[b].rare) - Number(UPGRADES[a].rare));
      }
      return {
        racerId: r.id,
        options: shuffled.slice(0, 3),
        picked: null,
      };
    });
  }

  private stepPhysics(dt: number): void {
    this.raceTime += dt;

    // Мутатор «Ракетный хаос»: раздаёт ракету всем без гаджета каждые 6 с
    if (this.mutator === 'rocket_party') {
      this.rocketRainTimer -= dt;
      if (this.rocketRainTimer <= 0) {
        this.rocketRainTimer = 6.0;
        for (const r of this.racers) {
          if (!r.finished && r.respawnTimer <= 0 && r.gadget === null) {
            r.gadget = 'rocket';
          }
        }
      }
    }

    // 1. Обновляем ящики
    for (const c of this.crates) {
      if (c.respawnTimer > 0) {
        c.respawnTimer = Math.max(0, c.respawnTimer - dt);
      }
    }

    // 2. Обновляем машины
    for (const r of this.racers) {
      this.stepRacer(r, dt);
    }

    // 3. Столкновения машина-машина (таран!)
    this.resolveRacerCollisions();

    // 4. Препятствия и разрушаемые стены на трассе
    this.resolveObstacleCollisions();
    this.resolveWallCollisions();

    // 5. Подбор ящиков с гаджетами
    this.resolveCratePickups();

    // 6. Ракеты, мины, орбитальные лазеры, гарпуны
    this.stepProjectiles(dt);
    this.stepMines(dt);
    this.stepLasers(dt);
    this.harpoons = this.harpoons.filter((h) => {
      h.timer -= dt;
      return h.timer > 0;
    });
  }

  private stepRacer(r: RacerState, dt: number): void {
    if (r.finished) {
      r.vz *= 0.94;
      r.vx *= 0.9;
      r.z += r.vz * dt;
      r.x += r.vx * dt;
      const sy = getBaseSlopeY(this.track, r.z);
      r.y = sy;
      return;
    }

    if (r.respawnTimer > 0) {
      // Смешной кувырок тачки по склону до респауна!
      r.respawnTimer -= dt;
      r.tumbling = true;
      r.vy -= GAME_CONFIG.GRAVITY * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.vx *= 0.98;
      r.vz *= 0.96;
      r.pitch += 9.5 * dt;
      r.roll += 11.5 * dt;
      const baseY = getBaseSlopeY(this.track, r.z);
      if (r.y < baseY + 0.4) {
        r.y = baseY + 0.4;
        r.vy = Math.abs(r.vy) * 0.45;
      }
      if (r.respawnTimer <= 0) {
        this.respawnRacer(r);
      }
      return;
    }

    r.invulnTimer = Math.max(0, r.invulnTimer - dt);
    r.boostTimer = Math.max(0, r.boostTimer - dt);
    r.nitroTimer = Math.max(0, r.nitroTimer - dt);
    r.stunTimer = Math.max(0, r.stunTimer - dt);
    r.dashCooldown = Math.max(0, r.dashCooldown - dt);
    r.dashTimer = Math.max(0, r.dashTimer - dt);

    const bStats = computeBuildStats(r.build);

    // Двойной бак нитро (из сборки или драфта): авто-ускорение каждые 9 с
    if (bStats.hasAutoBoost || r.upgrades.includes('double_boost')) {
      r.autoBoostTimer += dt;
      if (r.autoBoostTimer >= 9.0) {
        r.autoBoostTimer = 0;
        r.boostTimer = Math.max(r.boostTimer, 1.4);
        this.emitEvent('boost', r.x, r.y, r.z, r.id);
      }
    }

    const input = this.inputs.get(r.id) ?? {
      throttle: 0,
      steer: 0,
      useGadget: false,
      jump: false,
      drift: false,
    };

    const hasTurbo = r.upgrades.includes('turbo_jet');
    const hasGlider = bStats.wingCount > 0 || r.upgrades.includes('glider_wings');
    const wingLift = bStats.wingCount >= 2 ? 0.42 : hasGlider ? 0.58 : 1.0;
    const hasSprings = bStats.hasJump || r.upgrades.includes('spring_wheels');
    const hasDoubleBoost = bStats.hasAutoBoost || r.upgrades.includes('double_boost');

    const missingWheels = r.brokenParts.filter((p) => p !== 'roof').length;
    const handlingPenalty = Math.max(0.62, 1 - missingWheels * 0.09);

    const maxSpeed =
      (r.nitroTimer > 0
        ? GAME_CONFIG.NITRO_SPEED
        : r.boostTimer > 0
          ? GAME_CONFIG.BOOST_PAD_SPEED
          : GAME_CONFIG.BASE_MAX_SPEED * bStats.speedMult * (hasTurbo ? 1.12 : 1.0)) *
      (this.mutator === 'turbo_madness' ? 1.18 : 1.0) *
      (r.grounded ? 1.0 : hasGlider ? 1.24 : 1.04);

    const accel =
      GAME_CONFIG.BASE_ACCEL * bStats.accelMult * (hasTurbo ? 1.2 : 1.0) * (r.stunTimer > 0 ? 0.3 : 1);

    // Гравитация склона сама тянет вниз + газ игрока
    if (r.grounded) {
      const slopePull = GAME_CONFIG.SLOPE_GRAVITY_BOOST * (this.track.slope / 0.2);
      if (input.throttle >= 0) {
        r.vz += (slopePull + input.throttle * accel) * dt;
      } else {
        r.vz += (slopePull + input.throttle * GAME_CONFIG.BRAKE_DECEL) * dt;
      }
      if (r.nitroTimer > 0) {
        r.vz = Math.max(r.vz, GAME_CONFIG.NITRO_SPEED * 0.92);
      } else if (r.boostTimer > 0) {
        r.vz = Math.max(r.vz, GAME_CONFIG.BOOST_PAD_SPEED * 0.88);
      }
    } else if (hasGlider) {
      r.vz += 5 * dt;
    }

    r.vz = clamp(r.vz, 4, maxSpeed);

    // Руление по X
    const onIce = r.grounded && (this.mutator === 'ice_age' || isOnIce(this.track, r.z));
    const steerPower =
      GAME_CONFIG.STEER_SPEED *
      bStats.steerMult *
      handlingPenalty *
      (r.grounded ? (onIce ? (bStats.iceBonus ? 0.92 : 0.55) : input.drift ? 1.25 : 1.0) : GAME_CONFIG.AIR_STEER_MULT);

    const targetVx = input.steer * steerPower;
    const grip = !r.grounded
      ? 0.96
      : onIce
        ? GAME_CONFIG.ICE_GRIP
        : input.drift
          ? GAME_CONFIG.DRIFT_GRIP
          : GAME_CONFIG.NORMAL_GRIP;

    r.vx = r.vx * Math.pow(grip, dt * 20) + targetVx * (1 - Math.pow(grip, dt * 20));

    // Прыжок с пружинными колёсами ИЛИ трюк в воздухе на [Space]
    if (input.jump) {
      if (r.grounded && hasSprings) {
        r.vy = GAME_CONFIG.JUMP_VELOCITY;
        r.grounded = false;
      } else if (!r.grounded && r.airTime > 0.12 && !r.doingTrick) {
        r.doingTrick = true;
      }
    }

    // Дрифт-турбо (как в Mario Kart: держи Shift + руль -> заряд -> отпустил и выстрелил!)
    if (r.grounded && input.drift && Math.abs(input.steer) > 0.2 && r.vz > 15) {
      r.driftCharge = Math.min(2.0, r.driftCharge + dt * 0.95);
    } else if (r.driftCharge > 0) {
      if (r.driftCharge >= 1.5) {
        const dur = 1.75 * (hasDoubleBoost ? 1.45 : 1.0);
        r.boostTimer = Math.max(r.boostTimer, dur);
        this.emitEvent('drift_boost', r.x, r.y + 0.5, r.z, r.id, undefined, 'СУПЕР-ДРИФТ');
      } else if (r.driftCharge >= 0.7) {
        const dur = 0.95 * (hasDoubleBoost ? 1.45 : 1.0);
        r.boostTimer = Math.max(r.boostTimer, dur);
        this.emitEvent('drift_boost', r.x, r.y + 0.5, r.z, r.id, undefined, 'МИНИ-ТУРБО');
      }
      r.driftCharge = 0;
    }

    // Таран-рывок (Q / ПКМ, кулдаун 3.5 с)
    if (input.dash && r.dashCooldown <= 0 && r.grounded) {
      r.dashCooldown = 3.5;
      r.dashTimer = 0.38;
      r.vx += (input.steer !== 0 ? Math.sign(input.steer) * 20 : 0);
      r.vz = Math.min(GAME_CONFIG.NITRO_SPEED, r.vz + 14);
      this.emitEvent('dash', r.x, r.y + 0.6, r.z, r.id);
      input.dash = false;
    }

    // Интеграция позиции
    const prevZ = r.z;
    r.x += r.vx * dt;
    r.z += r.vz * dt;

    // Бортики на трассах с ограждением (с учётом поворотов и боковых шорткатов — без провалов!)
    if (this.track.hasGuardrails) {
      const cx = getTrackCenterX(this.track, r.z);
      const localX = r.x - cx;
      const baseLimit = this.track.halfWidth - GAME_CONFIG.VEHICLE_RADIUS;
      let minLocalX = -baseLimit;
      let maxLocalX = baseLimit;

      if (this.track.shortcuts) {
        for (const sc of this.track.shortcuts) {
          if (r.z >= sc.zStart - 6 && r.z <= sc.zEnd + 6) {
            if (sc.xOffset > 0) {
              maxLocalX = Math.max(maxLocalX, sc.xOffset + sc.width * 0.5 - GAME_CONFIG.VEHICLE_RADIUS);
            } else {
              minLocalX = Math.min(minLocalX, sc.xOffset - sc.width * 0.5 + GAME_CONFIG.VEHICLE_RADIUS);
            }
          }
        }
      }

      if (localX < minLocalX) {
        r.x = cx + minLocalX;
        r.vx = Math.abs(r.vx) * 0.45;
      } else if (localX > maxLocalX) {
        r.x = cx + maxLocalX;
        r.vx = -Math.abs(r.vx) * 0.45;
      }
    }

    // Вертикальная физика и трамплины
    const gravBase = this.mutator === 'low_grav' ? GAME_CONFIG.GRAVITY * 0.56 : GAME_CONFIG.GRAVITY;
    const gravity = r.vy < 0 ? gravBase * wingLift : gravBase;
    r.vy -= gravity * dt;
    r.y += r.vy * dt;

    const surfY = getSurfaceY(this.track, r.x, r.z);
    const rampHit = findRampAt(this.track, r.x, r.z);
    const effectiveSurfY =
      surfY !== null
        ? surfY
        : this.track.hasGuardrails && this.track.gaps.length === 0
          ? getBaseSlopeY(this.track, r.z)
          : null;

    const wasGrounded = r.grounded;
    if (effectiveSurfY !== null && r.y <= effectiveSurfY + 0.18 && r.vy <= 6) {
      r.y = effectiveSurfY;
      r.grounded = true;
      r.vy = -r.vz * this.track.slope;

      // Приземление после полёта / трюка -> бонус-нитро!
      if (!wasGrounded && (r.airTime >= 0.85 || r.doingTrick)) {
        const dur = (r.doingTrick ? 1.5 : 1.05) * (hasDoubleBoost ? 1.45 : 1.0);
        r.boostTimer = Math.max(r.boostTimer, dur);
        this.emitEvent('trick', r.x, r.y + 0.8, r.z, r.id, undefined, r.doingTrick ? 'БОЧКА! +НИТРО' : 'ТРЮК! +НИТРО');
      }
      r.airTime = 0;
      r.doingTrick = false;

      // Сход с вершины трамплина -> полёт!
      if (rampHit && rampHit.t > 0.82) {
        const launchMult = hasSprings ? 1.3 : 1.0;
        r.vy = rampHit.ramp.launchVy * launchMult;
        r.grounded = false;
      }
    } else if (effectiveSurfY === null || r.y > effectiveSurfY + 0.25) {
      r.grounded = false;
      r.airTime += dt;
    }

    // Ускорительные плиты
    if (r.grounded && isOnBoostPad(this.track, r.x, r.z)) {
      const dur = GAME_CONFIG.BOOST_PAD_DURATION * (hasDoubleBoost ? 1.45 : 1.0);
      if (r.boostTimer < dur * 0.7) {
        this.emitEvent('boost', r.x, r.y, r.z, r.id);
      }
      r.boostTimer = Math.max(r.boostTimer, dur);
    }

    // Углы поворота/крена для зрелищного 3D (в Three.js +rotation.x наклоняет нос +Z вниз вдоль склона!)
    r.yaw = clamp(r.vx * 0.028, -0.55, 0.55);
    const slopePitch = Math.atan(this.track.slope);
    r.pitch = r.grounded
      ? rampHit
        ? slopePitch - Math.atan2(rampHit.ramp.height, rampHit.ramp.length)
        : slopePitch
      : clamp(-r.vy * 0.022, -0.48, 0.48);
    const brokenTilt = missingWheels > 0 ? Math.sin(this.raceTime * 10) * 0.06 * missingWheels : 0;
    r.roll = clamp(-r.vx * 0.022 + brokenTilt, -0.45, 0.45);

    // Использование боевого гаджета
    if (input.useGadget && r.gadget) {
      this.fireGadget(r);
      input.useGadget = false;
    }

    // Проверка падения в пропасть
    const baseY = getBaseSlopeY(this.track, r.z);
    if (r.y < baseY + GAME_CONFIG.FALL_Y_OFFSET) {
      this.destroyRacer(r, 'Улетел в пропасть!');
      return;
    }

    // Проверка финиша
    if (prevZ < this.track.length && r.z >= this.track.length) {
      this.finishRacer(r);
    }
  }

  private resolveRacerCollisions(): void {
    const minDist = GAME_CONFIG.VEHICLE_RADIUS * 2;
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (a.respawnTimer > 0 || a.finished) continue;
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.respawnTimer > 0 || b.finished) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && Math.abs(dy) < 2.6 && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.52;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const relVx = a.vx - b.vx;
          const relVz = a.vz - b.vz;
          const relSpeed = Math.hypot(relVx, relVz);

          const sA = computeBuildStats(a.build);
          const sB = computeBuildStats(b.build);
          const wA =
            sA.ramPower *
            (a.upgrades.includes('ram_plow') ? 1.55 : 1) *
            (a.nitroTimer > 0 || a.dashTimer > 0 ? 2.1 : 1);
          const wB =
            sB.ramPower *
            (b.upgrades.includes('ram_plow') ? 1.55 : 1) *
            (b.nitroTimer > 0 || b.dashTimer > 0 ? 2.1 : 1);
          const totalW = wA + wB;

          const impulse = Math.max(GAME_CONFIG.RAM_KNOCKBACK * 0.55, relSpeed * 0.9);
          a.vx -= nx * impulse * (wB / totalW);
          b.vx += nx * impulse * (wA / totalW);

          if (relSpeed > GAME_CONFIG.RAM_MIN_REL_SPEED || a.nitroTimer > 0 || b.nitroTimer > 0) {
            this.emitEvent('ram', (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);

            const dmgToB = (14 + sA.spikeBonusDmg + (a.upgrades.includes('spike_bumpers') ? 14 : 0)) * (wA / wB);
            const dmgToA = (14 + sB.spikeBonusDmg + (b.upgrades.includes('spike_bumpers') ? 14 : 0)) * (wB / wA);

            if (b.invulnTimer <= 0 && b.nitroTimer <= 0) {
              this.damageRacer(b, dmgToB, a, 'протаранил');
            }
            if (a.invulnTimer <= 0 && a.nitroTimer <= 0) {
              this.damageRacer(a, dmgToA, b, 'протаранил');
            }
          }
        }
      }
    }
  }

  private resolveObstacleCollisions(): void {
    for (const r of this.racers) {
      if (r.respawnTimer > 0 || r.finished) continue;
      for (const obs of this.track.obstacles) {
        if (Math.abs(r.z - obs.z) > obs.radius + 3) continue;
        const pos = getObstaclePos(this.track, obs, this.raceTime);
        const dx = r.x - pos.x;
        const dz = r.z - pos.z;
        const dist = Math.hypot(dx, dz);
        const hitDist = obs.radius + GAME_CONFIG.VEHICLE_RADIUS;
        if (dist < hitDist && Math.abs(r.y - pos.y) < 2.8) {
          const nx = dist > 0.01 ? dx / dist : 1;
          r.x = pos.x + nx * (hitDist + 0.3);
          r.vx = nx * 18;
          r.vz *= 0.65;
          if (obs.kind === 'barrel') {
            r.vy = Math.max(r.vy, 11);
            r.grounded = false;
            this.emitEvent('explosion', pos.x, pos.y + 1, pos.z, r.id);
            this.damageRacer(r, 32, null, 'врезался в бочку');
          } else {
            this.emitEvent('ram', pos.x, pos.y + 1, pos.z, r.id);
            this.damageRacer(r, 20, null, 'влетел в препятствие');
          }
        }
      }
    }
  }

  private resolveWallCollisions(): void {
    if (!this.track.walls) return;
    for (const w of this.track.walls) {
      if (this.brokenWalls.has(w.id)) continue;
      const wx = getTrackCenterX(this.track, w.z) + w.x;
      const wy = getBaseSlopeY(this.track, w.z);

      for (const r of this.racers) {
        if (r.respawnTimer > 0 || r.finished) continue;
        if (Math.abs(r.z - w.z) < 2.4 && Math.abs(r.x - wx) <= w.width * 0.5 + GAME_CONFIG.VEHICLE_RADIUS) {
          this.brokenWalls.add(w.id);
          this.emitEvent('wall_break', wx, wy + 1.5, w.z, r.id, undefined, 'СТЕНА ПРОБИТА!');
          const powerRam =
            r.nitroTimer > 0 ||
            r.dashTimer > 0 ||
            r.build.front === 'ram_plow' ||
            r.upgrades.includes('ram_plow');
          if (!powerRam) {
            r.vz *= 0.72;
          }
          break;
        }
      }
    }
  }

  private resolveCratePickups(): void {
    for (const r of this.racers) {
      if (r.respawnTimer > 0 || r.finished || r.gadget !== null) continue;
      const pickupRad =
        r.build.top === 'magnet_crate' || r.upgrades.includes('magnet_crate')
          ? GAME_CONFIG.CRATE_PICKUP_RADIUS * 2.5
          : GAME_CONFIG.CRATE_PICKUP_RADIUS;

      for (const c of this.crates) {
        if (c.respawnTimer > 0) continue;
        const dist = Math.hypot(r.x - c.x, r.z - c.z);
        if (dist <= pickupRad && Math.abs(r.y - c.y) < 3.5) {
          c.respawnTimer = GAME_CONFIG.CRATE_RESPAWN_SEC;
          r.gadget = this.rollComebackGadget(r);
          this.emitEvent('gadget_pickup', c.x, c.y, c.z, r.id, undefined, GADGETS[r.gadget].name);
          break;
        }
      }
    }
  }

  // Выдача гаджета с учётом места (отстающим — самые злые камбэк-предметы!)
  private rollComebackGadget(r: RacerState): GadgetId {
    const n = this.racers.length;
    const rankRatio = n > 1 ? (r.place - 1) / (n - 1) : 0.5;

    if (rankRatio <= 0.25) {
      return this.rng.pick(['mine', 'shockwave', 'nitro', 'rocket'] as const);
    }
    if (rankRatio <= 0.65) {
      return this.rng.pick(['rocket', 'harpoon', 'nitro', 'shockwave', 'mine'] as const);
    }
    return this.rng.pick(['laser', 'laser', 'harpoon', 'nitro', 'rocket'] as const);
  }

  private fireGadget(r: RacerState): void {
    const g = r.gadget;
    if (!g) return;
    r.gadget = null;

    if (g === 'rocket') {
      this.projectiles.push({
        id: this.nextId++,
        ownerId: r.id,
        kind: 'rocket',
        x: r.x,
        y: r.y + 1.1,
        z: r.z + 2.8,
        vx: r.vx * 0.3,
        vy: -GAME_CONFIG.ROCKET_SPEED * this.track.slope,
        vz: Math.max(r.vz + 38, GAME_CONFIG.ROCKET_SPEED),
        life: GAME_CONFIG.ROCKET_LIFE_SEC,
      });
      this.emitEvent('rocket_fire', r.x, r.y + 1, r.z, r.id);
    } else if (g === 'mine') {
      this.mines.push({
        id: this.nextId++,
        ownerId: r.id,
        x: r.x,
        y: r.y + 0.35,
        z: r.z - 3.2,
        armedTimer: 0.4,
      });
      this.emitEvent('mine_drop', r.x, r.y, r.z - 2, r.id);
    } else if (g === 'shockwave') {
      this.emitEvent('shockwave', r.x, r.y + 0.6, r.z, r.id);
      for (const other of this.racers) {
        if (other.id === r.id || other.respawnTimer > 0 || other.finished) continue;
        if (this.isTeammate(r, other)) continue;
        const dx = other.x - r.x;
        const dz = other.z - r.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= GAME_CONFIG.SHOCKWAVE_RADIUS) {
          const nx = dist > 0.01 ? dx / dist : 1;
          other.vx += nx * GAME_CONFIG.SHOCKWAVE_FORCE;
          other.vy += 10;
          other.grounded = false;
          this.damageRacer(other, GAME_CONFIG.SHOCKWAVE_DAMAGE, r, 'сдул ударной волной');
        }
      }
      // Сбиваем ближайшие ракеты
      this.projectiles = this.projectiles.filter(
        (p) => Math.hypot(p.x - r.x, p.z - r.z) > GAME_CONFIG.SHOCKWAVE_RADIUS,
      );
    } else if (g === 'harpoon') {
      // Ищем ближайшего соперника впереди
      let best: RacerState | null = null;
      let bestDz: number = GAME_CONFIG.HARPOON_RANGE;
      for (const other of this.racers) {
        if (other.id === r.id || other.respawnTimer > 0 || other.finished) continue;
        if (this.isTeammate(r, other)) continue;
        const dz = other.z - r.z;
        if (dz > 2 && dz < bestDz) {
          bestDz = dz;
          best = other;
        }
      }
      if (best) {
        r.vz = Math.min(GAME_CONFIG.NITRO_SPEED, r.vz + GAME_CONFIG.HARPOON_PULL_BOOST);
        r.vx += clamp((best.x - r.x) * 1.4, -14, 14);
        best.vz = Math.max(8, best.vz - 18);
        best.stunTimer = 1.0;
        this.harpoons.push({ id: this.nextId++, fromId: r.id, toId: best.id, timer: 0.75 });
        this.emitEvent('harpoon', best.x, best.y + 1, best.z, r.id);
        this.pushFeed(`${r.name} загарпунил ${best.name}`, 'hit');
      } else {
        // Если впереди никого нет — даём рывок вперёд
        r.boostTimer = Math.max(r.boostTimer, 1.5);
        this.emitEvent('boost', r.x, r.y, r.z, r.id);
      }
    } else if (g === 'nitro') {
      const mult = r.upgrades.includes('double_boost') ? 1.45 : 1.0;
      r.nitroTimer = GAME_CONFIG.NITRO_DURATION * mult;
      this.emitEvent('boost', r.x, r.y, r.z, r.id);
    } else if (g === 'laser') {
      // Орбитальный лазер бьёт по лидеру гонки!
      const candidates = this.racers
        .filter((o) => o.id !== r.id && !o.finished && o.respawnTimer <= 0 && !this.isTeammate(r, o))
        .sort((a, b) => b.z - a.z);
      const target = candidates[0];
      if (target) {
        this.lasers.push({
          id: this.nextId++,
          ownerId: r.id,
          targetId: target.id,
          x: target.x,
          y: target.y,
          z: target.z,
          warnTimer: GAME_CONFIG.LASER_WARN_SEC,
          fired: false,
        });
        this.emitEvent('laser_warn', target.x, target.y, target.z, r.id);
        this.pushFeed(`${r.name} навёл орбитальный лазер на ${target.name}`, 'laser');
      }
    }
  }

  private stepProjectiles(dt: number): void {
    const alive: ProjectileState[] = [];
    for (const p of this.projectiles) {
      p.life -= dt;
      if (p.life <= 0) continue;

      // Лёгкое самонаведение на ближайшего соперника впереди
      let target: RacerState | null = null;
      let bestDist = 42;
      for (const r of this.racers) {
        if (r.id === p.ownerId || r.respawnTimer > 0 || r.finished) continue;
        const owner = this.racers.find((o) => o.id === p.ownerId);
        if (owner && this.isTeammate(owner, r)) continue;
        const dz = r.z - p.z;
        if (dz > -2 && dz < 42) {
          const d = Math.hypot(r.x - p.x, dz);
          if (d < bestDist) {
            bestDist = d;
            target = r;
          }
        }
      }
      if (target) {
        const dx = target.x - p.x;
        p.vx += clamp(dx * 5, -26, 26) * dt;
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y = getBaseSlopeY(this.track, p.z) + 1.1;

      let hit = false;
      for (const r of this.racers) {
        if (r.id === p.ownerId || r.respawnTimer > 0 || r.finished) continue;
        const dist = Math.hypot(r.x - p.x, r.z - p.z);
        if (dist < 2.8) {
          hit = true;
          this.explodeAt(p.x, p.y, p.z, GAME_CONFIG.ROCKET_BLAST_RADIUS, GAME_CONFIG.ROCKET_DAMAGE, p.ownerId, 'взорвал ракетой');
          break;
        }
      }
      if (!hit) alive.push(p);
    }
    this.projectiles = alive;
  }

  private stepMines(dt: number): void {
    const kept: MineState[] = [];
    for (const m of this.mines) {
      if (m.armedTimer > 0) {
        m.armedTimer -= dt;
        kept.push(m);
        continue;
      }
      let triggered = false;
      for (const r of this.racers) {
        if (r.respawnTimer > 0 || r.finished) continue;
        if (Math.hypot(r.x - m.x, r.z - m.z) <= GAME_CONFIG.MINE_TRIGGER_RADIUS) {
          triggered = true;
          this.explodeAt(m.x, m.y, m.z, GAME_CONFIG.MINE_BLAST_RADIUS, GAME_CONFIG.MINE_DAMAGE, m.ownerId, 'подорвал миной');
          break;
        }
      }
      if (!triggered) kept.push(m);
    }
    this.mines = kept;
  }

  private stepLasers(dt: number): void {
    const kept: LaserStrikeState[] = [];
    for (const l of this.lasers) {
      const target = this.racers.find((r) => r.id === l.targetId);
      if (!l.fired) {
        if (target && target.respawnTimer <= 0 && !target.finished) {
          l.x = target.x;
          l.y = target.y;
          l.z = target.z;
        }
        l.warnTimer -= dt;
        if (l.warnTimer <= 0) {
          l.fired = true;
          l.warnTimer = 0.45; // держим луч 0.45 с для эффекта
          this.emitEvent('laser_fire', l.x, l.y, l.z, l.ownerId);
          this.explodeAt(l.x, l.y, l.z, GAME_CONFIG.LASER_BLAST_RADIUS, GAME_CONFIG.LASER_DAMAGE, l.ownerId, 'испарил орбитальным лазером');
        }
        kept.push(l);
      } else {
        l.warnTimer -= dt;
        if (l.warnTimer > 0) kept.push(l);
      }
    }
    this.lasers = kept;
  }

  private explodeAt(
    x: number,
    y: number,
    z: number,
    radius: number,
    damage: number,
    attackerId: string,
    verb: string,
  ): void {
    this.emitEvent('explosion', x, y, z, attackerId);
    const attacker = this.racers.find((r) => r.id === attackerId) ?? null;

    for (const r of this.racers) {
      if (r.respawnTimer > 0 || r.finished) continue;
      const dist = Math.hypot(r.x - x, r.z - z);
      if (dist <= radius) {
        const nx = dist > 0.01 ? (r.x - x) / dist : 1;
        r.vx += nx * 20;
        r.vy = Math.max(r.vy, 13);
        r.vz *= 0.55;
        r.grounded = false;
        if (r.invulnTimer <= 0 && r.nitroTimer <= 0) {
          this.damageRacer(r, damage, attacker, verb);
        }
      }
    }
  }

  private damageRacer(r: RacerState, amount: number, attacker: RacerState | null, verb: string): void {
    if (r.invulnTimer > 0 || r.respawnTimer > 0 || r.finished) return;
    r.hp = Math.max(0, r.hp - amount);

    // При потере прочности отлетают физические детали тачки!
    const expectedBroken = Math.min(
      ALL_PARTS.length,
      Math.floor(((r.maxHp - r.hp) / r.maxHp) * (ALL_PARTS.length + 0.5)),
    );
    while (r.brokenParts.length < expectedBroken) {
      const remaining = ALL_PARTS.filter((p) => !r.brokenParts.includes(p));
      if (remaining.length === 0) break;
      const part = this.rng.pick(remaining);
      r.brokenParts.push(part);
      this.emitEvent('part_break', r.x, r.y + 1, r.z, r.id, part);
    }

    if (r.hp <= 0) {
      if (attacker && attacker.id !== r.id) {
        attacker.kills++;
        this.destroyRacer(r, `${attacker.name} ${verb} ${r.name}!`);
      } else {
        this.destroyRacer(r, `${r.name} развалился на куски!`);
      }
    }
  }

  private destroyRacer(r: RacerState, message: string): void {
    r.respawnTimer = GAME_CONFIG.RESPAWN_DELAY_SEC;
    r.tumbling = true;
    r.driftCharge = 0;
    r.vx = (this.rng.next() - 0.5) * 18;
    r.vy = 13 + this.rng.next() * 5;
    r.vz = Math.max(8, r.vz * 0.65);
    this.emitEvent('explosion', r.x, r.y + 0.8, r.z, r.id);
    this.pushFeed(message, 'hit');
  }

  private respawnRacer(r: RacerState): void {
    const safeZ = Math.max(4, r.z - 22);
    const cx = getTrackCenterX(this.track, safeZ);
    let localSafeX = 0;
    for (const g of this.track.gaps) {
      if (safeZ >= g.zStart - 3 && safeZ <= g.zEnd + 3) {
        localSafeX = g.bridgeX ?? 0;
      }
    }
    r.x = cx + localSafeX;
    r.z = safeZ;
    r.y = getBaseSlopeY(this.track, safeZ) + 0.5;
    r.vx = 0;
    r.vy = 0;
    r.vz = 14;
    r.pitch = -Math.atan(this.track.slope);
    r.roll = 0;
    r.grounded = true;
    r.tumbling = false;
    r.hp = r.maxHp;
    r.brokenParts = [];
    r.invulnTimer = 2.0;
    r.stunTimer = 0;
  }

  private finishRacer(r: RacerState): void {
    r.finished = true;
    r.finishTime = this.raceTime;
    r.finishOrder = ++this.finishCounter;
    if (this.firstFinishTime === null) {
      this.firstFinishTime = this.raceTime;
    }

    const pts = GAME_CONFIG.PLACE_POINTS[Math.min(r.finishOrder - 1, GAME_CONFIG.PLACE_POINTS.length - 1)];
    r.score += pts;
    if (r.team !== null) {
      this.teamScores[r.team] += pts;
    }

    this.emitEvent('finish', r.x, r.y + 1, r.z, r.id, undefined, `${r.finishOrder}-е место`);
    this.pushFeed(`${r.name} финишировал #${r.finishOrder} (+${pts})`, 'finish');
  }

  private updatePlaces(): void {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishOrder ?? 99) - (b.finishOrder ?? 99);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.z - a.z;
    });
    sorted.forEach((r, idx) => {
      r.place = idx + 1;
    });
  }

  private checkRoundEnd(dt: number): void {
    this.phaseTimer -= dt;
    const allFinished = this.racers.every((r) => r.finished);
    const graceExpired =
      this.firstFinishTime !== null &&
      this.raceTime - this.firstFinishTime >= GAME_CONFIG.FINISH_GRACE_SEC;

    if (allFinished || graceExpired || this.phaseTimer <= 0) {
      // Начисляем очки тем, кто не успел доехать, по текущей дистанции
      const unfinished = this.racers
        .filter((r) => !r.finished)
        .sort((a, b) => b.z - a.z);
      for (const r of unfinished) {
        r.finished = true;
        r.finishOrder = ++this.finishCounter;
        const pts = GAME_CONFIG.PLACE_POINTS[Math.min(r.finishOrder - 1, GAME_CONFIG.PLACE_POINTS.length - 1)];
        r.score += pts;
        if (r.team !== null) this.teamScores[r.team] += pts;
      }
      this.updatePlaces();
      this.phase = 'round_end';
      this.phaseTimer = GAME_CONFIG.ROUND_END_PAUSE_SEC;
    }
  }

  private isTeammate(a: RacerState, b: RacerState): boolean {
    return this.mode === 'teams2v2' && a.team !== null && a.team === b.team;
  }

  private emitEvent(
    type: GameEventType,
    x: number,
    y: number,
    z: number,
    racerId?: string,
    part?: PartSlot,
    text?: string,
  ): void {
    this.events.push({
      id: this.nextId++,
      time: this.simTime,
      type,
      x,
      y,
      z,
      racerId,
      part,
      text,
    });
  }

  private pushFeed(text: string, kind: KillFeedEntry['kind']): void {
    this.feed.push({
      id: this.nextId++,
      time: this.simTime,
      text,
      kind,
    });
    if (this.feed.length > 6) this.feed.shift();
  }

  public getSnapshot(): GameSnapshot {
    return {
      phase: this.phase,
      paused: this.paused,
      mode: this.mode,
      roundIndex: this.roundIndex,
      totalRounds: this.totalRounds,
      trackId: this.track.id,
      trackName: this.track.name,
      trackLength: this.track.length,
      mutator: this.mutator,
      mutatorLabel: MUTATOR_LABELS[this.mutator],
      phaseTimer: Math.max(0, this.phaseTimer),
      raceTime: this.raceTime,
      racers: this.racers.map((r) => ({
        ...r,
        build: { ...r.build },
        brokenParts: [...r.brokenParts],
        upgrades: [...r.upgrades],
      })),
      crates: this.crates.map((c) => ({ ...c })),
      projectiles: this.projectiles.map((p) => ({ ...p })),
      mines: this.mines.map((m) => ({ ...m })),
      lasers: this.lasers.map((l) => ({ ...l })),
      harpoons: this.harpoons.map((h) => ({ ...h })),
      brokenWalls: Array.from(this.brokenWalls),
      draftChoices: this.draftChoices.map((d) => ({ ...d, options: [...d.options] })),
      teamScores: [...this.teamScores] as [number, number],
      events: this.events.slice(),
      feed: this.feed.slice(),
    };
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
