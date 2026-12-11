import './style.css';
import { GAME_CONFIG } from '../shared/config.js';
import type { GameSnapshot, RoleId } from '../shared/types.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { ClientNet } from './net/ClientNet.js';
import { TheaterScene } from './scene/TheaterScene.js';
import { HudUI } from './ui/HudUI.js';
import { LobbyUI } from './ui/LobbyUI.js';
import { ResultsUI } from './ui/ResultsUI.js';

const canvasContainer = document.getElementById('canvas-container')!;
const uiLayer = document.getElementById('ui-layer')!;

const theater = new TheaterScene(canvasContainer);
const sound = new SoundEngine();

let currentRole: RoleId = 'stage_manager';
let currentSnapshot: GameSnapshot | null = null;
let inGame = false;
let resultsShown = false;
const playedEventIds = new Set<number>();

// Состояние ввода для осветителя
const keysDown = new Set<string>();
let spotLocalX = 0;
let spotLocalZ = 0.2;
let spotLocalRadius: number = GAME_CONFIG.SPOT_RADIUS_DEFAULT;

const net = new ClientNet({
  onRoomState: (room) => {
    const me = room.players.find((p) => p.id === room.youId);
    if (me?.role) {
      currentRole = me.role;
    }
    lobby.setRoomState(room);
    if (room.started && !inGame) {
      enterGame(currentRole);
    }
  },
  onSnapshot: (snap) => {
    currentSnapshot = snap;
    if (!inGame) {
      enterGame(currentRole);
    }
    hud.update(snap);
    processSoundAndReactions(snap);

    if (snap.phase === 'finished' && snap.summary && !resultsShown) {
      resultsShown = true;
      results.show(snap.summary);
    }
  },
  onError: (msg) => {
    lobby.setError(msg);
  },
  onDisconnect: () => {
    exitToLobby('Соединение с сервером потеряно.');
  },
});

const lobby = new LobbyUI(uiLayer, {
  onSolo: (name, role) => {
    sound.unlock();
    currentRole = role;
    enterGame(role);
    net.startSolo(name, role);
  },
  onCreateRoom: (name, role) => {
    sound.unlock();
    currentRole = role;
    net.connectAndSend({ type: 'CREATE_ROOM', name, role });
  },
  onJoinRoom: (code, name, role) => {
    sound.unlock();
    currentRole = role;
    net.connectAndSend({ type: 'JOIN_ROOM', code, name, role });
  },
  onSelectRole: (role) => {
    currentRole = role;
    net.selectRole(role);
  },
  onStartGame: () => {
    sound.unlock();
    net.startRoomGame();
  },
  onLeaveRoom: () => {
    net.disconnect();
    lobby.setRoomState(null);
  },
});

const hud = new HudUI(uiLayer, {
  onAction: (action) => {
    sound.unlock();
    net.sendAction(action);
  },
  onToggleMute: () => {
    sound.unlock();
    return sound.toggleMute();
  },
  onExit: () => {
    exitToLobby();
  },
});

const results = new ResultsUI(uiLayer, {
  onRestart: () => {
    resultsShown = false;
    playedEventIds.clear();
    net.restartGame();
  },
  onBackToLobby: () => {
    exitToLobby();
  },
});

function enterGame(role: RoleId): void {
  inGame = true;
  resultsShown = false;
  playedEventIds.clear();
  spotLocalX = 0;
  spotLocalZ = 0.2;
  spotLocalRadius = GAME_CONFIG.SPOT_RADIUS_DEFAULT;

  lobby.hide();
  results.hide();
  hud.setRole(role);
  hud.show();
}

function exitToLobby(errorMsg?: string): void {
  inGame = false;
  resultsShown = false;
  currentSnapshot = null;
  playedEventIds.clear();
  net.disconnect();
  hud.hide();
  results.hide();
  lobby.setRoomState(null);
  if (errorMsg) lobby.setError(errorMsg);
  lobby.show();
}

function processSoundAndReactions(snap: GameSnapshot): void {
  for (const ev of snap.recentEvents) {
    if (playedEventIds.has(ev.id)) continue;
    playedEventIds.add(ev.id);
    sound.play(ev.type, ev.intensity);
    if (ev.type === 'applause' || ev.type === 'laugh' || ev.type === 'gasp') {
      theater.triggerAudienceReaction(ev.type);
    }
  }
  if (playedEventIds.size > 200) {
    playedEventIds.clear();
  }
}

// --- Управление Осветителем (клавиатура, мышь, колесо) ---

window.addEventListener('keydown', (e) => {
  if (!inGame || currentRole !== 'lighting') return;
  if (document.activeElement?.tagName === 'INPUT') return;

  const code = e.code;
  keysDown.add(code);

  if (code === 'Digit1') {
    net.sendAction({ type: 'SPOT_COLOR', color: 'warm' });
  } else if (code === 'Digit2') {
    net.sendAction({ type: 'SPOT_COLOR', color: 'cold' });
  } else if (code === 'Digit3') {
    net.sendAction({ type: 'SPOT_COLOR', color: 'red' });
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
});

canvasContainer.addEventListener('pointermove', (e) => {
  if (!inGame || currentRole !== 'lighting') return;
  // Ведём прожектор за курсором при движении по сцене
  const pt = theater.screenToStage(e.clientX, e.clientY);
  if (!pt) return;
  spotLocalX = clamp(pt.x, GAME_CONFIG.STAGE_X_MIN, GAME_CONFIG.STAGE_X_MAX);
  spotLocalZ = clamp(pt.z, GAME_CONFIG.STAGE_Z_MIN, GAME_CONFIG.STAGE_Z_MAX);
  net.sendAction({ type: 'SPOT_MOVE', x: spotLocalX, z: spotLocalZ });
});

window.addEventListener(
  'wheel',
  (e) => {
    if (!inGame || currentRole !== 'lighting') return;
    if ((e.target as HTMLElement)?.closest('.hud-panel')) return;
    spotLocalRadius = clamp(
      spotLocalRadius + (e.deltaY > 0 ? -0.15 : 0.15),
      GAME_CONFIG.SPOT_RADIUS_MIN,
      GAME_CONFIG.SPOT_RADIUS_MAX,
    );
    net.sendAction({ type: 'SPOT_RADIUS', radius: spotLocalRadius });
  },
  { passive: true },
);

// --- Главный цикл рендера (60 fps) ---

let lastFrame = performance.now();
function animate(now: number): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (inGame && currentRole === 'lighting') {
    let dx = 0;
    let dz = 0;
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) dx -= 1;
    if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) dx += 1;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) dz -= 1;
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) dz += 1;

    if (dx !== 0 || dz !== 0) {
      const len = Math.hypot(dx, dz);
      spotLocalX = clamp(
        spotLocalX + (dx / len) * GAME_CONFIG.SPOT_SPEED * dt,
        GAME_CONFIG.STAGE_X_MIN,
        GAME_CONFIG.STAGE_X_MAX,
      );
      spotLocalZ = clamp(
        spotLocalZ + (dz / len) * GAME_CONFIG.SPOT_SPEED * dt,
        GAME_CONFIG.STAGE_Z_MIN,
        GAME_CONFIG.STAGE_Z_MAX,
      );
      net.sendAction({ type: 'SPOT_MOVE', x: spotLocalX, z: spotLocalZ });
    }

    if (keysDown.has('KeyQ') || keysDown.has('Minus')) {
      spotLocalRadius = clamp(
        spotLocalRadius - 1.5 * dt,
        GAME_CONFIG.SPOT_RADIUS_MIN,
        GAME_CONFIG.SPOT_RADIUS_MAX,
      );
      net.sendAction({ type: 'SPOT_RADIUS', radius: spotLocalRadius });
    } else if (keysDown.has('KeyE') || keysDown.has('Equal')) {
      spotLocalRadius = clamp(
        spotLocalRadius + 1.5 * dt,
        GAME_CONFIG.SPOT_RADIUS_MIN,
        GAME_CONFIG.SPOT_RADIUS_MAX,
      );
      net.sendAction({ type: 'SPOT_RADIUS', radius: spotLocalRadius });
    }
  }

  theater.update(dt, currentSnapshot);
}

requestAnimationFrame(animate);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
