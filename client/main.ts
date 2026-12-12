import './style.css';
import type { GameSnapshot, PlayerInput } from '../shared/types.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { ClientNet } from './net/ClientNet.js';
import { DownhillScene } from './scene/DownhillScene.js';
import { DraftUI } from './ui/DraftUI.js';
import { HudUI } from './ui/HudUI.js';
import { LobbyUI } from './ui/LobbyUI.js';
import { ResultsUI } from './ui/ResultsUI.js';

const canvasContainer = document.getElementById('canvas-container')!;
const uiLayer = document.getElementById('ui-layer')!;

const scene3d = new DownhillScene(canvasContainer);
const sound = new SoundEngine();

let currentSnap: GameSnapshot | null = null;
let inMatch = false;
const playedSoundIds = new Set<number>();

// Ввод с клавиатуры
const keys = new Set<string>();
let queuedGadget = false;
let queuedJump = false;
let queuedDash = false;

const net = new ClientNet({
  onRoomState: (room) => {
    lobby.setRoomState(room);
    if (room.started && !inMatch) {
      enterMatch();
    }
  },
  onSnapshot: (snap) => {
    currentSnap = snap;
    if (!inMatch) enterMatch();

    const myId = net.getMyId();
    hud.update(snap, myId);
    draft.update(snap, myId);
    results.update(snap, myId);

    // Звуковые события
    for (const ev of snap.events) {
      if (playedSoundIds.has(ev.id)) continue;
      playedSoundIds.add(ev.id);
      sound.play(ev.type);
    }
    if (playedSoundIds.size > 300) playedSoundIds.clear();

    const me = snap.racers.find((r) => r.id === myId);
    const racing = snap.phase === 'racing' && !snap.paused && Boolean(me && !me.finished && me.respawnTimer <= 0);
    sound.updateEngine(me?.vz ?? 0, racing, Boolean(me && (me.nitroTimer > 0 || me.boostTimer > 0)));
  },
  onError: (msg) => {
    lobby.setError(msg);
  },
  onDisconnect: () => {
    exitToLobby('Соединение с сервером потеряно.');
  },
});

const lobby = new LobbyUI(uiLayer, {
  onBuildChange: (build) => {
    scene3d.setGaragePreview(build);
  },
  onTestDrive: (name, build) => {
    sound.unlock();
    enterMatch();
    net.startSolo(name, build, 'ffa', 3, 1);
  },
  onSolo: (name, build, mode, botCount) => {
    sound.unlock();
    enterMatch();
    net.startSolo(name, build, mode, botCount, 5);
  },
  onCreateRoom: (name, build, mode, botCount) => {
    sound.unlock();
    net.connectAndSend({ type: 'CREATE_ROOM', name, vehicle: build.chassis, build, mode, botCount });
  },
  onJoinRoom: (code, name, build) => {
    sound.unlock();
    if (!net.tryReconnect(code)) {
      net.connectAndSend({ type: 'JOIN_ROOM', code, name, vehicle: build.chassis, build });
    }
  },
  onSelectBuild: (build) => net.selectVehicle(build.chassis, build),
  onSelectMode: (mode, botCount) => net.selectMode(mode, botCount),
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
  onToggleMute: () => {
    sound.unlock();
    return sound.toggleMute();
  },
  onVolumeChange: (v) => {
    sound.unlock();
    sound.setVolume(v);
  },
  onTogglePause: () => {
    net.togglePause();
  },
  onUseGadget: () => {
    queuedGadget = true;
  },
  onExit: () => exitToLobby(),
});

const draft = new DraftUI(uiLayer, (upgrade) => {
  sound.unlock();
  net.pickUpgrade(upgrade);
});

const results = new ResultsUI(uiLayer, {
  onRestart: () => {
    playedSoundIds.clear();
    net.restartGame();
  },
  onLobby: () => exitToLobby(),
});

function enterMatch(): void {
  inMatch = true;
  playedSoundIds.clear();
  lobby.hide();
  draft.hide();
  results.hide();
  hud.show(net.isSolo());
}

function exitToLobby(errorMsg?: string): void {
  inMatch = false;
  currentSnap = null;
  playedSoundIds.clear();
  sound.updateEngine(0, false, false);
  net.disconnect();
  hud.hide();
  draft.hide();
  results.hide();
  lobby.setRoomState(null);
  if (errorMsg) lobby.setError(errorMsg);
  lobby.show();
}

// --- Управление ---

window.addEventListener('keydown', (e) => {
  if (!inMatch) return;
  if (document.activeElement?.tagName === 'INPUT') return;
  keys.add(e.code);
  if (e.code === 'KeyE' || e.code === 'KeyF') {
    queuedGadget = true;
  }
  if (e.code === 'KeyQ') {
    queuedDash = true;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    queuedJump = true;
  }
  if (e.code === 'Escape' && net.isSolo()) {
    net.togglePause();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

let draggingGarage = false;
let lastPointerX = 0;

canvasContainer.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (!inMatch) {
    draggingGarage = true;
    lastPointerX = e.clientX;
    return;
  }
  if (e.button === 0) queuedGadget = true;
  if (e.button === 2) queuedDash = true;
});

window.addEventListener('pointermove', (e) => {
  if (!inMatch && draggingGarage) {
    scene3d.rotateGarage(e.clientX - lastPointerX);
    lastPointerX = e.clientX;
  }
});

window.addEventListener('pointerup', () => {
  draggingGarage = false;
});

canvasContainer.addEventListener('contextmenu', (e) => {
  if (inMatch) e.preventDefault();
});

// --- Главный цикл 60 fps ---

let lastTime = performance.now();
function loop(now: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (inMatch && currentSnap?.phase === 'racing' && !currentSnap.paused) {
    let throttle = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) throttle += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) throttle -= 1;

    let steer = 0;
    // Камера смотрит вдоль +Z, поэтому влево по экрану это +X, вправо это -X
    if (keys.has('KeyA') || keys.has('ArrowLeft')) steer += 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) steer -= 1;

    const input: PlayerInput = {
      throttle,
      steer,
      useGadget: queuedGadget,
      jump: queuedJump,
      drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      dash: queuedDash,
    };
    queuedGadget = false;
    queuedJump = false;
    queuedDash = false;
    net.sendInput(input);
  }

  const lookBack = inMatch && (keys.has('KeyC') || keys.has('KeyV'));
  scene3d.update(dt, currentSnap, net.getMyId(), lookBack);
}

requestAnimationFrame(loop);
