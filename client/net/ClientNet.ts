import act1Data from '../../shared/acts/act1.json';
import { BotController } from '../../shared/bots.js';
import { GAME_CONFIG } from '../../shared/config.js';
import { GameEngine } from '../../shared/engine.js';
import type {
  ActDef,
  ClientToServerMsg,
  GameSnapshot,
  PlayerAction,
  RoleId,
  RoomStateMsg,
  ServerToClientMsg,
} from '../../shared/types.js';

export interface NetCallbacks {
  onRoomState: (state: RoomStateMsg) => void;
  onSnapshot: (snapshot: GameSnapshot) => void;
  onError: (message: string) => void;
  onDisconnect: () => void;
}

// Единый клиентский транспорт: либо локальный соло-режим через /shared, либо WebSocket
export class ClientNet {
  private callbacks: NetCallbacks;
  private mode: 'none' | 'solo' | 'ws' = 'none';

  // Соло-состояние
  private localEngine: GameEngine | null = null;
  private localBots: BotController | null = null;
  private localTimer: number | null = null;
  private localRole: RoleId = 'stage_manager';
  private localName = 'Игрок';

  // WebSocket-состояние
  private ws: WebSocket | null = null;
  private pendingMsg: ClientToServerMsg | null = null;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public isSolo(): boolean {
    return this.mode === 'solo';
  }

  public startSolo(name: string, role: RoleId): void {
    this.disconnect();
    this.mode = 'solo';
    this.localName = name.trim() || 'Игрок';
    this.localRole = role;

    const seed = Date.now();
    this.localEngine = new GameEngine(act1Data as unknown as ActDef, seed);
    this.localBots = new BotController(seed + 13);
    const botRoles = (['stage_manager', 'lighting', 'props'] as RoleId[]).filter((r) => r !== role);
    this.localBots.setBotRoles(botRoles);

    this.callbacks.onSnapshot(this.localEngine.getSnapshot());

    this.localTimer = window.setInterval(() => {
      if (!this.localEngine || !this.localBots) return;
      this.localBots.tick(this.localEngine, GAME_CONFIG.TICK_DT);
      this.localEngine.tick(GAME_CONFIG.TICK_DT);
      this.callbacks.onSnapshot(this.localEngine.getSnapshot());
    }, 1000 / GAME_CONFIG.TICK_RATE);
  }

  public connectAndSend(msg: ClientToServerMsg): void {
    this.disconnect();
    this.mode = 'ws';
    this.pendingMsg = msg;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (this.pendingMsg) {
        this.sendRaw(this.pendingMsg);
        this.pendingMsg = null;
      }
    };

    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data)) as ServerToClientMsg;
        if (data.type === 'ROOM_STATE') {
          this.callbacks.onRoomState(data);
        } else if (data.type === 'SNAPSHOT') {
          this.callbacks.onSnapshot(data.snapshot);
        } else if (data.type === 'ERROR') {
          this.callbacks.onError(data.message);
        }
      } catch {
        // Игнорируем некорректные пакеты
      }
    };

    ws.onerror = () => {
      this.callbacks.onError('Не удалось подключиться к серверу. Проверь, что сервер запущен.');
    };

    ws.onclose = () => {
      if (this.mode === 'ws') {
        this.callbacks.onDisconnect();
      }
    };
  }

  public selectRole(role: RoleId): void {
    if (this.mode === 'ws') {
      this.sendRaw({ type: 'SELECT_ROLE', role });
    }
  }

  public startRoomGame(): void {
    if (this.mode === 'ws') {
      this.sendRaw({ type: 'START_GAME' });
    }
  }

  public restartGame(): void {
    if (this.mode === 'solo') {
      this.startSolo(this.localName, this.localRole);
    } else if (this.mode === 'ws') {
      this.sendRaw({ type: 'RESTART_GAME' });
    }
  }

  public sendAction(action: PlayerAction): void {
    if (this.mode === 'solo' && this.localEngine) {
      this.localEngine.applyAction(this.localRole, this.localName, action);
    } else if (this.mode === 'ws') {
      this.sendRaw({ type: 'ACTION', action });
    }
  }

  private sendRaw(msg: ClientToServerMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect(): void {
    if (this.localTimer !== null) {
      clearInterval(this.localTimer);
      this.localTimer = null;
    }
    this.localEngine = null;
    this.localBots = null;

    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.mode = 'none';
  }
}
