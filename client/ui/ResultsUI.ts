import { UPGRADES, VEHICLES } from '../../shared/config.js';
import type { GameSnapshot } from '../../shared/types.js';

export interface ResultsHandlers {
  onRestart: () => void;
  onLobby: () => void;
}

// Экран итогов турнира — строгая таблица результатов без смайликов
export class ResultsUI {
  private root: HTMLDivElement;
  private handlers: ResultsHandlers;
  private shown = false;

  constructor(parent: HTMLElement, handlers: ResultsHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'modal-backdrop hidden';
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

    let title = `Победитель: ${winner.name}`;
    if (snap.mode === 'teams2v2') {
      title =
        snap.teamScores[0] === snap.teamScores[1]
          ? 'Ничья команд'
          : snap.teamScores[0] > snap.teamScores[1]
            ? `Победа Синих (${snap.teamScores[0]} : ${snap.teamScores[1]})`
            : `Победа Красных (${snap.teamScores[1]} : ${snap.teamScores[0]})`;
    }

    this.root.innerHTML = `
      <div class="modal-sheet results-sheet">
        <div class="sheet-header">
          <div>
            <div class="sheet-kicker">ИТОГИ ТУРНИРА — 5 ТРАСС</div>
            <h2>${esc(title)}</h2>
          </div>
        </div>

        <div class="res-table">
          ${sorted
            .map((r, idx) => {
              const v = VEHICLES[r.vehicle];
              const mine = r.id === myId ? 'mine' : '';
              const ups = r.upgrades.map((u) => UPGRADES[u].code).join(' / ');
              return `
                <div class="res-row ${mine}">
                  <span class="res-rank">${idx + 1}</span>
                  <span class="res-name"><b>${esc(r.name)}</b> <em class="dim">${v.name}</em></span>
                  <span class="res-ups">${ups || '—'}</span>
                  <span class="res-kills">${r.kills} выб.</span>
                  <span class="res-pts"><b>${r.score}</b> очк.</span>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="sheet-actions">
          <button type="button" class="btn-start" id="btn-res-again">Новый турнир</button>
          <button type="button" class="btn-outline" id="btn-res-lobby">В меню</button>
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
