import {
  DOORS,
  LIGHT_COLORS,
  PROP_ITEMS,
  ROLE_INFO,
} from '../../shared/config.js';
import type {
  DoorId,
  GameSnapshot,
  LightColorId,
  PlayerAction,
  PropId,
  RoleId,
} from '../../shared/types.js';

export interface HudHandlers {
  onAction: (action: PlayerAction) => void;
  onToggleMute: () => boolean;
  onExit: () => void;
}

const PROP_LIST: PropId[] = ['dagger', 'bouquet', 'skull', 'letter', 'chalice', 'crown'];
const COLOR_LIST: LightColorId[] = ['warm', 'cold', 'red'];

// Игровой HUD: верхняя панель веры зала + панели по краям под каждую роль
export class HudUI {
  private root: HTMLDivElement;
  private handlers: HudHandlers;
  private role: RoleId = 'stage_manager';

  // Верхние элементы
  private faithBarEl!: HTMLDivElement;
  private faithValEl!: HTMLSpanElement;
  private timerEl!: HTMLSpanElement;
  private sceneTitleEl!: HTMLSpanElement;
  private toneBadgeEl!: HTMLSpanElement;
  private roleBadgeEl!: HTMLSpanElement;
  private muteBtnEl!: HTMLButtonElement;
  private chaosBannerEl!: HTMLDivElement;

  // Левая и правая колонки
  private leftPanelEl!: HTMLDivElement;
  private rightPanelEl!: HTMLDivElement;

  // Рация
  private radioFeedEl!: HTMLDivElement;
  private lastRadioId = 0;

  // Локальное состояние Реквизитора
  private selectedProp: PropId | null = null;
  private holdingSpareProp: PropId | null = null;

  // Локальное состояние Помрежа (быстрые команды)
  private quickProp: PropId = 'bouquet';
  private quickDoor: DoorId = 'left';

  constructor(parent: HTMLElement, handlers: HudHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'hud-layer hidden';
    parent.appendChild(this.root);
    this.buildShell();
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-top-left">
          <span class="badge role-badge" id="hud-role-badge"></span>
          <span class="scene-title" id="hud-scene-title"></span>
          <span class="badge tone-badge" id="hud-tone-badge"></span>
        </div>

        <div class="hud-top-center">
          <div class="faith-wrap">
            <div class="faith-head">
              <span>Вера зала</span>
              <span id="hud-faith-val">60</span>
            </div>
            <div class="faith-track">
              <div class="faith-fill" id="hud-faith-bar" style="width: 60%"></div>
            </div>
          </div>
          <div class="act-timer" id="hud-timer">00:00 / 03:00</div>
        </div>

        <div class="hud-top-right">
          <button type="button" class="btn btn-icon" id="hud-mute-btn" title="Звук">🔊</button>
          <button type="button" class="btn btn-ghost btn-sm" id="hud-exit-btn">Выйти</button>
        </div>
      </div>

      <div class="chaos-banner hidden" id="hud-chaos-banner"></div>

      <div class="hud-sides">
        <div class="hud-panel hud-left" id="hud-left"></div>
        <div class="hud-panel hud-right" id="hud-right"></div>
      </div>
    `;

    this.faithBarEl = this.root.querySelector('#hud-faith-bar')!;
    this.faithValEl = this.root.querySelector('#hud-faith-val')!;
    this.timerEl = this.root.querySelector('#hud-timer')!;
    this.sceneTitleEl = this.root.querySelector('#hud-scene-title')!;
    this.toneBadgeEl = this.root.querySelector('#hud-tone-badge')!;
    this.roleBadgeEl = this.root.querySelector('#hud-role-badge')!;
    this.muteBtnEl = this.root.querySelector('#hud-mute-btn')!;
    this.chaosBannerEl = this.root.querySelector('#hud-chaos-banner')!;
    this.leftPanelEl = this.root.querySelector('#hud-left')!;
    this.rightPanelEl = this.root.querySelector('#hud-right')!;

    this.muteBtnEl.addEventListener('click', () => {
      const muted = this.handlers.onToggleMute();
      this.muteBtnEl.textContent = muted ? '🔇' : '🔊';
    });

    this.root.querySelector('#hud-exit-btn')?.addEventListener('click', () => {
      this.handlers.onExit();
    });
  }

  public setRole(role: RoleId): void {
    this.role = role;
    this.selectedProp = null;
    this.holdingSpareProp = null;
    this.lastRadioId = 0;
    this.roleBadgeEl.textContent = ROLE_INFO[role].name;
    this.buildRolePanels();
  }

  public show(): void {
    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  private buildRolePanels(): void {
    this.leftPanelEl.innerHTML = '';
    this.rightPanelEl.innerHTML = '';

    if (this.role === 'stage_manager') {
      this.buildStageManagerLeft();
      this.buildRightRadio(true);
    } else if (this.role === 'lighting') {
      this.buildLightingLeft();
      this.buildRightRadio(false);
    } else {
      this.buildPropsLeft();
      this.buildRightRadio(false);
    }
  }

  private buildStageManagerLeft(): void {
    this.leftPanelEl.innerHTML = `
      <div class="panel-title">📜 Сценарий (30 с вперёд)</div>
      <div class="sm-controls">
        <button type="button" class="btn btn-go" id="sm-go-btn">▶ ПОШЁЛ</button>
        <div class="sm-sub-row">
          <button type="button" class="btn btn-warn" id="sm-prompter-btn">💬 Суфлёр</button>
          <button type="button" class="btn btn-ghost" id="sm-skip-btn">⏭ Пропустить cue</button>
        </div>
      </div>
      <div class="script-list" id="sm-script-list"></div>
    `;

    this.leftPanelEl.querySelector('#sm-go-btn')?.addEventListener('click', () => {
      this.handlers.onAction({ type: 'SM_GO' });
    });
    this.leftPanelEl.querySelector('#sm-prompter-btn')?.addEventListener('click', () => {
      this.handlers.onAction({ type: 'SM_PROMPTER' });
    });
    this.leftPanelEl.querySelector('#sm-skip-btn')?.addEventListener('click', () => {
      this.handlers.onAction({ type: 'SM_SKIP_CUE' });
    });
  }

  private buildLightingLeft(): void {
    this.leftPanelEl.innerHTML = `
      <div class="panel-title">💡 Пульт осветителя</div>
      <div class="light-status" id="light-status">Ждём команду по рации...</div>
      <div class="panel-subtitle">Цвет фильтра (клавиши 1 / 2 / 3)</div>
      <div class="color-btn-row">
        ${COLOR_LIST.map((c) => {
          const info = LIGHT_COLORS[c];
          return `
            <button type="button" class="btn color-btn" data-color="${c}">
              <span class="color-dot" style="background:${info.hex}"></span>
              ${info.key}: ${info.name}
            </button>
          `;
        }).join('')}
      </div>
      <div class="panel-subtitle">Размер пятна (колесо мыши или Q / E)</div>
      <div class="radius-readout" id="light-radius-val">1.7 м</div>
      <div class="controls-hint">
        <strong>Управление:</strong><br/>
        • Мышь по сцене или WASD / Стрелки — вести луч<br/>
        • Колесо мыши или Q/E — размер пятна<br/>
        • 1 / 2 / 3 — цвет фильтра
      </div>
    `;

    this.leftPanelEl.querySelectorAll<HTMLButtonElement>('.color-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onAction({
          type: 'SPOT_COLOR',
          color: btn.dataset.color as LightColorId,
        });
      });
    });
  }

  private buildPropsLeft(): void {
    this.leftPanelEl.innerHTML = `
      <div class="panel-title">🎭 Стеллаж реквизитора</div>
      <div class="panel-subtitle">1. Выбери предмет → 2. Выбери дверь (1 с)</div>
      <div class="prop-grid" id="props-rack">
        ${PROP_LIST.map((id) => {
          const item = PROP_ITEMS[id];
          return `
            <button type="button" class="prop-btn" data-prop="${id}">
              <span class="prop-icon">${item.icon}</span>
              <span class="prop-name">${item.name}</span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="door-row">
        <button type="button" class="btn btn-door" data-door="left">🚪 Левая дверь</button>
        <button type="button" class="btn btn-door" data-door="right">🚪 Правая дверь</button>
      </div>

      <div class="delivery-status" id="props-delivery-status"></div>

      <div class="spare-box hidden" id="props-spare-box">
        <div class="spare-title" id="props-spare-title">⚠ Пропал реквизит!</div>
        <button type="button" class="btn btn-warn spare-hold-btn" id="props-spare-btn">
          Зажать на 3 с — достать запасной
        </button>
        <div class="spare-bar-track">
          <div class="spare-bar-fill" id="props-spare-bar" style="width: 0%"></div>
        </div>
      </div>
    `;

    this.leftPanelEl.querySelectorAll<HTMLButtonElement>('.prop-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('lost')) return;
        this.selectedProp = btn.dataset.prop as PropId;
        this.syncSelectedPropUI();
      });
    });

    this.leftPanelEl.querySelectorAll<HTMLButtonElement>('.btn-door').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.selectedProp) return;
        const door = btn.dataset.door as DoorId;
        this.handlers.onAction({
          type: 'PROP_DELIVER',
          prop: this.selectedProp,
          door,
        });
        this.selectedProp = null;
        this.syncSelectedPropUI();
      });
    });

    const spareBtn = this.leftPanelEl.querySelector('#props-spare-btn') as HTMLButtonElement;
    const startHold = () => {
      const target = spareBtn.dataset.prop as PropId | undefined;
      if (!target) return;
      this.holdingSpareProp = target;
      this.handlers.onAction({ type: 'PROP_SPARE_HOLD', prop: target, holding: true });
    };
    const stopHold = () => {
      if (!this.holdingSpareProp) return;
      this.holdingSpareProp = null;
      this.handlers.onAction({ type: 'PROP_SPARE_HOLD', prop: null, holding: false });
    };

    spareBtn.addEventListener('pointerdown', startHold);
    window.addEventListener('pointerup', stopHold);
    spareBtn.addEventListener('pointerleave', stopHold);
  }

  private syncSelectedPropUI(): void {
    this.leftPanelEl.querySelectorAll<HTMLButtonElement>('.prop-btn').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.prop === this.selectedProp);
    });
  }

  private buildRightRadio(includeQuickCommands: boolean): void {
    this.rightPanelEl.innerHTML = `
      <div class="panel-title">📻 Рация закулисья</div>
      ${
        includeQuickCommands
          ? `
        <div class="quick-radio">
          <div class="quick-row">
            <button type="button" class="btn btn-quick" data-msg="Свет на Графа Орлова!">💡 Свет: Граф</button>
            <button type="button" class="btn btn-quick" data-msg="Свет на Графиню Лизу!">💡 Свет: Графиня</button>
          </div>
          <div class="quick-row">
            <button type="button" class="btn btn-quick" data-msg="Фильтр: Тёплый!">🟡 Тёплый</button>
            <button type="button" class="btn btn-quick" data-msg="Фильтр: Холодный!">🔵 Холодный</button>
            <button type="button" class="btn btn-quick" data-msg="Фильтр: Красный!">🔴 Красный</button>
          </div>
          <div class="quick-prop-builder">
            <select id="quick-prop-select">
              ${PROP_LIST.map((id) => `<option value="${id}">${PROP_ITEMS[id].icon} ${PROP_ITEMS[id].name}</option>`).join('')}
            </select>
            <select id="quick-door-select">
              <option value="left">Левая дверь</option>
              <option value="right">Правая дверь</option>
            </select>
            <button type="button" class="btn btn-quick" id="quick-prop-send">Подать!</button>
          </div>
          <div class="quick-row">
            <button type="button" class="btn btn-quick" data-msg="Готовность! Скоро cue!">⚡ Готовность</button>
            <button type="button" class="btn btn-quick" data-msg="Стоп! Ждём паузу!">✋ Стоп</button>
          </div>
        </div>
      `
          : ''
      }
      <div class="radio-feed" id="hud-radio-feed"></div>
      <form class="radio-form" id="hud-radio-form">
        <input type="text" id="hud-radio-input" maxlength="100" placeholder="Сообщение в рацию..." autocomplete="off" />
        <button type="submit" class="btn btn-secondary btn-sm">→</button>
      </form>
    `;

    this.radioFeedEl = this.rightPanelEl.querySelector('#hud-radio-feed')!;

    if (includeQuickCommands) {
      this.rightPanelEl.querySelectorAll<HTMLButtonElement>('.btn-quick[data-msg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.handlers.onAction({
            type: 'RADIO_MSG',
            text: btn.dataset.msg ?? '',
            urgent: true,
          });
        });
      });

      const propSel = this.rightPanelEl.querySelector('#quick-prop-select') as HTMLSelectElement;
      const doorSel = this.rightPanelEl.querySelector('#quick-door-select') as HTMLSelectElement;
      propSel.value = this.quickProp;
      doorSel.value = this.quickDoor;
      propSel.addEventListener('change', () => {
        this.quickProp = propSel.value as PropId;
      });
      doorSel.addEventListener('change', () => {
        this.quickDoor = doorSel.value as DoorId;
      });

      this.rightPanelEl.querySelector('#quick-prop-send')?.addEventListener('click', () => {
        const pName = PROP_ITEMS[this.quickProp].name;
        const dName = DOORS[this.quickDoor].name.toLowerCase();
        this.handlers.onAction({
          type: 'RADIO_MSG',
          text: `Реквизит: ${pName} в ${dName}!`,
          urgent: true,
        });
      });
    }

    const form = this.rightPanelEl.querySelector('#hud-radio-form') as HTMLFormElement;
    const input = this.rightPanelEl.querySelector('#hud-radio-input') as HTMLInputElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      this.handlers.onAction({ type: 'RADIO_MSG', text });
      input.value = '';
    });
  }

  public update(snap: GameSnapshot): void {
    // 1. Верхняя панель
    const faithInt = Math.round(snap.faith);
    this.faithValEl.textContent = `${faithInt}`;
    this.faithBarEl.style.width = `${Math.max(0, Math.min(100, snap.faith))}%`;
    this.faithBarEl.className =
      'faith-fill ' + (faithInt < 25 ? 'danger' : faithInt < 50 ? 'warn' : 'good');

    this.timerEl.textContent = `${formatTime(snap.actTime)} / ${formatTime(snap.totalActDuration)}`;
    this.sceneTitleEl.textContent = snap.sceneTitle;
    this.toneBadgeEl.textContent = snap.sceneTone === 'comedy' ? '😄 Комедия' : '🎭 Трагедия';
    this.toneBadgeEl.className = `badge tone-badge ${snap.sceneTone}`;

    // Баннер активных проблем (видит помреж, а также важные предупреждения для ролей)
    if (snap.activeChaos.length > 0 && (this.role === 'stage_manager' || snap.lostProps.length > 0)) {
      const relevant =
        this.role === 'stage_manager'
          ? snap.activeChaos
          : snap.activeChaos.filter((c) => c.type === 'PROP_LOST' || this.role === 'lighting');
      if (relevant.length > 0) {
        this.chaosBannerEl.textContent = relevant.map((c) => `⚠ ${c.message}`).join('  •  ');
        this.chaosBannerEl.classList.remove('hidden');
      } else {
        this.chaosBannerEl.classList.add('hidden');
      }
    } else if (snap.phase === 'waiting_go' && this.role === 'stage_manager') {
      this.chaosBannerEl.textContent = '▶ Жми «ПОШЁЛ», чтобы запустить сцену! Зрители ждут.';
      this.chaosBannerEl.classList.remove('hidden');
    } else {
      this.chaosBannerEl.classList.add('hidden');
    }

    // 2. Обновляем ленту рации только если появились новые сообщения
    const latest = snap.radio[snap.radio.length - 1];
    if (latest && latest.id !== this.lastRadioId) {
      this.lastRadioId = latest.id;
      this.radioFeedEl.innerHTML = snap.radio
        .map(
          (m) => `
          <div class="radio-msg ${m.role} ${m.urgent ? 'urgent' : ''}">
            <span class="radio-sender">${escapeHtml(m.sender)}:</span>
            <span>${escapeHtml(m.text)}</span>
          </div>
        `,
        )
        .join('');
      this.radioFeedEl.scrollTop = this.radioFeedEl.scrollHeight;
    }

    // 3. Обновление левой панели по ролям
    if (this.role === 'stage_manager') {
      this.updateStageManager(snap);
    } else if (this.role === 'lighting') {
      this.updateLighting(snap);
    } else {
      this.updateProps(snap);
    }
  }

  private updateStageManager(snap: GameSnapshot): void {
    const goBtn = this.leftPanelEl.querySelector('#sm-go-btn') as HTMLButtonElement;
    const prompterBtn = this.leftPanelEl.querySelector('#sm-prompter-btn') as HTMLButtonElement;
    const skipBtn = this.leftPanelEl.querySelector('#sm-skip-btn') as HTMLButtonElement;
    const listEl = this.leftPanelEl.querySelector('#sm-script-list') as HTMLDivElement;

    goBtn.disabled = snap.phase !== 'waiting_go';
    goBtn.classList.toggle('pulse', snap.phase === 'waiting_go');

    const hasForgot = snap.activeChaos.some((c) => c.type === 'ACTOR_FORGOT');
    prompterBtn.disabled = snap.prompterCooldown > 0 || !hasForgot;
    prompterBtn.classList.toggle('pulse', hasForgot && snap.prompterCooldown <= 0);
    prompterBtn.textContent =
      snap.prompterCooldown > 0
        ? `💬 Суфлёр (${Math.ceil(snap.prompterCooldown)} с)`
        : '💬 Суфлёр';

    const hasActiveCue = snap.activeCues.some((c) => c.status === 'active');
    skipBtn.disabled = !hasActiveCue;

    const activeHtml = snap.activeCues
      .filter((c) => c.status === 'active')
      .map((c) => {
        const left = Math.max(0, Math.ceil(c.deadline - snap.sceneTime));
        const prog =
          c.type === 'LIGHT' && c.requiredHoldSec
            ? ` (${Math.round((c.heldSec / c.requiredHoldSec) * 100)}%)`
            : '';
        return `
          <div class="script-item cue active-now">
            <span class="script-time">СЕЙЧАС</span>
            <span class="script-text">${escapeHtml(c.label)}${prog} • ${left}с</span>
          </div>
        `;
      })
      .join('');

    const upcomingHtml = snap.upcomingScript
      .map(
        (item) => `
        <div class="script-item ${item.kind} ${item.urgent ? 'urgent' : ''}">
          <span class="script-time">+${item.inSeconds}с</span>
          <span class="script-text">${escapeHtml(item.text)}</span>
        </div>
      `,
      )
      .join('');

    listEl.innerHTML =
      activeHtml + upcomingHtml || '<div class="script-empty">Сцена подходит к концу...</div>';
  }

  private updateLighting(snap: GameSnapshot): void {
    const statusEl = this.leftPanelEl.querySelector('#light-status') as HTMLDivElement;
    const radiusEl = this.leftPanelEl.querySelector('#light-radius-val') as HTMLDivElement;

    radiusEl.textContent = `${snap.spotlight.radius.toFixed(1)} м`;
    if (snap.spotlight.onTarget) {
      statusEl.textContent = '✅ В ЦЕЛИ! Держи свет на актёре!';
      statusEl.className = 'light-status on-target';
    } else {
      statusEl.textContent = `Фильтр: ${LIGHT_COLORS[snap.spotlight.color].name} • Слушай рацию`;
      statusEl.className = 'light-status';
    }

    this.leftPanelEl.querySelectorAll<HTMLButtonElement>('.color-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.color === snap.spotlight.color);
    });
  }

  private updateProps(snap: GameSnapshot): void {
    const lostSet = new Set(snap.lostProps);
    this.leftPanelEl.querySelectorAll<HTMLButtonElement>('.prop-btn').forEach((btn) => {
      const id = btn.dataset.prop as PropId;
      const isLost = lostSet.has(id);
      btn.classList.toggle('lost', isLost);
      btn.disabled = isLost;
      if (isLost && this.selectedProp === id) {
        this.selectedProp = null;
        btn.classList.remove('selected');
      }
    });

    const delEl = this.leftPanelEl.querySelector('#props-delivery-status') as HTMLDivElement;
    if (snap.deliveries.length > 0) {
      delEl.textContent = snap.deliveries
        .map(
          (d) =>
            `Подача: ${PROP_ITEMS[d.prop].name} → ${DOORS[d.door].name} (${d.remainingSec.toFixed(1)} с)`,
        )
        .join(' | ');
    } else if (this.selectedProp) {
      delEl.textContent = `Выбран: ${PROP_ITEMS[this.selectedProp].name} — нажми дверь!`;
    } else {
      delEl.textContent = 'Готов к подаче. Слушай команды по рации.';
    }

    const spareBox = this.leftPanelEl.querySelector('#props-spare-box') as HTMLDivElement;
    const spareTitle = this.leftPanelEl.querySelector('#props-spare-title') as HTMLDivElement;
    const spareBtn = this.leftPanelEl.querySelector('#props-spare-btn') as HTMLButtonElement;
    const spareBar = this.leftPanelEl.querySelector('#props-spare-bar') as HTMLDivElement;

    if (snap.lostProps.length > 0) {
      const firstLost = snap.lostProps[0];
      spareBox.classList.remove('hidden');
      spareTitle.textContent = `⚠ Пропал реквизит: ${PROP_ITEMS[firstLost].name}!`;
      spareBtn.dataset.prop = firstLost;
      spareBar.style.width = `${Math.round(snap.spareSearchProgress * 100)}%`;
    } else {
      spareBox.classList.add('hidden');
      spareBar.style.width = '0%';
    }
  }
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
