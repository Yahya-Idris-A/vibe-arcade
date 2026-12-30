import type { DealMode, Difficulty, GameConfig, SuitMode } from '../engine/types';
import { createDefaultStats, loadStats, saveStats } from '../storage';

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Installs Safari fallback for <dialog closedby="any"> light-dismiss,
 * and resets returnValue after close per Modern Web Guidance.
 */
function wireDialogLightDismiss(dialog: HTMLDialogElement): void {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) {
        dialog.close();
      }
    });
  }
}

export class DialogManager {
  private newGameDialog: HTMLDialogElement;
  private newGameForm: HTMLFormElement;
  private difficultyFieldset: HTMLFieldSetElement;
  private seedInput: HTMLInputElement;

  private statsDialog: HTMLDialogElement;
  private statsBody: HTMLElement;
  private resetStatsBtn: HTMLButtonElement;

  private helpDialog: HTMLDialogElement;

  private victoryDialog: HTMLDialogElement;
  private victorySummary: HTMLElement;

  constructor(callbacks: {
    onStartNewGame: (config: GameConfig, seed?: number) => void;
    onPlayAgain: () => void;
    onStopVictoryCascade: () => void;
  }) {
    this.newGameDialog = document.getElementById('new-game-dialog') as HTMLDialogElement;
    this.newGameForm = document.getElementById('new-game-form') as HTMLFormElement;
    this.difficultyFieldset = document.getElementById('difficulty-fieldset') as HTMLFieldSetElement;
    this.seedInput = document.getElementById('seed-input') as HTMLInputElement;

    this.statsDialog = document.getElementById('stats-dialog') as HTMLDialogElement;
    this.statsBody = document.getElementById('stats-body')!;
    this.resetStatsBtn = document.getElementById('btn-reset-stats') as HTMLButtonElement;

    this.helpDialog = document.getElementById('help-dialog') as HTMLDialogElement;
    this.victoryDialog = document.getElementById('victory-dialog') as HTMLDialogElement;
    this.victorySummary = document.getElementById('victory-summary')!;

    for (const d of [this.newGameDialog, this.statsDialog, this.helpDialog, this.victoryDialog]) {
      wireDialogLightDismiss(d);
    }

    // Disable difficulty picker when Random Shuffle is selected
    this.newGameForm.addEventListener('change', () => {
      const dealMode = new FormData(this.newGameForm).get('dealMode') as DealMode;
      this.difficultyFieldset.disabled = dealMode === 'random';
    });

    this.newGameDialog.addEventListener('close', () => {
      const val = this.newGameDialog.returnValue;
      this.newGameDialog.returnValue = '';
      if (val === 'start') {
        const fd = new FormData(this.newGameForm);
        const suitMode = Number(fd.get('suitMode')) as SuitMode;
        const dealMode = fd.get('dealMode') as DealMode;
        const difficulty = (fd.get('difficulty') as Difficulty) || 'medium';
        const rawSeed = this.seedInput.value.trim();
        const seed = rawSeed ? Number.parseInt(rawSeed, 10) : undefined;
        callbacks.onStartNewGame(
          { suitMode, dealMode, difficulty },
          Number.isFinite(seed) ? seed : undefined
        );
      }
    });

    this.statsDialog.addEventListener('close', () => {
      this.statsDialog.returnValue = '';
    });

    this.helpDialog.addEventListener('close', () => {
      this.helpDialog.returnValue = '';
    });

    this.victoryDialog.addEventListener('close', () => {
      const val = this.victoryDialog.returnValue;
      this.victoryDialog.returnValue = '';
      if (val === 'new') {
        callbacks.onStopVictoryCascade();
        this.openNewGame();
      } else {
        callbacks.onPlayAgain();
      }
    });

    this.resetStatsBtn.addEventListener('click', () => {
      saveStats(createDefaultStats());
      this.renderStats();
    });
  }

  openNewGame(currentConfig?: GameConfig): void {
    if (currentConfig) {
      const suitInput = this.newGameForm.querySelector<HTMLInputElement>(
        `input[name="suitMode"][value="${currentConfig.suitMode}"]`
      );
      const dealInput = this.newGameForm.querySelector<HTMLInputElement>(
        `input[name="dealMode"][value="${currentConfig.dealMode}"]`
      );
      const diffInput = this.newGameForm.querySelector<HTMLInputElement>(
        `input[name="difficulty"][value="${currentConfig.difficulty}"]`
      );
      if (suitInput) suitInput.checked = true;
      if (dealInput) dealInput.checked = true;
      if (diffInput) diffInput.checked = true;
      this.difficultyFieldset.disabled = currentConfig.dealMode === 'random';
    }
    this.seedInput.value = '';
    this.newGameDialog.showModal();
  }

  openStats(): void {
    this.renderStats();
    this.statsDialog.showModal();
  }

  openHelp(): void {
    this.helpDialog.showModal();
  }

  openVictory(score: number, moves: number, elapsedSeconds: number): void {
    this.victorySummary.innerHTML = `
      <div class="victory-stat">
        <small>Score</small>
        <strong>${score}</strong>
      </div>
      <div class="victory-stat">
        <small>Moves</small>
        <strong>${moves}</strong>
      </div>
      <div class="victory-stat">
        <small>Time</small>
        <strong>${formatTime(elapsedSeconds)}</strong>
      </div>
    `;
    this.victoryDialog.showModal();
  }

  private renderStats(): void {
    const stats = loadStats();
    const rows: [SuitMode, string][] = [
      [1, '1 Suit (♠)'],
      [2, '2 Suits (♠♥)'],
      [4, '4 Suits (♠♥♣♦)'],
    ];

    this.statsBody.innerHTML = `
      <div class="stats-row stats-header">
        <span>Mode</span>
        <span>Won / Played</span>
        <span>Win Rate</span>
        <span>Best Score</span>
        <span>Best Time</span>
      </div>
      ${rows
        .map(([mode, label]) => {
          const s = stats[mode];
          const rate = s.played > 0 ? `${Math.round((s.won / s.played) * 100)}%` : '—';
          const time = s.fastestSeconds !== null ? formatTime(s.fastestSeconds) : '—';
          return `
            <div class="stats-row">
              <strong>${label}</strong>
              <span>${s.won} / ${s.played}</span>
              <span>${rate}</span>
              <span>${s.bestScore || '—'}</span>
              <span>${time}</span>
            </div>
          `;
        })
        .join('')}
    `;
  }
}
