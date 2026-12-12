import { DownhillBotAI } from '../../shared/bots.js';
import { GAME_CONFIG } from '../../shared/config.js';
import { DownhillEngine } from '../../shared/engine.js';
import type {
  ClientToServerMsg,
  GameMode,
  GameSnapshot,
  PlayerInput,
  RoomStateMsg,
  ServerToClientMsg,
  UpgradeId,
  VehicleBuild,
  VehicleTypeId,
} from '../../shared/types.js';

export interface NetCallbacks {
  onRoomState: (state: RoomStateMsg) => void;
  onSnapshot: (snapshot: GameSnapshot) => void;
  onError: (message: string) => void;
  onDisconnect: () => void;
}

// Единый клиентский транспорт: локальный соло-режим через /shared или WebSocket с реконнектом
export class ClientNet {
  private callbacks: NetCallbacks;
  private mode: 'none' | 'solo' | 'ws' = 'none';

  // Соло-состояние
  private localEngine: DownhillEngine | null = null;
  private localBots: DownhillBotAI | null = null;
  private localTimer: number | null = null;
  private lastSoloParams: {
    name: string;
    build: VehicleBuild;
    gameMode: GameMode;
    botCount: number;
    totalRounds: number;
  } | null = null;

  // WebSocket-состояние
  private ws: WebSocket | null = null;
  private myId = 'player1';
  private roomCode: string | null = null;
  private reconnectToken: string | null = null;
  private lastInputSentAt = 0;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public isSolo(): boolean {
    return this.mode === 'solo';
  }

  public getMyId(): string {
    return this.myId;
  }

  public startSolo(
    name: string,
    build: VehicleBuild,
    gameMode: GameMode,
    botCount: number,
    totalRounds = 5,
  ): void {
    this.disconnect();
    this.mode = 'solo';
    this.myId = 'player1';
    this.lastSoloParams = { name, build: { ...build }, gameMode, botCount, totalRounds };

    const seed = Date.now();
    const setups = DownhillEngine.createSoloSetups(name, build.chassis, gameMode, botCount, seed, build);
    this.localEngine = new DownhillEngine(setups, gameMode, seed, totalRounds);
    this.localBots = new DownhillBotAI(seed + 19);

    this.callbacks.onSnapshot(this.localEngine.getSnapshot());

    this.localTimer = window.setInterval(() => {
      if (!this.localEngine || !this.localBots) return;
      this.localBots.tick(this.localEngine, GAME_CONFIG.TICK_DT);
      this.localEngine.tick(GAME_CONFIG.TICK_DT);
      this.callbacks.onSnapshot(this.localEngine.getSnapshot());
    }, 1000 / GAME_CONFIG.TICK_RATE);
  }

  public togglePause(): boolean {
    if (this.mode === 'solo' && this.localEngine) {
      const next = !this.localEngine.isPaused();
      this.localEngine.setPaused(next);
      this.callbacks.onSnapshot(this.localEngine.getSnapshot());
      return next;
    }
    return false;
  }

  public connectAndSend(msg: ClientToServerMsg): void {
    this.disconnect();
    this.mode = 'ws';

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.sendRaw(msg);
    };

    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data)) as ServerToClientMsg;
        if (data.type === 'ROOM_STATE') {
          this.myId = data.youId;
          this.roomCode = data.code;
          this.reconnectToken = data.token;
          try {
            sessionStorage.setItem(`sd_token_${data.code}`, data.token);
          } catch {
            // Игнорируем ограничения storage
          }
          this.callbacks.onRoomState(data);
        } else if (data.type === 'SNAPSHOT') {
          this.callbacks.onSnapshot(data.snapshot);
        } else if (data.type === 'ERROR') {
          this.callbacks.onError(data.message);
        }
      } catch {
        // Игнорируем битые сообщения
      }
    };

    ws.onerror = () => {
      this.callbacks.onError(
        'Онлайн-сервер недоступен. Для игры без сервера нажми «Играть с ботами»!',
      );
    };

    ws.onclose = () => {
      if (this.mode === 'ws') {
        this.callbacks.onDisconnect();
      }
    };
  }

  public tryReconnect(code: string): boolean {
    try {
      const token = sessionStorage.getItem(`sd_token_${code}`);
      if (!token) return false;
      this.connectAndSend({ type: 'RECONNECT_ROOM', code, token });
      return true;
    } catch {
      return false;
    }
  }

  public selectVehicle(vehicle: VehicleTypeId, build?: VehicleBuild): void {
    if (this.mode === 'ws') this.sendRaw({ type: 'SELECT_VEHICLE', vehicle, build });
  }

  public selectMode(gameMode: GameMode, botCount: number): void {
    if (this.mode === 'ws') this.sendRaw({ type: 'SELECT_MODE', mode: gameMode, botCount });
  }

  public startRoomGame(): void {
    if (this.mode === 'ws') this.sendRaw({ type: 'START_GAME' });
  }

  public restartGame(): void {
    if (this.mode === 'solo' && this.lastSoloParams) {
      const p = this.lastSoloParams;
      this.startSolo(p.name, p.build, p.gameMode, p.botCount, p.totalRounds);
    } else if (this.mode === 'ws') {
      this.sendRaw({ type: 'RESTART_GAME' });
    }
  }

  public sendInput(input: PlayerInput): void {
    if (this.mode === 'solo' && this.localEngine) {
      this.localEngine.setInput(this.myId, input);
    } else if (this.mode === 'ws') {
      const now = performance.now();
      if (input.useGadget || input.jump || now - this.lastInputSentAt >= 33) {
        this.lastInputSentAt = now;
        this.sendRaw({ type: 'INPUT', input });
      }
    }
  }

  public pickUpgrade(upgrade: UpgradeId): void {
    if (this.mode === 'solo' && this.localEngine) {
      this.localEngine.pickUpgrade(this.myId, upgrade);
    } else if (this.mode === 'ws') {
      this.sendRaw({ type: 'PICK_UPGRADE', upgrade });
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
    this.roomCode = null;
    this.reconnectToken = null;
    this.mode = 'none';
  }
}
