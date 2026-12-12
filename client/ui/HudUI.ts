import { GADGETS, UPGRADES } from '../../shared/config.js';
import type { GameSnapshot } from '../../shared/types.js';

export interface HudHandlers {
  onToggleMute: () => boolean;
  onVolumeChange: (vol: number) => void;
  onTogglePause: () => void;
  onUseGadget: () => void;
  onExit: () => void;
}

const ICON_SOUND_ON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7"/></svg>';
const ICON_SOUND_OFF =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>';
const ICON_PAUSE =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';
const ICON_PLAY =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>';

// Чистый гоночный HUD без эмодзи и визуального шума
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
          <span class="round-tag" id="hud-round">1 / 5</span>
          <span class="track-label" id="hud-track">Альпийский склон</span>
          <span class="team-score hidden" id="hud-teams"></span>
        </div>

        <div class="progress-wrap">
          <div class="progress-rail">
            <div class="progress-dots" id="hud-progress-dots"></div>
          </div>
          <span class="finish-mark">ФИНИШ</span>
        </div>

        <div class="hud-top-right">
          <input type="range" id="hud-vol" min="0" max="100" value="65" title="Громкость" />
          <button type="button" class="hud-btn" id="hud-mute" title="Звук">${ICON_SOUND_ON}</button>
          <button type="button" class="hud-btn" id="hud-pause" title="Пауза">${ICON_PAUSE}</button>
          <button type="button" class="hud-btn text" id="hud-exit">В гараж</button>
        </div>
      </div>

      <div class="speed-vignette hidden" id="hud-speed-vignette"></div>
      <div class="laser-warn hidden" id="hud-laser-warn">ВНИМАНИЕ — ОРБИТАЛЬНЫЙ ЛАЗЕР НАВЕДЁН НА ВАС</div>
      <div class="action-toast hidden" id="hud-action-toast"></div>
      <div class="kill-feed" id="hud-feed"></div>

      <div class="center-banner hidden" id="hud-center-banner"></div>

      <div class="hud-bottom">
        <div class="hud-module integrity-mod">
          <div class="mod-label">КУЗОВ</div>
          <div class="hp-bar"><div class="hp-fill" id="hud-hp-fill" style="width:100%"></div></div>
          <div class="parts-text" id="hud-parts">5 / 5 деталей</div>
          <div class="upgrades-chips" id="hud-upgrades"></div>
        </div>

        <button type="button" class="gadget-bar empty" id="hud-gadget">
          <span class="gadget-code">--</span>
          <span class="gadget-info">
            <span class="gadget-title">Гаджет пуст</span>
            <span class="gadget-hint">Соберите жёлтый ящик на трассе</span>
          </span>
        </button>

        <div class="hud-module telemetry-mod">
          <div class="pos-row">
            <span class="pos-label">ПОЗИЦИЯ</span>
            <span class="pos-val" id="hud-place">1 / 4</span>
          </div>
          <div class="speed-val" id="hud-speed">0 <span>КМ/Ч</span></div>
          <div class="dash-row">
            <span class="dash-state ready" id="hud-dash">ТАРАН ГОТОВ [Q / ПКМ]</span>
          </div>
          <div class="drift-track"><div class="drift-fill" id="hud-drift-bar" style="width:0%"></div></div>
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
      this.muteBtnEl.innerHTML = m ? ICON_SOUND_OFF : ICON_SOUND_ON;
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
    this.roundEl.textContent = `${snap.roundIndex + 1} / ${snap.totalRounds}`;
    this.trackEl.textContent = snap.mutatorLabel
      ? `${snap.trackName} — ${snap.mutatorLabel}`
      : snap.trackName;
    this.pauseBtnEl.innerHTML = snap.paused ? ICON_PLAY : ICON_PAUSE;

    if (snap.mode === 'teams2v2') {
      this.teamScoreEl.textContent = `СИНИЕ ${snap.teamScores[0]} : ${snap.teamScores[1]} КРАСНЫЕ`;
      this.teamScoreEl.classList.remove('hidden');
    } else {
      this.teamScoreEl.classList.add('hidden');
    }

    this.progressDotsEl.innerHTML = snap.racers
      .map((r) => {
        const pct = Math.max(0, Math.min(100, (r.z / snap.trackLength) * 100));
        const mine = r.id === myId ? 'mine' : '';
        return `<div class="p-dot ${mine}" style="left:${pct.toFixed(1)}%;background:${r.colorHex}" title="${esc(r.name)}"></div>`;
      })
      .join('');

    const feedKey = snap.feed.map((f) => f.id).join(',');
    if (feedKey !== this.lastFeedKey) {
      this.lastFeedKey = feedKey;
      this.feedEl.innerHTML = snap.feed
        .map((f) => `<div class="feed-line ${f.kind}">${esc(f.text)}</div>`)
        .join('');
    }

    const me = snap.racers.find((r) => r.id === myId) ?? snap.racers[0];

    if (snap.paused) {
      this.centerBannerEl.innerHTML = `<div class="banner-num">ПАУЗА</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (snap.phase === 'countdown') {
      const n = Math.max(1, Math.ceil(snap.phaseTimer));
      const mut = snap.mutatorLabel ? ` — ${esc(snap.mutatorLabel)}` : '';
      this.centerBannerEl.innerHTML = `<div class="banner-num">${n}</div><div class="banner-caption">${esc(snap.trackName)}${mut}</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (snap.phase === 'round_end') {
      const topList = [...snap.racers]
        .sort((a, b) => (a.finishOrder ?? 99) - (b.finishOrder ?? 99))
        .slice(0, 4)
        .map(
          (r) =>
            `<div class="mini-row"><b>${r.finishOrder ?? r.place}</b><span>${esc(r.name)}</span><em>${r.score} очк.</em></div>`,
        )
        .join('');
      this.centerBannerEl.innerHTML = `<div class="banner-title">ФИНИШ РАУНДА</div><div class="mini-table">${topList}</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (me && me.respawnTimer > 0) {
      this.centerBannerEl.innerHTML = `<div class="banner-title danger">АВАРИЯ</div><div class="banner-caption">Возврат на трассу...</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else if (me && me.finished && snap.phase === 'racing') {
      this.centerBannerEl.innerHTML = `<div class="banner-title ok">${me.finishOrder}-Е МЕСТО</div><div class="banner-caption">Ожидание остальных (${Math.ceil(snap.phaseTimer)} с)</div>`;
      this.centerBannerEl.classList.remove('hidden');
    } else {
      this.centerBannerEl.classList.add('hidden');
    }

    if (!me) return;

    const boosting = me.nitroTimer > 0 || me.boostTimer > 0;
    this.speedVignetteEl.classList.toggle('hidden', !boosting);

    const laserOnMe = snap.lasers.some((l) => l.targetId === me.id && !l.fired);
    this.laserWarnEl.classList.toggle('hidden', !laserOnMe);

    for (const ev of snap.events) {
      if (this.seenEventIds.has(ev.id)) continue;
      this.seenEventIds.add(ev.id);
      if (ev.racerId === me.id && (ev.type === 'trick' || ev.type === 'drift_boost' || ev.type === 'wall_break') && ev.text) {
        this.showToast(ev.text);
      } else if (ev.racerId === me.id && ev.type === 'gadget_pickup' && ev.text) {
        this.showToast(`Гаджет: ${ev.text}`);
      }
    }
    if (this.seenEventIds.size > 300) this.seenEventIds.clear();
    if (this.toastTimer > 0) {
      this.toastTimer -= 0.05;
      if (this.toastTimer <= 0) this.actionToastEl.classList.add('hidden');
    }

    const hpPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpFillEl.className = 'hp-fill ' + (hpPct < 30 ? 'low' : hpPct < 60 ? 'mid' : 'high');

    const intact = 5 - me.brokenParts.length;
    this.partsEl.textContent = `${intact} / 5 деталей`;

    this.upgradesEl.innerHTML = me.upgrades
      .map((u) => `<span class="up-tag" title="${UPGRADES[u].name}">${UPGRADES[u].code}</span>`)
      .join('');

    if (me.gadget) {
      const g = GADGETS[me.gadget];
      this.gadgetSlotEl.className = 'gadget-bar ready';
      this.gadgetSlotEl.innerHTML = `
        <span class="gadget-code">${g.code}</span>
        <span class="gadget-info">
          <span class="gadget-title">${g.name} [E / ЛКМ]</span>
          <span class="gadget-hint">${g.desc}</span>
        </span>
      `;
    } else {
      this.gadgetSlotEl.className = 'gadget-bar empty';
      this.gadgetSlotEl.innerHTML = `
        <span class="gadget-code">--</span>
        <span class="gadget-info">
          <span class="gadget-title">Гаджет пуст</span>
          <span class="gadget-hint">Соберите жёлтый ящик на трассе</span>
        </span>
      `;
    }

    this.placeEl.textContent = `${me.place} / ${snap.racers.length}`;
    this.speedEl.innerHTML = `${Math.round(me.vz * 3.6)} <span>КМ/Ч</span>`;

    const dashEl = this.root.querySelector('#hud-dash') as HTMLSpanElement | null;
    if (dashEl) {
      if (me.dashCooldown <= 0) {
        dashEl.textContent = 'ТАРАН ГОТОВ [Q / ПКМ]';
        dashEl.className = 'dash-state ready';
      } else {
        dashEl.textContent = `ТАРАН: ${me.dashCooldown.toFixed(1)} С`;
        dashEl.className = 'dash-state cd';
      }
    }
    const driftBar = this.root.querySelector('#hud-drift-bar') as HTMLDivElement | null;
    if (driftBar) {
      const pct = Math.min(100, (me.driftCharge / 2.0) * 100);
      driftBar.style.width = `${pct}%`;
      driftBar.className =
        'drift-fill ' + (me.driftCharge >= 1.5 ? 'lvl2' : me.driftCharge >= 0.7 ? 'lvl1' : '');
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
