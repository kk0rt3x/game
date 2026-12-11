import { ROLE_INFO } from '../../shared/config.js';
import type { GameSummary, RoleId } from '../../shared/types.js';

export interface ResultsHandlers {
  onRestart: () => void;
  onBackToLobby: () => void;
}

// Экран итогов: 1–5 звёзд, лучший момент, главный провал, точность ролей
export class ResultsUI {
  private root: HTMLDivElement;
  private handlers: ResultsHandlers;

  constructor(parent: HTMLElement, handlers: ResultsHandlers) {
    this.handlers = handlers;
    this.root = document.createElement('div');
    this.root.className = 'results-screen hidden';
    parent.appendChild(this.root);
  }

  public show(summary: GameSummary): void {
    const starsHtml = Array.from({ length: 5 }, (_, i) =>
      i < summary.stars ? '<span class="star lit">★</span>' : '<span class="star">★</span>',
    ).join('');

    const roles: RoleId[] = ['stage_manager', 'lighting', 'props'];

    this.root.innerHTML = `
      <div class="results-card">
        <div class="results-eyebrow">${summary.victory ? 'ЗАНАВЕС! АКТ ЗАВЕРШЁН' : 'ПРОВАЛ! ЗАЛ ОПУСТЕЛ'}</div>
        <h2>${summary.victory ? 'Спектакль состоялся!' : 'Зрители покинули зал'}</h2>
        <div class="results-stars">${starsHtml}</div>
        <div class="results-faith">Итоговая вера зала: <strong>${summary.finalFaith} / 100</strong></div>

        <div class="results-highlights">
          <div class="highlight-box best">
            <div class="highlight-label">✨ Лучший момент</div>
            <div class="highlight-text">
              ${
                summary.bestMoment
                  ? `${escapeHtml(summary.bestMoment.description)} <span>(+${summary.bestMoment.delta})</span>`
                  : 'Ровная работа без ярких всплесков'
              }
            </div>
          </div>
          <div class="highlight-box worst">
            <div class="highlight-label">💥 Главный провал</div>
            <div class="highlight-text">
              ${
                summary.worstMoment
                  ? `${escapeHtml(summary.worstMoment.description)} <span>(${summary.worstMoment.delta})</span>`
                  : 'Ни одной серьёзной осечки!'
              }
            </div>
          </div>
        </div>

        <div class="results-roles">
          ${roles
            .map((r) => {
              const st = summary.roleStats[r];
              return `
                <div class="role-stat">
                  <div class="role-stat-name">${ROLE_INFO[r].name}</div>
                  <div class="role-stat-acc">${st.accuracy}%</div>
                  <div class="role-stat-sub">успешно: ${st.completed} • промахи: ${st.failed}</div>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="results-actions">
          <button type="button" class="btn btn-primary btn-lg" id="btn-res-restart">Сыграть ещё раз</button>
          <button type="button" class="btn btn-secondary" id="btn-res-lobby">В лобби</button>
        </div>
      </div>
    `;

    this.root.classList.remove('hidden');

    this.root.querySelector('#btn-res-restart')?.addEventListener('click', () => {
      this.hide();
      this.handlers.onRestart();
    });

    this.root.querySelector('#btn-res-lobby')?.addEventListener('click', () => {
      this.hide();
      this.handlers.onBackToLobby();
    });
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
