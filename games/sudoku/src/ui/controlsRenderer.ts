import type { GameStore } from '../state/gameStore';
import { DIFFICULTY_LABELS, type Difficulty, type GameState } from '../types/sudoku';

export function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function setupThemeToggle(button: HTMLButtonElement): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) return;

  const getSystemScheme = (): 'light' | 'dark' =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

  const getRenderedScheme = (): 'light' | 'dark' => {
    const content = meta.getAttribute('content');
    if (content === 'light' || content === 'dark') return content;
    return getSystemScheme();
  };

  button.addEventListener('click', () => {
    const target: 'light' | 'dark' =
      getRenderedScheme() === 'dark' ? 'light' : 'dark';
    const system = getSystemScheme();

    try {
      if (target === system) {
        localStorage.removeItem('color-scheme');
        meta.setAttribute('content', 'light dark');
      } else {
        localStorage.setItem('color-scheme', target);
        meta.setAttribute('content', target);
      }
    } catch {
      meta.setAttribute('content', target);
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      meta.setAttribute('content', e.newValue ?? 'light dark');
    }
  });
}

export function createControlsRenderer(
  store: GameStore,
  onRequestNewGame: (difficulty: Difficulty) => void,
): (state: GameState) => void {
  const diffButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.diff-btn[data-difficulty]'),
  );
  const statDifficulty = document.getElementById('stat-difficulty');
  const statMistakes = document.getElementById('stat-mistakes');
  const statTimer = document.getElementById('stat-timer');
  const pauseBtn = document.getElementById('pause-btn') as HTMLButtonElement | null;

  const notesToggleBtn = document.getElementById(
    'notes-toggle-btn',
  ) as HTMLButtonElement | null;
  const notesBadge = document.getElementById('notes-badge');
  const undoBtn = document.getElementById('undo-btn') as HTMLButtonElement | null;
  const eraseBtn = document.getElementById('erase-btn') as HTMLButtonElement | null;
  const hintBtn = document.getElementById('hint-btn') as HTMLButtonElement | null;
  const newGameBtn = document.getElementById(
    'new-game-btn',
  ) as HTMLButtonElement | null;
  const themeToggleBtn = document.getElementById(
    'theme-toggle',
  ) as HTMLButtonElement | null;

  const numButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.num-btn[data-num]'),
  );

  for (const btn of diffButtons) {
    btn.addEventListener('click', () => {
      const diff = btn.dataset.difficulty as Difficulty;
      if (diff) onRequestNewGame(diff);
    });
  }

  notesToggleBtn?.addEventListener('click', () => {
    store.toggleNotesMode();
  });

  undoBtn?.addEventListener('click', () => {
    store.undo();
  });

  eraseBtn?.addEventListener('click', () => {
    store.eraseCell();
  });

  hintBtn?.addEventListener('click', () => {
    store.useHint();
  });

  pauseBtn?.addEventListener('click', () => {
    store.togglePause();
  });

  newGameBtn?.addEventListener('click', () => {
    onRequestNewGame(store.getState().difficulty);
  });

  for (const btn of numButtons) {
    btn.addEventListener('click', () => {
      const num = Number(btn.dataset.num);
      if (num >= 1 && num <= 9) {
        store.inputNumber(num);
      }
    });
  }

  if (themeToggleBtn) {
    setupThemeToggle(themeToggleBtn);
  }

  return function renderControls(state: GameState): void {
    for (const btn of diffButtons) {
      const active = btn.dataset.difficulty === state.difficulty;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    if (statDifficulty) {
      statDifficulty.textContent = DIFFICULTY_LABELS[state.difficulty];
    }
    if (statMistakes) {
      statMistakes.textContent = String(state.mistakes);
    }
    if (statTimer) {
      statTimer.textContent = formatTime(state.elapsedSeconds);
    }

    if (pauseBtn) {
      pauseBtn.textContent = state.status === 'paused' ? 'Lanjut' : 'Jeda';
      pauseBtn.disabled = state.status === 'won';
    }

    if (notesToggleBtn) {
      notesToggleBtn.setAttribute('aria-pressed', String(state.isNotesMode));
    }
    if (notesBadge) {
      notesBadge.textContent = state.isNotesMode ? 'ON' : 'OFF';
    }

    if (undoBtn) {
      undoBtn.disabled = !store.canUndo();
    }

    const selected = state.selectedCell;
    const selectedCellObj = selected
      ? state.board[selected.row][selected.col]
      : null;

    if (eraseBtn) {
      eraseBtn.disabled =
        state.status !== 'playing' ||
        !selectedCellObj ||
        selectedCellObj.isGiven ||
        (selectedCellObj.value === 0 && selectedCellObj.notes.size === 0);
    }

    if (hintBtn) {
      hintBtn.disabled = state.status !== 'playing';
    }

    const remaining = store.getRemainingCounts();
    for (const btn of numButtons) {
      const num = Number(btn.dataset.num);
      const rem = remaining[num] ?? 0;
      const remEl = btn.querySelector<HTMLElement>(`[data-rem="${num}"]`);
      if (remEl) {
        remEl.textContent = String(rem);
      }
      btn.classList.toggle('is-complete', rem === 0);
      btn.disabled = state.status !== 'playing';
    }
  };
}
