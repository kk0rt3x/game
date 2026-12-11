import { UPGRADES, VEHICLES } from '../../shared/config.js';
import type { GameSnapshot } from '../../shared/types.js';

export interface ResultsHandlers {
  onRestart: () => void;
  onLobby: () => void;
}

// Экран итогов 5-раундового турнира
export class ResultsUI {
  private root: HTMLDivElement;
  private handlers: ResultsHandlers;
  private shown = false;

  constructor(parent: HTMLElement, handlers: ResultsHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'overlay-screen hidden';
    parent.appendChild(this.root);
  }

  public update(snap: GameSnapshot, myId: string): void {
    if (snap.phase !== 'tournament_end') {
      if (this.shown) this.hide();
      return;
    }
    if (this.shown) return;
    this.shown = true;

    const sorted = [...snap.racers].sort((a, b) => b.score - a.score || b.kills - a.kills);
    const winner = sorted[0];

    let title = `🏆 ПОБЕДИЛ ${winner.name}!`;
    if (snap.mode === 'teams2v2') {
      title =
        snap.teamScores[0] === snap.teamScores[1]
          ? '🤝 НИЧЬЯ КОМАНД!'
          : snap.teamScores[0] > snap.teamScores[1]
            ? `🏆 ПОБЕДИЛИ СИНИЕ (${snap.teamScores[0]} : ${snap.teamScores[1]})!`
            : `🏆 ПОБЕДИЛИ КРАСНЫЕ (${snap.teamScores[1]} : ${snap.teamScores[0]})!`;
    }

    this.root.innerHTML = `
      <div class="card results-card">
        <div class="card-head">
          <div class="eyebrow">ТУРНИР ЗАВЕРШЁН • 5 ТРАСС</div>
          <h2>${esc(title)}</h2>
        </div>

        <div class="scoreboard">
          ${sorted
            .map((r, idx) => {
              const v = VEHICLES[r.vehicle];
              const mine = r.id === myId ? 'mine' : '';
              const ups = r.upgrades.map((u) => UPGRADES[u].icon).join(' ');
              return `
                <div class="score-row ${mine}">
                  <span class="rank">#${idx + 1}</span>
                  <span class="r-name">${v.emoji} ${esc(r.name)}</span>
                  <span class="r-ups">${ups}</span>
                  <span class="r-kills">💥 ${r.kills}</span>
                  <span class="r-pts"><b>${r.score}</b> очк.</span>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="results-btns">
          <button type="button" class="btn btn-primary btn-xl" id="btn-res-again">🔥 ЕЩЁ ТУРНИР!</button>
          <button type="button" class="btn btn-secondary" id="btn-res-lobby">В лобби</button>
        </div>
      </div>
    `;

    this.root.classList.remove('hidden');

    this.root.querySelector('#btn-res-again')?.addEventListener('click', () => {
      this.hide();
      this.handlers.onRestart();
    });
    this.root.querySelector('#btn-res-lobby')?.addEventListener('click', () => {
      this.hide();
      this.handlers.onLobby();
    });
  }

  public hide(): void {
    this.shown = false;
    this.root.classList.add('hidden');
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
