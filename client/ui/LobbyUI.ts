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

// Чистое гоночное лобби: левая панель, справа открыт живой 3D-вид на трассу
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
    this.root.className = 'lobby-dock';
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
      <aside class="lobby-panel">
        <div class="brand">
          <div class="brand-kicker">SCRAP DOWNHILL</div>
          <h1>СМЕРТЕЛЬНЫЙ СПУСК</h1>
          <p class="brand-desc">5 трасс, разрушаемые самоделки, гаджеты и апгрейды между заездами.</p>
        </div>

        <div class="form-grid">
          <label class="field">
            <span>Позывной</span>
            <input id="inp-name" type="text" maxlength="16" value="${esc(this.playerName)}" />
          </label>
          <label class="field">
            <span>Режим</span>
            <select id="sel-mode">
              <option value="ffa" ${this.selectedMode === 'ffa' ? 'selected' : ''}>Каждый сам за себя</option>
              <option value="duel" ${this.selectedMode === 'duel' ? 'selected' : ''}>Дуэль 1 на 1</option>
              <option value="teams2v2" ${this.selectedMode === 'teams2v2' ? 'selected' : ''}>Команды 2 на 2</option>
            </select>
          </label>
          ${
            this.selectedMode === 'ffa'
              ? `
            <label class="field">
              <span>Соперники</span>
              <select id="sel-bots">
                ${[1, 3, 5, 7]
                  .map((n) => `<option value="${n}" ${this.botCount === n ? 'selected' : ''}>${n} ботов</option>`)
                  .join('')}
              </select>
            </label>
          `
              : ''
          }
        </div>

        <div class="section-label">Машина</div>
        <div class="vehicle-list">
          ${VEHICLE_LIST.map((id) => {
            const v = VEHICLES[id];
            const act = this.selectedVehicle === id ? 'active' : '';
            return `
              <button type="button" class="veh-item ${act}" data-veh="${id}">
                <div class="veh-row">
                  <span class="veh-swatch" style="background:${v.colorHex};border-color:${v.accentHex}"></span>
                  <span class="veh-title">${v.name}</span>
                  <span class="veh-tag">${v.tag}</span>
                </div>
                <div class="veh-sub">${v.desc}</div>
              </button>
            `;
          }).join('')}
        </div>

        ${this.errorText ? `<div class="error-msg">${esc(this.errorText)}</div>` : ''}

        <div class="lobby-cta">
          <button type="button" class="btn-start" id="btn-solo">Начать заезд</button>

          <div class="online-block">
            <button type="button" class="btn-outline" id="btn-create">Создать комнату</button>
            <div class="join-inline">
              <input id="inp-code" type="text" maxlength="4" value="${esc(this.roomCodeInput)}" placeholder="КОД" />
              <button type="button" class="btn-outline" id="btn-join">Войти</button>
            </div>
          </div>
        </div>

        <div class="keys-help">
          <span><b>WASD</b> газ и руль</span>
          <span><b>Shift</b> дрифт-турбо</span>
          <span><b>Q / ПКМ</b> таран</span>
          <span><b>E / ЛКМ</b> гаджет</span>
          <span><b>Space</b> прыжок / бочка</span>
        </div>
      </aside>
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

    this.root.querySelectorAll<HTMLButtonElement>('.veh-item').forEach((btn) => {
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
        this.setError('Введите 4-буквенный код комнаты.');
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
      <aside class="lobby-panel">
        <div class="brand">
          <div class="brand-kicker">ОНЛАЙН-КОМНАТА</div>
          <h1 class="code-title">${room.code}</h1>
          <div class="share-inline">
            <input type="text" readonly value="${esc(shareUrl)}" />
            <button type="button" class="btn-outline" id="btn-copy">Копировать</button>
          </div>
        </div>

        <div class="section-label">Участники (${room.players.length}/8)</div>
        <div class="roster-list">
          ${room.players
            .map((p) => {
              const v = VEHICLES[p.vehicle];
              const teamTag =
                room.mode === 'teams2v2'
                  ? `<span class="team-badge t${p.team}">${p.team === 0 ? 'Синие' : 'Красные'}</span>`
                  : '';
              return `
                <div class="roster-row">
                  <span><b>${esc(p.name)}</b>${p.isHost ? ' (хост)' : ''} ${teamTag}</span>
                  <span class="dim">${v.name}${p.connected ? '' : ' — откл.'}</span>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="section-label">Ваша машина</div>
        <div class="vehicle-list compact">
          ${VEHICLE_LIST.map((id) => {
            const v = VEHICLES[id];
            return `
              <button type="button" class="veh-item ${this.selectedVehicle === id ? 'active' : ''}" data-veh="${id}">
                <div class="veh-row">
                  <span class="veh-swatch" style="background:${v.colorHex};border-color:${v.accentHex}"></span>
                  <span class="veh-title">${v.name}</span>
                  <span class="veh-tag">${v.tag}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        ${this.errorText ? `<div class="error-msg">${esc(this.errorText)}</div>` : ''}

        <div class="lobby-cta">
          ${
            isHost
              ? `<button type="button" class="btn-start" id="btn-start">Запустить турнир</button>`
              : `<div class="dim-note">Ожидание запуска от хоста...</div>`
          }
          <button type="button" class="btn-flat" id="btn-leave">Выйти из комнаты</button>
        </div>
      </aside>
    `;

    this.root.querySelector('#btn-copy')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      (e.currentTarget as HTMLButtonElement).textContent = 'Скопировано';
    });

    this.root.querySelectorAll<HTMLButtonElement>('.veh-item').forEach((btn) => {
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
