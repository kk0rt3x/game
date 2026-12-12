import { UPGRADES } from '../../shared/config.js';
import type { GameSnapshot, UpgradeId } from '../../shared/types.js';

// Межраундовый выбор апгрейда на корпус — строгий гоночный стиль без смайликов
export class DraftUI {
  private root: HTMLDivElement;
  private onPick: (upgrade: UpgradeId) => void;
  private renderedKey = '';

  constructor(parent: HTMLElement, onPick: (upgrade: UpgradeId) => void) {
    this.onPick = onPick;
    this.root = document.createElement('div');
    this.root.className = 'modal-backdrop hidden';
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
        <div class="modal-sheet draft-sheet">
          <div class="sheet-header">
            <div>
              <div class="sheet-kicker">ГАРАЖ ПОСЛЕ РАУНДА ${snap.roundIndex + 1}</div>
              <h2>Выберите деталь на корпус</h2>
            </div>
            <div class="sheet-timer" id="draft-timer">${Math.ceil(snap.phaseTimer)} с</div>
          </div>

          <div class="draft-cards">
            ${myChoice.options
              .map((uId) => {
                const u = UPGRADES[uId];
                const picked = myChoice.picked === uId;
                return `
                  <button
                    type="button"
                    class="up-card ${u.rare ? 'rare' : ''} ${picked ? 'picked' : ''}"
                    data-up="${uId}"
                    ${myChoice.picked ? 'disabled' : ''}
                  >
                    <div class="up-card-top">
                      <span class="up-code">${u.code}</span>
                      ${u.rare ? '<span class="up-rare">РЕДКИЙ</span>' : ''}
                    </div>
                    <div class="up-name">${u.name}</div>
                    <div class="up-desc">${u.desc}</div>
                  </button>
                `;
              })
              .join('')}
          </div>
          ${myChoice.picked ? '<div class="dim-note">Деталь установлена. Ждём остальных...</div>' : ''}
        </div>
      `;

      this.root.querySelectorAll<HTMLButtonElement>('.up-card:not([disabled])').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.onPick(btn.dataset.up as UpgradeId);
        });
      });
    } else {
      const timerEl = this.root.querySelector('#draft-timer');
      if (timerEl) timerEl.textContent = `${Math.ceil(snap.phaseTimer)} с`;
    }
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.renderedKey = '';
  }
}
