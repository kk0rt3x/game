import { VEHICLES } from '../../shared/config.js';
import type { GameMode, RoomStateMsg, VehicleTypeId } from '../../shared/types.js';

export interface LobbyHandlers {
  onSolo: (name: string, vehicle: VehicleTypeId, mode: GameMode, botCount: number) => void;
  onCreateRoom: (name: string, vehicle: VehicleTypeId, mode: GameMode, botCount: number) => void;
  onJoinRoom: (code: string, name: string, vehicle: VehicleTypeId) => void;
  onSelectVehicle: (vehicle: VehicleTypeId) => void;
  onSelectMode: (mode: GameMode, botCount: number) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

const VEHICLE_LIST: VehicleTypeId[] = ['bathtub', 'sofa', 'cart', 'coffin'];

// Лобби: выбор тачки, режима (FFA / 1v1 / 2x2), старт с ботами или онлайн-комната по коду
export class LobbyUI {
  private root: HTMLDivElement;
  private handlers: LobbyHandlers;

  private playerName = 'Гонщик';
  private selectedVehicle: VehicleTypeId = 'bathtub';
  private selectedMode: GameMode = 'ffa';
  private botCount = 3;
  private roomCodeInput = '';
  private errorText = '';
  private roomState: RoomStateMsg | null = null;

  constructor(parent: HTMLElement, handlers: LobbyHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'overlay-screen';
    parent.appendChild(this.root);

    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      this.roomCodeInput = code.toUpperCase().slice(0, 4);
    }

    this.render();
  }

  public show(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public setError(msg: string): void {
    this.errorText = msg;
    this.render();
  }

  public setRoomState(state: RoomStateMsg | null): void {
    this.roomState = state;
    this.errorText = '';
    if (state) {
      this.selectedMode = state.mode;
      this.botCount = state.botCount;
      const me = state.players.find((p) => p.id === state.youId);
      if (me) this.selectedVehicle = me.vehicle;
    }
    this.render();
  }

  private render(): void {
    if (this.roomState) {
      this.renderWaitingRoom(this.roomState);
      return;
    }

    this.root.innerHTML = `
      <div class="card lobby-card">
        <div class="card-head">
          <div class="eyebrow">3D БОЕВОЙ РОГАЛИК-СПУСК • 5 ТРАСС • 1–8 ИГРОКОВ</div>
          <h1>СМЕРТЕЛЬНЫЙ СПУСК</h1>
          <p class="subtitle">Несись с горы, разноси соперников гаджетами и собирай апгрейды на тачку после каждого заезда!</p>
        </div>

        <div class="lobby-top-row">
          <div class="field">
            <label for="inp-name">Имя</label>
            <input id="inp-name" type="text" maxlength="16" value="${esc(this.playerName)}" />
          </div>
          <div class="field">
            <label for="sel-mode">Режим</label>
            <select id="sel-mode">
              <option value="ffa" ${this.selectedMode === 'ffa' ? 'selected' : ''}>Каждый сам за себя</option>
              <option value="duel" ${this.selectedMode === 'duel' ? 'selected' : ''}>Дуэль 1 на 1</option>
              <option value="teams2v2" ${this.selectedMode === 'teams2v2' ? 'selected' : ''}>Команды 2×2</option>
            </select>
          </div>
          ${
            this.selectedMode === 'ffa'
              ? `
            <div class="field">
              <label for="sel-bots">Соперники-боты</label>
              <select id="sel-bots">
                ${[1, 3, 5, 7]
                  .map((n) => `<option value="${n}" ${this.botCount === n ? 'selected' : ''}>${n} ботов</option>`)
                  .join('')}
              </select>
            </div>
          `
              : ''
          }
        </div>

        <div class="field">
          <label>Выбери самоделку</label>
          <div class="vehicle-grid">
            ${VEHICLE_LIST.map((id) => {
              const v = VEHICLES[id];
              const act = this.selectedVehicle === id ? 'active' : '';
              return `
                <button type="button" class="veh-card ${act}" data-veh="${id}">
                  <div class="veh-emoji">${v.emoji}</div>
                  <div class="veh-name">${v.name}</div>
                  <div class="veh-desc">${v.desc}</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${this.errorText ? `<div class="error-box">${esc(this.errorText)}</div>` : ''}

        <div class="lobby-btns">
          <button type="button" class="btn btn-primary btn-xl" id="btn-solo">
            🚀 ПОГНАЛИ! (Играть с ботами)
          </button>

          <div class="coop-bar">
            <button type="button" class="btn btn-secondary" id="btn-create">Создать онлайн-комнату</button>
            <div class="join-group">
              <input id="inp-code" type="text" maxlength="4" value="${esc(this.roomCodeInput)}" placeholder="КОД" />
              <button type="button" class="btn btn-secondary" id="btn-join">Войти</button>
            </div>
          </div>
        </div>

        <div class="controls-strip">
          <span><b>W/A/S/D</b> — газ и руль</span>
          <span><b>E / ЛКМ</b> — гаджет</span>
          <span><b>Shift</b> — дрифт-турбо</span>
          <span><b>Q / ПКМ</b> — таран-рывок</span>
          <span><b>Space</b> — прыжок / бочка в воздухе</span>
        </div>
      </div>
    `;

    const nameInp = this.root.querySelector('#inp-name') as HTMLInputElement;
    nameInp.addEventListener('input', () => {
      this.playerName = nameInp.value;
    });

    const modeSel = this.root.querySelector('#sel-mode') as HTMLSelectElement;
    modeSel.addEventListener('change', () => {
      this.selectedMode = modeSel.value as GameMode;
      this.render();
    });

    const botSel = this.root.querySelector('#sel-bots') as HTMLSelectElement | null;
    botSel?.addEventListener('change', () => {
      this.botCount = Number(botSel.value);
    });

    const codeInp = this.root.querySelector('#inp-code') as HTMLInputElement;
    codeInp.addEventListener('input', () => {
      this.roomCodeInput = codeInp.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      codeInp.value = this.roomCodeInput;
    });

    this.root.querySelectorAll<HTMLButtonElement>('.veh-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedVehicle = btn.dataset.veh as VehicleTypeId;
        this.render();
      });
    });

    this.root.querySelector('#btn-solo')?.addEventListener('click', () => {
      this.handlers.onSolo(
        this.playerName.trim() || 'Гонщик',
        this.selectedVehicle,
        this.selectedMode,
        this.botCount,
      );
    });

    this.root.querySelector('#btn-create')?.addEventListener('click', () => {
      this.handlers.onCreateRoom(
        this.playerName.trim() || 'Гонщик',
        this.selectedVehicle,
        this.selectedMode,
        this.botCount,
      );
    });

    this.root.querySelector('#btn-join')?.addEventListener('click', () => {
      if (this.roomCodeInput.length !== 4) {
        this.setError('Введи 4-буквенный код комнаты.');
        return;
      }
      this.handlers.onJoinRoom(
        this.roomCodeInput,
        this.playerName.trim() || 'Гонщик',
        this.selectedVehicle,
      );
    });
  }

  private renderWaitingRoom(room: RoomStateMsg): void {
    const me = room.players.find((p) => p.id === room.youId);
    const isHost = Boolean(me?.isHost);
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;

    this.root.innerHTML = `
      <div class="card lobby-card">
        <div class="card-head">
          <div class="eyebrow">ОНЛАЙН-КОМНАТА</div>
          <h1 class="room-code">${room.code}</h1>
          <div class="share-row">
            <input type="text" readonly value="${esc(shareUrl)}" />
            <button type="button" class="btn btn-secondary" id="btn-copy">Скопировать ссылку</button>
          </div>
        </div>

        <div class="field">
          <label>Гонщики в комнате (${room.players.length}/8)</label>
          <div class="player-list">
            ${room.players
              .map((p) => {
                const v = VEHICLES[p.vehicle];
                const teamBadge =
                  room.mode === 'teams2v2'
                    ? `<span class="team-pill t${p.team}">${p.team === 0 ? 'Синие' : 'Красные'}</span>`
                    : '';
                return `
                  <div class="player-row">
                    <span>${v.emoji} <b>${esc(p.name)}</b> ${p.isHost ? '★' : ''} ${teamBadge}</span>
                    <span class="muted">${v.name}${p.connected ? '' : ' (откл.)'}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="field">
          <label>Твоя самоделка</label>
          <div class="vehicle-grid compact">
            ${VEHICLE_LIST.map((id) => {
              const v = VEHICLES[id];
              return `
                <button type="button" class="veh-card ${this.selectedVehicle === id ? 'active' : ''}" data-veh="${id}">
                  <div class="veh-emoji">${v.emoji}</div>
                  <div class="veh-name">${v.name}</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${this.errorText ? `<div class="error-box">${esc(this.errorText)}</div>` : ''}

        <div class="lobby-btns">
          ${
            isHost
              ? `<button type="button" class="btn btn-primary btn-xl" id="btn-start">🏁 НАЧАТЬ ТУРНИР (5 ТРАСС)</button>`
              : `<div class="waiting-note">Ждём, пока хост запустит спуск...</div>`
          }
          <button type="button" class="btn btn-ghost" id="btn-leave">Выйти из комнаты</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-copy')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      (e.currentTarget as HTMLButtonElement).textContent = 'Скопировано!';
    });

    this.root.querySelectorAll<HTMLButtonElement>('.veh-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedVehicle = btn.dataset.veh as VehicleTypeId;
        this.handlers.onSelectVehicle(this.selectedVehicle);
      });
    });

    this.root.querySelector('#btn-start')?.addEventListener('click', () => {
      this.handlers.onStartGame();
    });

    this.root.querySelector('#btn-leave')?.addEventListener('click', () => {
      this.roomState = null;
      this.handlers.onLeaveRoom();
    });
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
