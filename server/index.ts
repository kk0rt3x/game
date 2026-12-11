import fs from 'node:fs';
import { WebSocket, WebSocketServer } from 'ws';
import { BotController } from '../shared/bots.js';
import { GAME_CONFIG } from '../shared/config.js';
import { GameEngine } from '../shared/engine.js';
import type {
  ActDef,
  ClientToServerMsg,
  LobbyPlayer,
  RoleId,
  ServerToClientMsg,
} from '../shared/types.js';

const PORT = Number(process.env.PORT || 3001);
const ALL_ROLES: RoleId[] = ['stage_manager', 'lighting', 'props'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const act1: ActDef = JSON.parse(
  fs.readFileSync(new URL('../shared/acts/act1.json', import.meta.url), 'utf8'),
);

interface ClientSlot {
  id: string;
  name: string;
  role: RoleId | null;
  isHost: boolean;
  ws: WebSocket;
}

interface Room {
  code: string;
  players: Map<string, ClientSlot>;
  started: boolean;
  engine: GameEngine | null;
  bots: BotController | null;
  timer: NodeJS.Timeout | null;
}

const rooms = new Map<string, Room>();
let nextClientSeq = 1;

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return 'PLAY';
}

function send(ws: WebSocket, msg: ServerToClientMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoomState(room: Room): void {
  const players: LobbyPlayer[] = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    isHost: p.isHost,
  }));
  for (const p of room.players.values()) {
    send(p.ws, {
      type: 'ROOM_STATE',
      code: room.code,
      players,
      started: room.started,
      youId: p.id,
    });
  }
}

function broadcastSnapshot(room: Room): void {
  if (!room.engine) return;
  const snapshot = room.engine.getSnapshot();
  const raw = JSON.stringify({ type: 'SNAPSHOT', snapshot } satisfies ServerToClientMsg);
  for (const p of room.players.values()) {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function pickFreeRole(room: Room, preferred?: RoleId): RoleId | null {
  const taken = new Set<RoleId>();
  for (const p of room.players.values()) {
    if (p.role) taken.add(p.role);
  }
  if (preferred && !taken.has(preferred)) return preferred;
  for (const r of ALL_ROLES) {
    if (!taken.has(r)) return r;
  }
  return null;
}

function startRoomEngine(room: Room): void {
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }

  const seed = Date.now();
  room.engine = new GameEngine(act1, seed);
  room.bots = new BotController(seed + 17);
  room.started = true;

  // Свободные роли занимают боты
  const taken = new Set<RoleId>();
  for (const p of room.players.values()) {
    if (p.role) taken.add(p.role);
  }
  const botRoles = ALL_ROLES.filter((r) => !taken.has(r));
  room.bots.setBotRoles(botRoles);

  broadcastRoomState(room);
  broadcastSnapshot(room);

  // Авторитетный серверный тик 20 Гц
  room.timer = setInterval(() => {
    if (!room.engine || !room.bots) return;
    room.bots.tick(room.engine, GAME_CONFIG.TICK_DT);
    room.engine.tick(GAME_CONFIG.TICK_DT);
    broadcastSnapshot(room);
  }, 1000 / GAME_CONFIG.TICK_RATE);
}

function destroyRoomIfEmpty(room: Room): void {
  if (room.players.size > 0) return;
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  rooms.delete(room.code);
}

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', (ws) => {
  const clientId = `p${nextClientSeq++}`;
  let currentRoom: Room | null = null;

  ws.on('message', (raw) => {
    let msg: ClientToServerMsg;
    try {
      msg = JSON.parse(String(raw)) as ClientToServerMsg;
    } catch {
      return;
    }

    if (msg.type === 'CREATE_ROOM') {
      const code = generateRoomCode();
      const room: Room = {
        code,
        players: new Map(),
        started: false,
        engine: null,
        bots: null,
        timer: null,
      };
      const slot: ClientSlot = {
        id: clientId,
        name: msg.name.trim().slice(0, 18) || 'Игрок',
        role: msg.role,
        isHost: true,
        ws,
      };
      room.players.set(clientId, slot);
      rooms.set(code, room);
      currentRoom = room;
      broadcastRoomState(room);
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      const code = msg.code.trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: 'ERROR', message: `Комната «${code}» не найдена.` });
        return;
      }
      if (room.started) {
        send(ws, { type: 'ERROR', message: 'Спектакль в этой комнате уже идёт.' });
        return;
      }
      if (room.players.size >= 3) {
        send(ws, { type: 'ERROR', message: 'Комната заполнена (максимум 3 игрока).' });
        return;
      }
      const role = pickFreeRole(room, msg.role);
      const slot: ClientSlot = {
        id: clientId,
        name: msg.name.trim().slice(0, 18) || 'Игрок',
        role,
        isHost: false,
        ws,
      };
      room.players.set(clientId, slot);
      currentRoom = room;
      broadcastRoomState(room);
      return;
    }

    if (!currentRoom) return;
    const player = currentRoom.players.get(clientId);
    if (!player) return;

    if (msg.type === 'SELECT_ROLE' && !currentRoom.started) {
      const takenByOther = Array.from(currentRoom.players.values()).some(
        (p) => p.id !== clientId && p.role === msg.role,
      );
      if (takenByOther) {
        send(ws, { type: 'ERROR', message: 'Эта роль уже занята другим игроком.' });
        return;
      }
      player.role = msg.role;
      broadcastRoomState(currentRoom);
      return;
    }

    if (msg.type === 'START_GAME' && player.isHost && !currentRoom.started) {
      startRoomEngine(currentRoom);
      return;
    }

    if (msg.type === 'RESTART_GAME' && currentRoom.started) {
      startRoomEngine(currentRoom);
      return;
    }

    if (msg.type === 'ACTION' && currentRoom.started && currentRoom.engine && player.role) {
      currentRoom.engine.applyAction(player.role, player.name, msg.action);
    }
  });

  ws.on('close', () => {
    if (!currentRoom) return;
    const leaving = currentRoom.players.get(clientId);
    currentRoom.players.delete(clientId);

    // Если вышел хост — передаём права следующему игроку
    if (leaving?.isHost && currentRoom.players.size > 0) {
      const nextHost = currentRoom.players.values().next().value as ClientSlot | undefined;
      if (nextHost) nextHost.isHost = true;
    }

    // Если игра уже идёт, освободившуюся роль подхватывает бот
    if (currentRoom.started && currentRoom.bots) {
      const taken = new Set<RoleId>();
      for (const p of currentRoom.players.values()) {
        if (p.role) taken.add(p.role);
      }
      currentRoom.bots.setBotRoles(ALL_ROLES.filter((r) => !taken.has(r)));
    }

    broadcastRoomState(currentRoom);
    destroyRoomIfEmpty(currentRoom);
  });
});

console.log(`[Закулисье] WebSocket-сервер запущен на ws://localhost:${PORT}`);
