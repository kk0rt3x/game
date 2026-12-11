import { UPGRADES } from '../../shared/config.js';
import type { GameSnapshot, UpgradeId } from '../../shared/types.js';

// Межраундовый рогалик-драфт: выбор 1 из 3 апгрейдов прямо на корпус тачки
export class DraftUI {
  private root: HTMLDivElement;
  private onPick: (upgrade: UpgradeId) => void;
  private renderedKey = '';

  constructor(parent: HTMLElement, onPick: (upgrade: UpgradeId) => void) {
    this.onPick = onPick;
    this.root = document.createElement('div');
    this.root.className = 'overlay-screen hidden';
    parent.appendChild(this.root);
  }

  public update(snap: GameSnapshot, myId: string): void {
    if (snap.phase !== 'draft') {
      this.root.classList.add('hidden');
      this.renderedKey = '';
      return;
    }

    const myChoice = snap.draftChoices.find((d) => d.racerId === myId);
    if (!myChoice) {
      this.root.classList.add('hidden');
      return;
    }

    this.root.classList.remove('hidden');
    const key = `${snap.roundIndex}_${myChoice.options.join(',')}_${myChoice.picked ?? ''}`;
    if (key !== this.renderedKey) {
      this.renderedKey = key;
      this.root.innerHTML = `
        <div class="card draft-card">
          <div class="card-head">
            <div class="eyebrow">РАУНД ${snap.roundIndex + 1} ЗАВЕРШЁН • ПРОКАЧКА ТАЧКИ</div>
            <h2>ВЫБЕРИ АПГРЕЙД НА КОРПУС</h2>
            <p class="subtitle">Установится прямо на твою самоделку до конца турнира!</p>
          </div>
          <div class="draft-timer" id="draft-timer">Осталось: ${Math.ceil(snap.phaseTimer)} с</div>
          <div class="draft-grid">
            ${myChoice.options
              .map((uId) => {
                const u = UPGRADES[uId];
                const picked = myChoice.picked === uId;
                return `
                  <button
                    type="button"
                    class="draft-option ${u.rare ? 'rare' : ''} ${picked ? 'picked' : ''}"
                    data-up="${uId}"
                    ${myChoice.picked ? 'disabled' : ''}
                  >
                    ${u.rare ? '<div class="rare-tag">★ РЕДКИЙ</div>' : ''}
                    <div class="draft-icon">${u.icon}</div>
                    <div class="draft-name">${u.name}</div>
                    <div class="draft-desc">${u.desc}</div>
                  </button>
                `;
              })
              .join('')}
          </div>
          ${myChoice.picked ? '<div class="waiting-note">Апгрейд установлен! Ждём остальных...</div>' : ''}
        </div>
      `;

      this.root.querySelectorAll<HTMLButtonElement>('.draft-option:not([disabled])').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.onPick(btn.dataset.up as UpgradeId);
        });
      });
    } else {
      const timerEl = this.root.querySelector('#draft-timer');
      if (timerEl) timerEl.textContent = `Осталось: ${Math.ceil(snap.phaseTimer)} с`;
    }
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.renderedKey = '';
  }
}
