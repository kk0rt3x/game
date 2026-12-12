import {
  BUILD_MODULES,
  computeBuildStats,
  createDefaultBuild,
  createEmptyBuild,
  MAX_BUILD_BUDGET,
  SLOT_LABELS,
  SLOT_OPTIONS,
} from '../../shared/buildStats.js';
import { VEHICLES } from '../../shared/config.js';
import type {
  BuildSlotId,
  GameMode,
  ModuleId,
  RoomStateMsg,
  VehicleBuild,
  VehicleTypeId,
} from '../../shared/types.js';

export interface LobbyHandlers {
  onBuildChange: (build: VehicleBuild) => void;
  onTestDrive: (name: string, build: VehicleBuild) => void;
  onSolo: (name: string, build: VehicleBuild, mode: GameMode, botCount: number) => void;
  onCreateRoom: (name: string, build: VehicleBuild, mode: GameMode, botCount: number) => void;
  onJoinRoom: (code: string, name: string, build: VehicleBuild) => void;
  onSelectBuild: (build: VehicleBuild) => void;
  onSelectMode: (mode: GameMode, botCount: number) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

const VEHICLE_LIST: VehicleTypeId[] = ['bathtub', 'sofa', 'cart', 'coffin'];
const SLOT_ORDER: BuildSlotId[] = ['front', 'rear', 'top', 'sideL', 'sideR', 'wheels'];

// Левая панель: конструктор тачки с 3D-превью справа + тест-драйв и турнир
export class LobbyUI {
  private root: HTMLDivElement;
  private handlers: LobbyHandlers;

  private tab: 'garage' | 'play' = 'garage';
  private playerName = 'Гонщик';
  private build: VehicleBuild = createDefaultBuild('bathtub');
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
      this.tab = 'play';
    }

    this.handlers.onBuildChange(this.build);
    this.render();
  }

  public show(): void {
    this.root.classList.remove('hidden');
    this.handlers.onBuildChange(this.build);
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
      if (me?.build) {
        this.build = { ...me.build };
        this.handlers.onBuildChange(this.build);
      }
    }
    this.render();
  }

  private updateBuild(next: VehicleBuild): void {
    this.build = next;
    this.handlers.onBuildChange(this.build);
    if (this.roomState) {
      this.handlers.onSelectBuild(this.build);
    }
    this.render();
  }

  private randomizeBuild(): void {
    const ch = VEHICLE_LIST[Math.floor(Math.random() * VEHICLE_LIST.length)];
    const b = createEmptyBuild(ch);
    for (const slot of SLOT_ORDER) {
      const opts = SLOT_OPTIONS[slot];
      const pick = opts[Math.floor(Math.random() * opts.length)];
      const test = { ...b, [slot]: pick } as VehicleBuild;
      if (!computeBuildStats(test).overBudget) {
        (b as unknown as Record<string, string>)[slot] = pick;
      }
    }
    this.updateBuild(b);
  }

  private render(): void {
    if (this.roomState) {
      this.renderWaitingRoom(this.roomState);
      return;
    }

    const stats = computeBuildStats(this.build);
    const pct = (v: number, min: number, max: number) =>
      Math.max(8, Math.min(100, Math.round(((v - min) / (max - min)) * 100)));

    this.root.innerHTML = `
      <aside class="lobby-panel">
        <div class="brand">
          <div class="brand-kicker">SCRAP DOWNHILL</div>
          <h1>СМЕРТЕЛЬНЫЙ СПУСК</h1>
        </div>

        <div class="tab-bar">
          <button type="button" class="tab-btn ${this.tab === 'garage' ? 'active' : ''}" id="tab-garage">Сборка тачки</button>
          <button type="button" class="tab-btn ${this.tab === 'play' ? 'active' : ''}" id="tab-play">Турнир и онлайн</button>
        </div>

        ${
          this.tab === 'garage'
            ? `
          <div class="section-row">
            <span class="section-label">Основа (шасси)</span>
            <div class="mini-actions">
              <button type="button" class="mini-link" id="btn-strip">Снять всё</button>
              <button type="button" class="mini-link" id="btn-rand">Случайная</button>
            </div>
          </div>
          <div class="chassis-row">
            ${VEHICLE_LIST.map((id) => {
              const v = VEHICLES[id];
              return `<button type="button" class="ch-btn ${this.build.chassis === id ? 'active' : ''}" data-ch="${id}">${v.name}</button>`;
            }).join('')}
          </div>

          <div class="budget-bar">
            <span>БЮДЖЕТ ДЕТАЛЕЙ</span>
            <b>${stats.cost} / ${MAX_BUILD_BUDGET}</b>
          </div>

          <div class="slots-list">
            ${SLOT_ORDER.map((slot) => {
              const current = this.build[slot];
              const curCost = BUILD_MODULES[current].cost;
              return `
                <div class="slot-group">
                  <div class="slot-name">${SLOT_LABELS[slot]}</div>
                  <div class="slot-opts">
                    ${SLOT_OPTIONS[slot]
                      .map((modId) => {
                        const m = BUILD_MODULES[modId];
                        const active = current === modId;
                        const affordable = stats.cost - curCost + m.cost <= MAX_BUILD_BUDGET;
                        return `
                          <button
                            type="button"
                            class="mod-btn ${active ? 'active' : ''}"
                            data-slot="${slot}"
                            data-mod="${modId}"
                            title="${m.desc}"
                            ${!active && !affordable ? 'disabled' : ''}
                          >
                            ${m.name}${m.cost > 0 ? ` <em>${m.cost}</em>` : ''}
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="stats-box">
            <div class="stat-line"><span>Скорость</span><div class="s-track"><div style="width:${pct(stats.speedMult, 0.85, 1.3)}%"></div></div></div>
            <div class="stat-line"><span>Разгон</span><div class="s-track"><div style="width:${pct(stats.accelMult, 0.75, 1.4)}%"></div></div></div>
            <div class="stat-line"><span>Манёвр</span><div class="s-track"><div style="width:${pct(stats.steerMult, 0.8, 1.45)}%"></div></div></div>
            <div class="stat-line"><span>Таран / Броня</span><div class="s-track"><div style="width:${pct((stats.ramPower + stats.hpMult) * 0.5, 0.85, 1.9)}%"></div></div></div>
          </div>

          <div class="lobby-cta">
            <div class="cta-split">
              <button type="button" class="btn-start" id="btn-test">Тест-драйв</button>
              <button type="button" class="btn-outline" id="btn-go-tourney">Турнир (5 трасс)</button>
            </div>
          </div>
          <div class="garage-tip">Крутите машину мышкой справа. Снимайте лишнее ради скорости или ставьте броню и ковш для тарана.</div>
        `
            : `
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

          ${this.errorText ? `<div class="error-msg">${esc(this.errorText)}</div>` : ''}

          <div class="lobby-cta">
            <button type="button" class="btn-start" id="btn-solo">Начать турнир (5 трасс)</button>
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
            <span><b>C</b> взгляд назад</span>
            <span><b>Space</b> прыжок / бочка</span>
          </div>
        `
        }
      </aside>
    `;

    this.root.querySelector('#tab-garage')?.addEventListener('click', () => {
      this.tab = 'garage';
      this.render();
    });
    this.root.querySelector('#tab-play')?.addEventListener('click', () => {
      this.tab = 'play';
      this.render();
    });

    if (this.tab === 'garage') {
      this.root.querySelector('#btn-strip')?.addEventListener('click', () => {
        this.updateBuild(createEmptyBuild(this.build.chassis));
      });
      this.root.querySelector('#btn-rand')?.addEventListener('click', () => {
        this.randomizeBuild();
      });
      this.root.querySelectorAll<HTMLButtonElement>('.ch-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.updateBuild({ ...this.build, chassis: btn.dataset.ch as VehicleTypeId });
        });
      });
      this.root.querySelectorAll<HTMLButtonElement>('.mod-btn:not([disabled])').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = btn.dataset.slot as BuildSlotId;
          const mod = btn.dataset.mod as ModuleId;
          this.updateBuild({ ...this.build, [slot]: mod } as VehicleBuild);
        });
      });
      this.root.querySelector('#btn-test')?.addEventListener('click', () => {
        this.handlers.onTestDrive(this.playerName.trim() || 'Гонщик', this.build);
      });
      this.root.querySelector('#btn-go-tourney')?.addEventListener('click', () => {
        this.handlers.onSolo(
          this.playerName.trim() || 'Гонщик',
          this.build,
          this.selectedMode,
          this.botCount,
        );
      });
    } else {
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
      this.root.querySelector('#btn-solo')?.addEventListener('click', () => {
        this.handlers.onSolo(
          this.playerName.trim() || 'Гонщик',
          this.build,
          this.selectedMode,
          this.botCount,
        );
      });
      this.root.querySelector('#btn-create')?.addEventListener('click', () => {
        this.handlers.onCreateRoom(
          this.playerName.trim() || 'Гонщик',
          this.build,
          this.selectedMode,
          this.botCount,
        );
      });
      this.root.querySelector('#btn-join')?.addEventListener('click', () => {
        if (this.roomCodeInput.length !== 4) {
          this.setError('Введите 4-буквенный код комнаты.');
          return;
        }
        this.handlers.onJoinRoom(this.roomCodeInput, this.playerName.trim() || 'Гонщик', this.build);
      });
    }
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

        ${this.errorText ? `<div class="error-msg">${esc(this.errorText)}</div>` : ''}

        <div class="lobby-cta">
          ${
            isHost
              ? `<button type="button" class="btn-start" id="btn-start">Запустить турнир</button>`
              : `<div class="dim-note">Ожидание запуска от хоста...</div>`
          }
          <button type="button" class="btn-flat" id="btn-leave">Выйти в гараж</button>
        </div>
      </aside>
    `;

    this.root.querySelector('#btn-copy')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      (e.currentTarget as HTMLButtonElement).textContent = 'Скопировано';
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
