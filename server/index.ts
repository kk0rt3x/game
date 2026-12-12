import crypto from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { DownhillBotAI } from '../shared/bots.js';
import { sanitizeBuild } from '../shared/buildStats.js';
import { BOT_NAMES, GAME_CONFIG } from '../shared/config.js';
import { DownhillEngine, type RacerSetup } from '../shared/engine.js';
import type {
  ClientToServerMsg,
  GameMode,
  LobbyPlayer,
  ServerToClientMsg,
  TeamId,
  UpgradeId,
  VehicleBuild,
  VehicleTypeId,
} from '../shared/types.js';

const PORT = Number(process.env.PORT || 3001);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const VALID_VEHICLES = new Set<VehicleTypeId>(['bathtub', 'sofa', 'cart', 'coffin']);
const VALID_MODES = new Set<GameMode>(['ffa', 'duel', 'teams2v2']);
const VALID_UPGRADES = new Set<UpgradeId>([
  'ram_plow',
  'glider_wings',
  'turbo_jet',
  'steel_cage',
  'spring_wheels',
  'magnet_crate',
  'spike_bumpers',
  'double_boost',
]);

interface PlayerSlot {
  id: string;
  token: string;
  name: string;
  vehicle: VehicleTypeId;
  build: VehicleBuild;
  team: TeamId;
  isHost: boolean;
  connected: boolean;
  ws: WebSocket | null;
}

interface Room {
  code: string;
  mode: GameMode;
  botCount: number;
  players: Map<string, PlayerSlot>;
  started: boolean;
  engine: DownhillEngine | null;
  bots: DownhillBotAI | null;
  timer: NodeJS.Timeout | null;
}

const rooms = new Map<string, Room>();
let clientSeq = 1;

function makeCode(): string {
  for (let i = 0; i < 80; i++) {
    let c = '';
    for (let j = 0; j < 4; j++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return 'RACE';
}

function makeToken(): string {
  return crypto.randomBytes(12).toString('hex');
}

function send(ws: WebSocket | null, msg: ServerToClientMsg): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: Room): void {
  const players: LobbyPlayer[] = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    vehicle: p.vehicle,
    build: p.build,
    team: p.team,
    isHost: p.isHost,
    connected: p.connected,
  }));
  for (const p of room.players.values()) {
    send(p.ws, {
      type: 'ROOM_STATE',
      code: room.code,
      mode: room.mode,
      botCount: room.botCount,
      players,
      started: room.started,
      youId: p.id,
      token: p.token,
    });
  }
}

function broadcastSnapshot(room: Room): void {
  if (!room.engine) return;
  const raw = JSON.stringify({
    type: 'SNAPSHOT',
    snapshot: room.engine.getSnapshot(),
  } satisfies ServerToClientMsg);
  for (const p of room.players.values()) {
    if (p.ws && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function startRoom(room: Room): void {
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }

  const setups: RacerSetup[] = [];
  for (const p of room.players.values()) {
    setups.push({
      id: p.id,
      name: p.name,
      vehicle: p.vehicle,
      build: p.build,
      isBot: false,
      team: room.mode === 'teams2v2' ? p.team : null,
    });
  }

  // Добиваем ботами до нужного состава
  const minRacers = room.mode === 'teams2v2' ? 4 : room.mode === 'duel' ? 2 : Math.max(2, setups.length + room.botCount);
  const targetTotal = Math.min(8, minRacers);
  const vehicles: VehicleTypeId[] = ['bathtub', 'sofa', 'cart', 'coffin'];
  let botIdx = 0;
  while (setups.length < targetTotal) {
    const team: TeamId | null =
      room.mode === 'teams2v2'
        ? setups.filter((s) => s.team === 0).length <= setups.filter((s) => s.team === 1).length
          ? 0
          : 1
        : null;
    setups.push({
      id: `bot_${botIdx + 1}`,
      name: BOT_NAMES[botIdx % BOT_NAMES.length],
      vehicle: vehicles[botIdx % vehicles.length],
      isBot: true,
      team,
    });
    botIdx++;
  }

  const seed = Date.now();
  room.engine = new DownhillEngine(setups, room.mode, seed);
  room.bots = new DownhillBotAI(seed + 23);
  room.started = true;

  broadcastRoom(room);
  broadcastSnapshot(room);

  room.timer = setInterval(() => {
    if (!room.engine || !room.bots) return;
    room.bots.tick(room.engine, GAME_CONFIG.TICK_DT);
    room.engine.tick(GAME_CONFIG.TICK_DT);
    broadcastSnapshot(room);
  }, 1000 / GAME_CONFIG.TICK_RATE);
}

function cleanupRoom(room: Room): void {
  const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
  if (anyConnected) return;
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  rooms.delete(room.code);
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Гонщик';
  const clean = raw.trim().slice(0, 16);
  return clean || 'Гонщик';
}

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', (ws) => {
  let boundRoom: Room | null = null;
  let boundPlayerId: string | null = null;

  ws.on('message', (raw) => {
    if (typeof raw !== 'string' && !Buffer.isBuffer(raw)) return;
    const text = raw.toString('utf8');
    if (text.length > 4096) return; // Защита от огромных мусорных пакетов

    let msg: ClientToServerMsg;
    try {
      msg = JSON.parse(text) as ClientToServerMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    if (msg.type === 'CREATE_ROOM') {
      const code = makeCode();
      const vehicle = VALID_VEHICLES.has(msg.vehicle) ? msg.vehicle : 'bathtub';
      const mode = VALID_MODES.has(msg.mode) ? msg.mode : 'ffa';
      const botCount = Number.isFinite(msg.botCount) ? Math.max(0, Math.min(7, Math.round(msg.botCount))) : 3;

      const room: Room = {
        code,
        mode,
        botCount,
        players: new Map(),
        started: false,
        engine: null,
        bots: null,
        timer: null,
      };
      const id = `p${clientSeq++}`;
      const build = sanitizeBuild(msg.build, vehicle);
      room.players.set(id, {
        id,
        token: makeToken(),
        name: sanitizeName(msg.name),
        vehicle: build.chassis,
        build,
        team: 0,
        isHost: true,
        connected: true,
        ws,
      });
      rooms.set(code, room);
      boundRoom = room;
      boundPlayerId = id;
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase().slice(0, 4) : '';
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: 'ERROR', message: `Комната «${code}» не найдена.` });
        return;
      }
      if (room.started) {
        send(ws, { type: 'ERROR', message: 'Турнир в этой комнате уже идёт.' });
        return;
      }
      if (room.players.size >= 8) {
        send(ws, { type: 'ERROR', message: 'Комната заполнена (максимум 8 игроков).' });
        return;
      }
      const id = `p${clientSeq++}`;
      const vehicle = VALID_VEHICLES.has(msg.vehicle) ? msg.vehicle : 'bathtub';
      const build = sanitizeBuild(msg.build, vehicle);
      const team: TeamId = (room.players.size % 2) as TeamId;
      room.players.set(id, {
        id,
        token: makeToken(),
        name: sanitizeName(msg.name),
        vehicle: build.chassis,
        build,
        team,
        isHost: false,
        connected: true,
        ws,
      });
      boundRoom = room;
      boundPlayerId = id;
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'RECONNECT_ROOM') {
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase().slice(0, 4) : '';
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: 'ERROR', message: `Комната «${code}» больше не существует.` });
        return;
      }
      const slot = Array.from(room.players.values()).find((p) => p.token === msg.token);
      if (!slot) {
        send(ws, { type: 'ERROR', message: 'Не удалось восстановить сессию. Войди заново.' });
        return;
      }
      slot.ws = ws;
      slot.connected = true;
      boundRoom = room;
      boundPlayerId = slot.id;
      broadcastRoom(room);
      if (room.started) broadcastSnapshot(room);
      return;
    }

    if (!boundRoom || !boundPlayerId) return;
    const player = boundRoom.players.get(boundPlayerId);
    if (!player) return;

    if (msg.type === 'SELECT_VEHICLE' && !boundRoom.started) {
      if (VALID_VEHICLES.has(msg.vehicle)) {
        const build = sanitizeBuild(msg.build, msg.vehicle);
        player.vehicle = build.chassis;
        player.build = build;
        broadcastRoom(boundRoom);
      }
      return;
    }

    if (msg.type === 'SELECT_MODE' && player.isHost && !boundRoom.started) {
      if (VALID_MODES.has(msg.mode)) {
        boundRoom.mode = msg.mode;
        boundRoom.botCount = Math.max(0, Math.min(7, Math.round(Number(msg.botCount) || 0)));
        broadcastRoom(boundRoom);
      }
      return;
    }

    if (msg.type === 'START_GAME' && player.isHost && !boundRoom.started) {
      startRoom(boundRoom);
      return;
    }

    if (msg.type === 'RESTART_GAME' && boundRoom.started) {
      startRoom(boundRoom);
      return;
    }

    if (msg.type === 'INPUT' && boundRoom.started && boundRoom.engine && msg.input) {
      const inp = msg.input;
      boundRoom.engine.setInput(player.id, {
        throttle: Number.isFinite(inp.throttle) ? inp.throttle : 0,
        steer: Number.isFinite(inp.steer) ? inp.steer : 0,
        useGadget: Boolean(inp.useGadget),
        jump: Boolean(inp.jump),
        drift: Boolean(inp.drift),
        dash: Boolean(inp.dash),
      });
      return;
    }

    if (msg.type === 'PICK_UPGRADE' && boundRoom.started && boundRoom.engine) {
      if (VALID_UPGRADES.has(msg.upgrade)) {
        boundRoom.engine.pickUpgrade(player.id, msg.upgrade);
      }
    }
  });

  ws.on('close', () => {
    if (!boundRoom || !boundPlayerId) return;
    const slot = boundRoom.players.get(boundPlayerId);
    if (slot) {
      slot.connected = false;
      slot.ws = null;
      if (!boundRoom.started) {
        boundRoom.players.delete(boundPlayerId);
      }
      if (slot.isHost) {
        const next = Array.from(boundRoom.players.values()).find((p) => p.connected);
        if (next) {
          slot.isHost = false;
          next.isHost = true;
        }
      }
    }
    broadcastRoom(boundRoom);
    cleanupRoom(boundRoom);
  });
});

console.log(`[Смертельный спуск] WebSocket-сервер запущен на ws://localhost:${PORT}`);
