import type { GameStore } from '../state/gameStore';
import { DIFFICULTY_LABELS, type Difficulty, type GameState } from '../types/sudoku';
import { formatTime } from './controlsRenderer';

function installLightDismissFallback(dialog: HTMLDialogElement): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const outside = (e: PointerEvent): boolean => {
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

export interface ModalController {
  requestNewGame: (difficulty: Difficulty) => void;
  render: (state: GameState) => void;
}

export function createModalRenderer(store: GameStore): ModalController {
  const confirmDialog = document.getElementById(
    'confirm-dialog',
  ) as HTMLDialogElement | null;
  const confirmMsg = document.getElementById('confirm-message');

  const pauseDialog = document.getElementById(
    'pause-dialog',
  ) as HTMLDialogElement | null;

  const victoryDialog = document.getElementById(
    'victory-dialog',
  ) as HTMLDialogElement | null;
  const victoryDifficulty = document.getElementById('victory-difficulty');
  const victoryTime = document.getElementById('victory-time');
  const victoryMistakes = document.getElementById('victory-mistakes');

  if (confirmDialog) installLightDismissFallback(confirmDialog);
  if (victoryDialog) installLightDismissFallback(victoryDialog);

  let pendingDifficulty: Difficulty | null = null;
  let victoryShownForCurrentGame = false;

  confirmDialog?.addEventListener('close', () => {
    const result = confirmDialog.returnValue;
    confirmDialog.returnValue = '';
    if (result === 'confirm' && pendingDifficulty) {
      victoryShownForCurrentGame = false;
      store.newGame(pendingDifficulty);
    }
    pendingDifficulty = null;
  });

  pauseDialog?.addEventListener('close', () => {
    pauseDialog.returnValue = '';
    if (store.getState().status === 'paused') {
      store.togglePause();
    }
  });

  victoryDialog?.addEventListener('close', () => {
    const result = victoryDialog.returnValue;
    victoryDialog.returnValue = '';
    if (result === 'new-game') {
      victoryShownForCurrentGame = false;
      store.newGame(store.getState().difficulty);
    }
  });

  function requestNewGame(difficulty: Difficulty): void {
    const state = store.getState();
    const hasProgress =
      state.elapsedSeconds > 0 ||
      state.mistakes > 0 ||
      state.board.some((row) =>
        row.some((c) => !c.isGiven && (c.value !== 0 || c.notes.size > 0)),
      );

    if (!hasProgress || state.status === 'won' || !confirmDialog) {
      victoryShownForCurrentGame = false;
      store.newGame(difficulty);
      return;
    }

    pendingDifficulty = difficulty;
    if (confirmMsg) {
      confirmMsg.textContent = `Mulai papan baru tingkat "${DIFFICULTY_LABELS[difficulty]}"? Progres saat ini akan diganti.`;
    }
    if (!confirmDialog.open) {
      confirmDialog.showModal();
    }
  }

  function render(state: GameState): void {
    if (pauseDialog) {
      if (state.status === 'paused' && !pauseDialog.open) {
        pauseDialog.showModal();
      } else if (state.status !== 'paused' && pauseDialog.open) {
        pauseDialog.close();
      }
    }

    if (state.status !== 'won') {
      victoryShownForCurrentGame = false;
    } else if (victoryDialog && !victoryShownForCurrentGame) {
      victoryShownForCurrentGame = true;
      if (victoryDifficulty) {
        victoryDifficulty.textContent = DIFFICULTY_LABELS[state.difficulty];
      }
      if (victoryTime) {
        victoryTime.textContent = formatTime(state.elapsedSeconds);
      }
      if (victoryMistakes) {
        victoryMistakes.textContent = String(state.mistakes);
      }
      if (!victoryDialog.open) {
        victoryDialog.showModal();
      }
    }
  }

  return { requestNewGame, render };
}
