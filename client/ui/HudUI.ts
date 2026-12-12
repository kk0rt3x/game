import { GADGETS, UPGRADES } from '../../shared/config.js';
import type { GameSnapshot } from '../../shared/types.js';

export interface HudHandlers {
  onToggleMute: () => boolean;
  onVolumeChange: (vol: number) => void;
  onTogglePause: () => void;
  onUseGadget: () => void;
  onExit: () => void;
}

// Аркадный гоночный HUD: прогресс-бар трассы, крупный слот гаджета, прочность тачки, спидометр и лента хаоса
export class HudUI {
  private root: HTMLDivElement;
  private handlers: HudHandlers;

  private roundEl!: HTMLSpanElement;
  private trackEl!: HTMLSpanElement;
  private teamScoreEl!: HTMLSpanElement;
  private progressDotsEl!: HTMLDivElement;
  private feedEl!: HTMLDivElement;
  private centerBannerEl!: HTMLDivElement;
  private hpFillEl!: HTMLDivElement;
  private partsEl!: HTMLDivElement;
  private upgradesEl!: HTMLDivElement;
  private gadgetSlotEl!: HTMLButtonElement;
  private placeEl!: HTMLDivElement;
  private speedEl!: HTMLDivElement;
  private pauseBtnEl!: HTMLButtonElement;
  private muteBtnEl!: HTMLButtonElement;
  private speedVignetteEl!: HTMLDivElement;
  private laserWarnEl!: HTMLDivElement;
  private actionToastEl!: HTMLDivElement;

  private lastFeedKey = '';
  private toastTimer = 0;
  private seenEventIds = new Set<number>();

  constructor(parent: HTMLElement, handlers: HudHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'hud-root hidden';
    parent.appendChild(this.root);
    this.build();
  }

  private build(): void {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-top-left">
          <span class="pill round-pill" id="hud-round">Раунд 1/5</span>
          <span class="track-name" id="hud-track">Альпийский склон</span>
          <span class="pill team-score hidden" id="hud-teams"></span>
        </div>

        <div class="hud-progress-wrap">
          <div class="progress-line">
            <div class="progress-dots" id="hud-progress-dots"></div>
          </div>
          <span class="flag-icon">🏁</span>
        </div>

        <div class="hud-top-right">
          <input type="range" id="hud-vol" min="0" max="100" value="65" title="Громкость" />
          <button type="button" class="btn btn-icon" id="hud-mute" title="Звук">🔊</button>
          <button type="button" class="btn btn-ghost btn-sm" id="hud-pause">⏸</button>
          <button type="button" class="btn btn-ghost btn-sm" id="hud-exit">Выйти</button>
        </div>
      </div>

      <div class="speed-vignette hidden" id="hud-speed-vignette"></div>
      <div class="laser-warn hidden" id="hud-laser-warn">⚡ ВНИМАНИЕ! НА ТЕБЯ НАВЕДЁН ОРБИТАЛЬНЫЙ ЛАЗЕР!</div>
      <div class="action-toast hidden" id="hud-action-toast"></div>
      <div class="kill-feed" id="hud-feed"></div>

      <div class="center-banner hidden" id="hud-center-banner"></div>

      <div class="hud-bottom">
        <div class="hud-box integrity-box">
          <div class="box-label">ПРОЧНОСТЬ ТАЧКИ</div>
          <div class="hp-track"><div class="hp-fill" id="hud-hp-fill" style="width:100%"></div></div>
          <div class="parts-row" id="hud-parts"></div>
          <div class="upgrades-row" id="hud-upgrades"></div>
        </div>

        <button type="button" class="gadget-slot empty" id="hud-gadget">
          <div class="gadget-key">E / КЛИК</div>
          <div class="gadget-main">Ящик пуст</div>
          <div class="gadget-sub">Хватай жёлтые ящики на трассе!</div>
        </button>

        <div class="hud-box speed-box">
          <div class="place-big" id="hud-place">#1 / 4</div>
          <div class="speed-big" id="hud-speed">0 <span>км/ч</span></div>
          <div class="drift-dash-row">
            <span class="dash-pill ready" id="hud-dash">⚡ Таран [Q/ПКМ]</span>
          </div>
          <div class="drift-bar-track"><div class="drift-bar-fill" id="hud-drift-bar" style="width:0%"></div></div>
        </div>
      </div>
    `;

    this.roundEl = this.root.querySelector('#hud-round')!;
    this.trackEl = this.root.querySelector('#hud-track')!;
    this.teamScoreEl = this.root.querySelector('#hud-teams')!;
    this.progressDotsEl = this.root.querySelector('#hud-progress-dots')!;
    this.feedEl = this.root.querySelector('#hud-feed')!;
    this.centerBannerEl = this.root.querySelector('#hud-center-banner')!;
    this.hpFillEl = this.root.querySelector('#hud-hp-fill')!;
    this.partsEl = this.root.querySelector('#hud-parts')!;
    this.upgradesEl = this.root.querySelector('#hud-upgrades')!;
    this.gadgetSlotEl = this.root.querySelector('#hud-gadget')!;
    this.placeEl = this.root.querySelector('#hud-place')!;
    this.speedEl = this.root.querySelector('#hud-speed')!;
    this.pauseBtnEl = this.root.querySelector('#hud-pause')!;
    this.muteBtnEl = this.root.querySelector('#hud-mute')!;
    this.speedVignetteEl = this.root.querySelector('#hud-speed-vignette')!;
    this.laserWarnEl = this.root.querySelector('#hud-laser-warn')!;
    this.actionToastEl = this.root.querySelector('#hud-action-toast')!;

    this.muteBtnEl.addEventListener('click', () => {
      const m = this.handlers.onToggleMute();
      this.muteBtnEl.textContent = m ? '🔇' : '🔊';
    });

    const volEl = this.root.querySelector('#hud-vol') as HTMLInputElement;
    volEl.addEventListener('input', () => {
      this.handlers.onVolumeChange(Number(volEl.value) / 100);
    });

    this.pauseBtnEl.addEventListener('click', () => this.handlers.onTogglePause());
    this.gadgetSlotEl.addEventListener('click', () => this.handlers.onUseGadget());
    this.root.querySelector('#hud-exit')?.addEventListener('click', () => this.handlers.onExit());
  }

  public show(isSolo: boolean): void {
    this.pauseBtnEl.classList.toggle('hidden', !isSolo);
    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public update(snap: GameSnapshot, myId: string): void {
    this.roundEl.textContent = `Раунд ${snap.roundIndex + 1}/${snap.totalRounds}`;
    this.trackEl.textContent = snap.mutatorLabel
      ? `${snap.trackName} • ${snap.mutatorLabel}`
      : snap.trackName;
    this.pauseBtnEl.textContent = snap.paused ? '▶' : '⏸';

    if (snap.mode === 'teams2v2') {
      this.teamScoreEl.textContent = `🔵 ${snap.teamScores[0]} : ${snap.teamScores[1]} 🔴`;
      this.teamScoreEl.classList.remove('hidden');
    } else {
      this.teamScoreEl.classList.add('hidden');
    }

    // Прогресс-бар гонщиков на трассе
    this.progressDotsEl.innerHTML = snap.racers
      .map((r) => {
        const pct = Math.max(0, Math.min(100, (r.z / snap.trackLength) * 100));
        const mine = r.id === myId ? 'mine' : '';
        return `<div class="p-dot ${mine}" style="left:${pct.toFixed(1)}%;background:${r.colorHex}" title="${esc(r.name)}"></div>`;
      })
      .join('');

    // Лента хаоса
    const feedKey = snap.feed.map((f) => f.id).join(',');
    if (feedKey !== this.lastFeedKey) {
      this.lastFeedKey = feedKey;
      this.feedEl.innerHTML = snap.feed
        .map((f) => `<div class="feed-item ${f.kind}">${esc(f.text)}</div>`)
        .join('');
    }

    const me = snap.racers.find((r) => r.id === myId) ?? snap.racers[0];

    // Центральный баннер (отсчёт, пауза, респаун, финиш раунда)
    if (snap.paused) {
      this.centerBannerEl.innerHTML = `<div class="banner-big">ПАУЗА</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (snap.phase === 'countdown') {
      const n = Math.max(1, Math.ceil(snap.phaseTimer));
      const mut = snap.mutatorLabel ? ` • ${esc(snap.mutatorLabel)}` : '';
      this.centerBannerEl.innerHTML = `<div class="banner-big countdown">${n}</div><div class="banner-sub">${esc(snap.trackName)}${mut}</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (snap.phase === 'round_end') {
      const topList = [...snap.racers]
        .sort((a, b) => (a.finishOrder ?? 99) - (b.finishOrder ?? 99))
        .slice(0, 4)
        .map((r) => `<div class="mini-row"><b>#${r.finishOrder ?? r.place}</b> ${esc(r.name)} <span>${r.score} очк.</span></div>`)
        .join('');
      this.centerBannerEl.innerHTML = `<div class="banner-big">ФИНИШ РАУНДА!</div><div class="mini-standings">${topList}</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (me && me.respawnTimer > 0) {
      this.centerBannerEl.innerHTML = `<div class="banner-big danger">💥 РАЗВАЛИЛСЯ!</div><div class="banner-sub">Возврат на трассу...</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (me && me.finished && snap.phase === 'racing') {
      this.centerBannerEl.innerHTML = `<div class="banner-big good">🏁 #${me.finishOrder} МЕСТО!</div><div class="banner-sub">Ждём остальных (${Math.ceil(snap.phaseTimer)} с)...</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else {
      this.centerBannerEl.classList.add('hidden');
    }

    if (!me) return;

    // Виньетка скорости при бусте/нитро
    const boosting = me.nitroTimer > 0 || me.boostTimer > 0;
    this.speedVignetteEl.classList.toggle('hidden', !boosting);

    // Предупреждение об орбитальном лазере на тебе!
    const laserOnMe = snap.lasers.some((l) => l.targetId === me.id && !l.fired);
    this.laserWarnEl.classList.toggle('hidden', !laserOnMe);

    // Всплывающие тосты для твоих событий (трюки, подбор гаджетов)
    for (const ev of snap.events) {
      if (this.seenEventIds.has(ev.id)) continue;
      this.seenEventIds.add(ev.id);
      if (ev.racerId === me.id && (ev.type === 'trick' || ev.type === 'drift_boost' || ev.type === 'wall_break') && ev.text) {
        this.showToast(`⚡ ${ev.text}`);
      } else if (ev.racerId === me.id && ev.type === 'gadget_pickup' && ev.text) {
        this.showToast(`🎁 Подобран гаджет: ${ev.text}!`);
      }
    }
    if (this.seenEventIds.size > 300) this.seenEventIds.clear();
    if (this.toastTimer > 0) {
      this.toastTimer -= 0.05;
      if (this.toastTimer <= 0) this.actionToastEl.classList.add('hidden');
    }

    // Прочность и детали
    const hpPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpFillEl.className = 'hp-fill ' + (hpPct < 30 ? 'low' : hpPct < 60 ? 'mid' : 'high');

    const totalParts = 5;
    const intact = totalParts - me.brokenParts.length;
    this.partsEl.textContent =
      intact === totalParts
        ? 'Целая тачка (5/5 деталей)'
        : `Отвалилось деталей: ${me.brokenParts.length}/5`;

    this.upgradesEl.innerHTML = me.upgrades
      .map((u) => `<span class="up-chip" title="${UPGRADES[u].name}">${UPGRADES[u].icon}</span>`)
      .join('');

    // Слот боевого гаджета
    if (me.gadget) {
      const g = GADGETS[me.gadget];
      this.gadgetSlotEl.className = 'gadget-slot ready';
      this.gadgetSlotEl.innerHTML = `
        <div class="gadget-key">НАЖМИ [E] ИЛИ КЛИК!</div>
        <div class="gadget-main">${g.icon} ${g.name}</div>
        <div class="gadget-sub">${g.desc}</div>
      `;
    } else {
      this.gadgetSlotEl.className = 'gadget-slot empty';
      this.gadgetSlotEl.innerHTML = `
        <div class="gadget-key">E / КЛИК</div>
        <div class="gadget-main">Ящик пуст</div>
        <div class="gadget-sub">Сбивай жёлтые ящики на трассе!</div>
      `;
    }

    // Место, скорость, заряд дрифта и кулдаун таран-рывка
    this.placeEl.textContent = `#${me.place} / ${snap.racers.length}`;
    const kmh = Math.round(me.vz * 3.6);
    this.speedEl.innerHTML = `${kmh} <span>км/ч</span>`;

    const dashEl = this.root.querySelector('#hud-dash') as HTMLSpanElement | null;
    if (dashEl) {
      if (me.dashCooldown <= 0) {
        dashEl.textContent = '⚡ Таран [Q/ПКМ]';
        dashEl.className = 'dash-pill ready';
      } else {
        dashEl.textContent = `Таран: ${me.dashCooldown.toFixed(1)} с`;
        dashEl.className = 'dash-pill cd';
      }
    }
    const driftBar = this.root.querySelector('#hud-drift-bar') as HTMLDivElement | null;
    if (driftBar) {
      const pct = Math.min(100, (me.driftCharge / 2.0) * 100);
      driftBar.style.width = `${pct}%`;
      driftBar.className =
        'drift-bar-fill ' + (me.driftCharge >= 1.5 ? 'lvl2' : me.driftCharge >= 0.7 ? 'lvl1' : '');
    }
  }

  private showToast(text: string): void {
    this.actionToastEl.textContent = text;
    this.actionToastEl.classList.remove('hidden');
    this.toastTimer = 1.9;
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
