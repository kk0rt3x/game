export type VehicleTypeId = 'bathtub' | 'sofa' | 'cart' | 'coffin';
export type BuildSlotId = 'front' | 'rear' | 'top' | 'sideL' | 'sideR' | 'wheels';
export type ModuleId =
  | 'none'
  | 'ram_plow'
  | 'spike_bumper'
  | 'turbo_jet'
  | 'double_boost'
  | 'spoiler'
  | 'steel_cage'
  | 'magnet_crate'
  | 'glider_wing'
  | 'side_spikes'
  | 'armor_plate'
  | 'wheels_std'
  | 'wheels_spring'
  | 'wheels_ski'
  | 'wheels_monster';

export interface VehicleBuild {
  chassis: VehicleTypeId;
  front: 'none' | 'ram_plow' | 'spike_bumper';
  rear: 'none' | 'turbo_jet' | 'double_boost';
  top: 'none' | 'spoiler' | 'steel_cage' | 'magnet_crate';
  sideL: 'none' | 'glider_wing' | 'side_spikes' | 'armor_plate';
  sideR: 'none' | 'glider_wing' | 'side_spikes' | 'armor_plate';
  wheels: 'wheels_std' | 'wheels_spring' | 'wheels_ski' | 'wheels_monster';
}
export type GadgetId = 'rocket' | 'mine' | 'shockwave' | 'harpoon' | 'nitro' | 'laser';
export type UpgradeId =
  | 'ram_plow'
  | 'glider_wings'
  | 'turbo_jet'
  | 'steel_cage'
  | 'spring_wheels'
  | 'magnet_crate'
  | 'spike_bumpers'
  | 'double_boost';

export type GameMode = 'ffa' | 'duel' | 'teams2v2';
export type TeamId = 0 | 1; // 0 = Синие, 1 = Красные (для 2v2)
export type BiomeId = 'alpine' | 'rooftops' | 'canyon' | 'ice' | 'volcano';
export type RoundMutatorId = 'normal' | 'low_grav' | 'rocket_party' | 'turbo_madness' | 'ice_age';
export type PartSlot = 'wheelFL' | 'wheelFR' | 'wheelRL' | 'wheelRR' | 'roof';

// --- Описание трассы (JSON) ---

export interface TrackRamp {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number; // высота подъёма в конце трамплина
  launchVy: number; // вертикальный импульс
}

export interface TrackBoostPad {
  x: number;
  z: number;
  width: number;
  length: number;
}

export interface TrackObstacle {
  id: string;
  kind: 'barrel' | 'boulder' | 'pillar' | 'sweeper';
  x: number;
  z: number;
  radius: number;
  // Для sweeper (маятник/вращающаяся балка)
  swingRange?: number;
  swingSpeed?: number;
  phase?: number;
}

export interface TrackGap {
  zStart: number;
  zEnd: number;
  // Проём может быть на всю ширину (нужен трамплин) или сбоку (узкий мост по центру/сбоку)
  bridgeX?: number;
  bridgeWidth?: number;
}

export interface TrackIceZone {
  zStart: number;
  zEnd: number;
}

export interface TrackCrateSpot {
  id: string;
  x: number;
  z: number;
}

export interface TrackCurve {
  zStart: number;
  zEnd: number;
  amp: number; // смещение центра дороги по X в середине дуги
}

export interface TrackShortcut {
  xOffset: number; // смещение центра шортката от центра основной дороги
  zStart: number;
  zEnd: number;
  width: number;
  hasBoost?: boolean;
}

export interface TrackWall {
  id: string;
  x: number; // локальный X относительно центра дороги
  z: number;
  width: number;
}

export interface TrackDef {
  id: string;
  name: string;
  subtitle: string;
  biome: BiomeId;
  length: number; // дистанция до финиша по Z (м)
  halfWidth: number; // полуширина трассы по X
  slope: number; // уклон вниз (tan угла, например 0.22)
  hasGuardrails: boolean; // есть ли бортики (false = можно выбить в пропасть!)
  curves?: TrackCurve[];
  shortcuts?: TrackShortcut[];
  walls?: TrackWall[];
  ramps: TrackRamp[];
  boostPads: TrackBoostPad[];
  obstacles: TrackObstacle[];
  gaps: TrackGap[];
  iceZones: TrackIceZone[];
  crates: TrackCrateSpot[];
}

// --- Ввод игрока ---

export interface PlayerInput {
  throttle: number; // -1..1 (W/S)
  steer: number; // -1..1 (A/D)
  useGadget: boolean; // E / ЛКМ
  jump: boolean; // Space (прыжок / бочка в воздухе)
  drift: boolean; // Shift (дрифт-турбо)
  dash?: boolean; // Q / ПКМ (таран-рывок)
}

// --- Живое состояние симуляции ---

export interface RacerState {
  id: string;
  name: string;
  isBot: boolean;
  team: TeamId | null;
  vehicle: VehicleTypeId;
  build: VehicleBuild;
  colorHex: string;

  // Позиция и физика
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number; // угол поворота по Y
  pitch: number; // наклон носа
  roll: number; // крен при дрифте/поломке
  grounded: boolean;
  airTime: number;
  doingTrick: boolean;

  // Состояние тачки и разрушение
  hp: number;
  maxHp: number;
  brokenParts: PartSlot[];
  respawnTimer: number;
  invulnTimer: number;
  boostTimer: number;
  nitroTimer: number;
  stunTimer: number;
  autoBoostTimer: number;
  driftCharge: number; // 0..2 (уровень 1 >= 0.7, уровень 2 >= 1.5)
  dashCooldown: number; // кулдаун таран-рывка (сек)
  dashTimer: number; // активный таран-рывок (>0)
  tumbling: boolean; // кувыркается после взрыва/падения

  // Боевой гаджет и апгрейды
  gadget: GadgetId | null;
  upgrades: UpgradeId[];

  // Гонка и счёт
  place: number; // 1..N
  finished: boolean;
  finishTime: number | null;
  finishOrder: number | null;
  score: number;
  kills: number;
}

export interface ProjectileState {
  id: number;
  ownerId: string;
  kind: 'rocket';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface MineState {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  armedTimer: number;
}

export interface LaserStrikeState {
  id: number;
  ownerId: string;
  targetId: string;
  x: number;
  y: number;
  z: number;
  warnTimer: number; // >0 предупреждение, <=0 выстрел
  fired: boolean;
}

export interface HarpoonBeamState {
  id: number;
  fromId: string;
  toId: string;
  timer: number;
}

export interface CrateLiveState {
  id: string;
  x: number;
  y: number;
  z: number;
  respawnTimer: number; // 0 = доступен
}

export type GameEventType =
  | 'explosion'
  | 'part_break'
  | 'gadget_pickup'
  | 'rocket_fire'
  | 'mine_drop'
  | 'shockwave'
  | 'harpoon'
  | 'laser_warn'
  | 'laser_fire'
  | 'boost'
  | 'ram'
  | 'finish'
  | 'countdown'
  | 'go'
  | 'draft_pick'
  | 'trick'
  | 'wall_break'
  | 'drift_boost'
  | 'dash';

export interface GameEvent {
  id: number;
  time: number;
  type: GameEventType;
  x: number;
  y: number;
  z: number;
  racerId?: string;
  part?: PartSlot;
  text?: string;
}

export interface DraftChoiceState {
  racerId: string;
  options: UpgradeId[];
  picked: UpgradeId | null;
}

export interface KillFeedEntry {
  id: number;
  time: number;
  text: string;
  kind: 'hit' | 'finish' | 'laser' | 'info';
}

export type MatchPhase =
  | 'lobby'
  | 'countdown'
  | 'racing'
  | 'round_end'
  | 'draft'
  | 'tournament_end';

export interface GameSnapshot {
  phase: MatchPhase;
  paused: boolean;
  mode: GameMode;
  roundIndex: number; // 0..4
  totalRounds: number;
  trackId: string;
  trackName: string;
  trackLength: number;
  mutator: RoundMutatorId;
  mutatorLabel: string;
  phaseTimer: number;
  raceTime: number;
  racers: RacerState[];
  crates: CrateLiveState[];
  projectiles: ProjectileState[];
  mines: MineState[];
  lasers: LaserStrikeState[];
  harpoons: HarpoonBeamState[];
  brokenWalls: string[];
  draftChoices: DraftChoiceState[];
  teamScores: [number, number];
  events: GameEvent[];
  feed: KillFeedEntry[];
}

// --- Сетевой протокол ---

export interface LobbyPlayer {
  id: string;
  name: string;
  vehicle: VehicleTypeId;
  build: VehicleBuild;
  team: TeamId;
  isHost: boolean;
  connected: boolean;
}

export interface RoomStateMsg {
  type: 'ROOM_STATE';
  code: string;
  mode: GameMode;
  botCount: number;
  players: LobbyPlayer[];
  started: boolean;
  youId: string;
  token: string;
}

export type ClientToServerMsg =
  | { type: 'CREATE_ROOM'; name: string; vehicle: VehicleTypeId; build?: VehicleBuild; mode: GameMode; botCount: number }
  | { type: 'JOIN_ROOM'; code: string; name: string; vehicle: VehicleTypeId; build?: VehicleBuild }
  | { type: 'RECONNECT_ROOM'; code: string; token: string }
  | { type: 'SELECT_VEHICLE'; vehicle: VehicleTypeId; build?: VehicleBuild }
  | { type: 'SELECT_MODE'; mode: GameMode; botCount: number }
  | { type: 'START_GAME' }
  | { type: 'RESTART_GAME' }
  | { type: 'INPUT'; input: PlayerInput }
  | { type: 'PICK_UPGRADE'; upgrade: UpgradeId };

export type ServerToClientMsg =
  | RoomStateMsg
  | { type: 'SNAPSHOT'; snapshot: GameSnapshot }
  | { type: 'ERROR'; message: string };
