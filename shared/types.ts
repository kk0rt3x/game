import type { StageMarkId } from './config.js';

export type RoleId = 'stage_manager' | 'lighting' | 'props';
export type LightColorId = 'warm' | 'cold' | 'red';
export type PropId = 'dagger' | 'bouquet' | 'skull' | 'letter' | 'chalice' | 'crown';
export type DoorId = 'left' | 'right';
export type SceneTone = 'tragedy' | 'comedy';
export type ActorId = 'actorA' | 'actorB';

export interface ActorDef {
  id: ActorId;
  name: string;
  costumeHex: string;
  startMark: StageMarkId;
}

export interface ScriptBeat {
  id: string;
  time: number; // секунды от начала сцены
  actor: ActorId;
  mark?: StageMarkId;
  line?: string;
  lineDuration?: number;
}

export interface CueDef {
  id: string;
  type: 'LIGHT' | 'PROP';
  time: number; // секунды от начала сцены
  label: string;
  // Для LIGHT
  targetActor?: ActorId;
  color?: LightColorId;
  duration?: number; // сколько секунд нужно держать свет
  window?: number; // общее окно времени на выполнение cue
  // Для PROP
  prop?: PropId;
  door?: DoorId;
  recipient?: ActorId;
  // Награда/штраф
  reward?: number;
  penalty?: number;
}

export interface ChaosDef {
  id: string;
  type: 'ACTOR_FORGOT' | 'PROP_LOST' | 'ACTOR_IMPROV';
  time: number; // базовое время в секундах от начала сцены
  jitter?: number; // случайный сдвиг +/- секунд по seed
  actor?: ActorId;
  prop?: PropId;
  improvMark?: StageMarkId;
}

export interface SceneDef {
  id: string;
  title: string;
  tone: SceneTone;
  duration: number;
  beats: ScriptBeat[];
  cues: CueDef[];
  chaos: ChaosDef[];
}

export interface ActDef {
  id: string;
  title: string;
  subtitle: string;
  actors: ActorDef[];
  scenes: SceneDef[];
}

// --- Живое состояние игры ---

export interface ActorState {
  id: ActorId;
  name: string;
  costumeHex: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  targetMark: StageMarkId;
  line: string | null;
  lineTimer: number;
  heldProp: PropId | null;
  heldPropFunny: boolean;
  heldPropTimer: number;
  forgotText: boolean;
  improvActive: boolean;
}

export interface SpotlightState {
  x: number;
  z: number;
  radius: number;
  color: LightColorId;
  onTarget: boolean;
}

export interface PropDelivery {
  prop: PropId;
  door: DoorId;
  remainingSec: number;
  totalSec: number;
}

export interface ActiveCueState {
  id: string;
  type: 'LIGHT' | 'PROP';
  label: string;
  sceneIndex: number;
  startTime: number;
  deadline: number;
  // LIGHT
  targetActor?: ActorId;
  color?: LightColorId;
  requiredHoldSec?: number;
  heldSec: number;
  // PROP
  prop?: PropId;
  door?: DoorId;
  recipient?: ActorId;
  // Метаданные
  reward: number;
  penalty: number;
  status: 'active' | 'done' | 'failed' | 'skipped';
}

export interface ActiveChaosState {
  id: string;
  type: 'ACTOR_FORGOT' | 'PROP_LOST' | 'ACTOR_IMPROV';
  actor?: ActorId;
  prop?: PropId;
  improvMark?: StageMarkId;
  message: string;
}

export interface RadioMessage {
  id: number;
  time: number;
  sender: string;
  role: RoleId | 'system';
  text: string;
  urgent?: boolean;
}

export type AudienceReactionType =
  | 'applause'
  | 'laugh'
  | 'cough'
  | 'gasp'
  | 'gong'
  | 'door'
  | 'knock'
  | 'radio';

export interface AudienceEvent {
  id: number;
  time: number;
  type: AudienceReactionType;
  intensity: number; // 0.2..1.0
  text?: string;
}

export interface MomentLogEntry {
  time: number;
  sceneTitle: string;
  delta: number; // изменение веры зала
  description: string;
  role: RoleId | 'general';
}

export interface RoleStats {
  completed: number;
  failed: number;
  accuracy: number; // 0..100
}

export interface GameSummary {
  victory: boolean;
  finalFaith: number;
  stars: number; // 1..5
  bestMoment: MomentLogEntry | null;
  worstMoment: MomentLogEntry | null;
  roleStats: Record<RoleId, RoleStats>;
  durationSec: number;
}

export interface UpcomingScriptItem {
  id: string;
  inSeconds: number;
  kind: 'beat' | 'cue' | 'scene_end';
  text: string;
  cueType?: 'LIGHT' | 'PROP';
  urgent?: boolean;
}

export interface GameSnapshot {
  phase: 'lobby' | 'waiting_go' | 'playing' | 'finished';
  actTitle: string;
  actTime: number; // прошедшее время акта (сек)
  totalActDuration: number;
  sceneIndex: number;
  sceneCount: number;
  sceneTitle: string;
  sceneTone: SceneTone;
  sceneTime: number;
  sceneDuration: number;
  waitingGoTimer: number; // сколько помреж уже тянет с «ПОШЁЛ»
  faith: number; // 0..100
  audienceCount: number; // 0..100% оставшихся зрителей
  actors: Record<ActorId, ActorState>;
  spotlight: SpotlightState;
  activeCues: ActiveCueState[];
  activeChaos: ActiveChaosState[];
  lostProps: PropId[];
  spareSearchProp: PropId | null;
  spareSearchProgress: number; // 0..1
  deliveries: PropDelivery[];
  prompterCooldown: number;
  doorAnim: Record<DoorId, number>; // 0..1 открытие двери
  radio: RadioMessage[];
  recentEvents: AudienceEvent[]; // события звука/реакции за последний тик/сек
  upcomingScript: UpcomingScriptItem[]; // 30-секундная лента для помрежа
  summary: GameSummary | null;
}

// --- Ввод игроков ---

export type PlayerAction =
  | { type: 'SPOT_MOVE'; x: number; z: number }
  | { type: 'SPOT_RADIUS'; radius: number }
  | { type: 'SPOT_COLOR'; color: LightColorId }
  | { type: 'PROP_DELIVER'; prop: PropId; door: DoorId }
  | { type: 'PROP_SPARE_HOLD'; prop: PropId | null; holding: boolean }
  | { type: 'SM_GO' }
  | { type: 'SM_PROMPTER' }
  | { type: 'SM_SKIP_CUE' }
  | { type: 'RADIO_MSG'; text: string; urgent?: boolean };

// --- Сетевой протокол (WS) ---

export interface LobbyPlayer {
  id: string;
  name: string;
  role: RoleId | null;
  isHost: boolean;
}

export interface RoomStateMsg {
  type: 'ROOM_STATE';
  code: string;
  players: LobbyPlayer[];
  started: boolean;
  youId: string;
}

export type ClientToServerMsg =
  | { type: 'CREATE_ROOM'; name: string; role: RoleId }
  | { type: 'JOIN_ROOM'; code: string; name: string; role?: RoleId }
  | { type: 'SELECT_ROLE'; role: RoleId }
  | { type: 'START_GAME' }
  | { type: 'RESTART_GAME' }
  | { type: 'ACTION'; action: PlayerAction };

export type ServerToClientMsg =
  | RoomStateMsg
  | { type: 'SNAPSHOT'; snapshot: GameSnapshot }
  | { type: 'ERROR'; message: string };
