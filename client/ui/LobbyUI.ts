import { ROLE_INFO } from '../../shared/config.js';
import type { RoleId, RoomStateMsg } from '../../shared/types.js';

export interface LobbyHandlers {
  onSolo: (name: string, role: RoleId) => void;
  onCreateRoom: (name: string, role: RoleId) => void;
  onJoinRoom: (code: string, name: string, role: RoleId) => void;
  onSelectRole: (role: RoleId) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

// Экран лобби: выбор имени, роли, соло-режим и комнаты по коду
export class LobbyUI {
  private root: HTMLDivElement;
  private handlers: LobbyHandlers;
  private selectedRole: RoleId = 'stage_manager';
  private playerName = 'Техник';
  private roomCodeInput = '';
  private errorText = '';
  private roomState: RoomStateMsg | null = null;

  constructor(parent: HTMLElement, handlers: LobbyHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'lobby-screen';
    parent.appendChild(this.root);

    // Считываем ?room=ABCD из URL если есть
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
      const me = state.players.find((p) => p.id === state.youId);
      if (me?.role) this.selectedRole = me.role;
    }
    this.render();
  }

  public getSelectedRole(): RoleId {
    return this.selectedRole;
  }

  private render(): void {
    if (this.roomState) {
      this.renderWaitingRoom(this.roomState);
      return;
    }

    const roles: RoleId[] = ['stage_manager', 'lighting', 'props'];
    this.root.innerHTML = `
      <div class="lobby-card">
        <div class="lobby-header">
          <div class="lobby-eyebrow">КООПЕРАТИВНЫЙ ТЕАТР ТЕНЕЙ • 1–3 ИГРОКА</div>
          <h1>ЗАКУЛИСЬЕ</h1>
          <p class="lobby-sub">Зрители видят пьесу. Вы работаете в темноте. Удержите веру зала до финала акта.</p>
        </div>

        <div class="lobby-field">
          <label for="player-name-input">Ваше имя</label>
          <input id="player-name-input" type="text" maxlength="18" value="${escapeHtml(this.playerName)}" placeholder="Например, Иван" />
        </div>

        <div class="lobby-field">
          <label>Выберите роль</label>
          <div class="role-grid">
            ${roles
              .map((r) => {
                const info = ROLE_INFO[r];
                const active = this.selectedRole === r ? 'active' : '';
                return `
                  <button type="button" class="role-card ${active}" data-role="${r}">
                    <div class="role-title">${info.name}</div>
                    <div class="role-short">${info.short}</div>
                    <div class="role-desc">${info.description}</div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        ${this.errorText ? `<div class="lobby-error">${escapeHtml(this.errorText)}</div>` : ''}

        <div class="lobby-actions">
          <button type="button" class="btn btn-primary btn-lg" id="btn-solo">
            🎭 Играть с ботами (Соло)
          </button>

          <div class="lobby-divider"><span>или кооператив по сети</span></div>

          <div class="coop-row">
            <button type="button" class="btn btn-secondary" id="btn-create">
              Создать комнату
            </button>
            <div class="join-box">
              <input id="room-code-input" type="text" maxlength="4" value="${escapeHtml(this.roomCodeInput)}" placeholder="КОД" />
              <button type="button" class="btn btn-secondary" id="btn-join">Войти</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const nameInput = this.root.querySelector('#player-name-input') as HTMLInputElement;
    const codeInput = this.root.querySelector('#room-code-input') as HTMLInputElement;

    nameInput.addEventListener('input', () => {
      this.playerName = nameInput.value;
    });
    codeInput.addEventListener('input', () => {
      this.roomCodeInput = codeInput.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      codeInput.value = this.roomCodeInput;
    });

    this.root.querySelectorAll<HTMLButtonElement>('.role-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedRole = btn.dataset.role as RoleId;
        this.render();
      });
    });

    this.root.querySelector('#btn-solo')?.addEventListener('click', () => {
      this.handlers.onSolo(this.playerName.trim() || 'Игрок', this.selectedRole);
    });

    this.root.querySelector('#btn-create')?.addEventListener('click', () => {
      this.handlers.onCreateRoom(this.playerName.trim() || 'Игрок', this.selectedRole);
    });

    this.root.querySelector('#btn-join')?.addEventListener('click', () => {
      const code = this.roomCodeInput.trim().toUpperCase();
      if (code.length !== 4) {
        this.setError('Введите 4-буквенный код комнаты.');
        return;
      }
      this.handlers.onJoinRoom(code, this.playerName.trim() || 'Игрок', this.selectedRole);
    });
  }

  private renderWaitingRoom(room: RoomStateMsg): void {
    const me = room.players.find((p) => p.id === room.youId);
    const isHost = Boolean(me?.isHost);
    const roles: RoleId[] = ['stage_manager', 'lighting', 'props'];
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;

    this.root.innerHTML = `
      <div class="lobby-card">
        <div class="lobby-header">
          <div class="lobby-eyebrow">КОМНАТА ЗАКУЛИСЬЯ</div>
          <h1 class="room-code-big">${room.code}</h1>
          <div class="share-row">
            <input type="text" readonly value="${escapeHtml(shareUrl)}" id="share-url-input" />
            <button type="button" class="btn btn-secondary" id="btn-copy-link">Скопировать ссылку</button>
          </div>
        </div>

        <div class="lobby-field">
          <label>Труппа (свободные роли займут боты)</label>
          <div class="role-grid">
            ${roles
              .map((r) => {
                const info = ROLE_INFO[r];
                const occupant = room.players.find((p) => p.role === r);
                const isMine = occupant?.id === room.youId;
                const takenByOther = Boolean(occupant && !isMine);
                return `
                  <button
                    type="button"
                    class="role-card ${isMine ? 'active' : ''} ${takenByOther ? 'taken' : ''}"
                    data-role="${r}"
                    ${takenByOther ? 'disabled' : ''}
                  >
                    <div class="role-title">${info.name}</div>
                    <div class="role-occupant">
                      ${occupant ? `👤 ${escapeHtml(occupant.name)}${occupant.isHost ? ' ★' : ''}` : '🤖 Займёт бот'}
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        ${this.errorText ? `<div class="lobby-error">${escapeHtml(this.errorText)}</div>` : ''}

        <div class="lobby-actions">
          ${
            isHost
              ? `<button type="button" class="btn btn-primary btn-lg" id="btn-start-room">🎬 Начать спектакль</button>`
              : `<div class="waiting-host-note">Ожидаем, пока хост начнёт спектакль...</div>`
          }
          <button type="button" class="btn btn-ghost" id="btn-leave-room">Выйти из комнаты</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-copy-link')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      const btn = this.root.querySelector('#btn-copy-link') as HTMLButtonElement;
      if (btn) btn.textContent = 'Скопировано!';
    });

    this.root.querySelectorAll<HTMLButtonElement>('.role-card:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.dataset.role as RoleId;
        this.selectedRole = role;
        this.handlers.onSelectRole(role);
      });
    });

    this.root.querySelector('#btn-start-room')?.addEventListener('click', () => {
      this.handlers.onStartGame();
    });

    this.root.querySelector('#btn-leave-room')?.addEventListener('click', () => {
      this.roomState = null;
      this.handlers.onLeaveRoom();
    });
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
