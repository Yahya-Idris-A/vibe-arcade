import type { GameStore } from '../state/gameStore';
import type { GameState } from '../types/sudoku';

export function createBoardRenderer(
  boardEl: HTMLElement,
  store: GameStore,
): (state: GameState) => void {
  const cellButtons: HTMLButtonElement[][] = [];
  const noteSpans: HTMLSpanElement[][][] = [];

  boardEl.innerHTML = '';

  for (let r = 0; r < 9; r++) {
    const rowButtons: HTMLButtonElement[] = [];
    const rowNotes: HTMLSpanElement[][] = [];

    for (let c = 0; c < 9; c++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sudoku-cell';
      btn.dataset.row = String(r);
      btn.dataset.col = String(c);
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', `Baris ${r + 1} Kolom ${c + 1}`);

      const notesContainer = document.createElement('div');
      notesContainer.className = 'cell-notes';
      const digits: HTMLSpanElement[] = [];
      for (let d = 1; d <= 9; d++) {
        const span = document.createElement('span');
        span.className = 'note-digit';
        span.textContent = String(d);
        notesContainer.appendChild(span);
        digits.push(span);
      }

      btn.appendChild(notesContainer);
      btn.addEventListener('click', () => {
        store.selectCell(r, c);
      });

      boardEl.appendChild(btn);
      rowButtons.push(btn);
      rowNotes.push(digits);
    }

    cellButtons.push(rowButtons);
    noteSpans.push(rowNotes);
  }

  return function renderBoard(state: GameState): void {
    boardEl.classList.toggle('is-paused', state.status === 'paused');

    const selected = state.selectedCell;
    const selectedValue =
      selected !== null ? state.board[selected.row][selected.col].value : 0;
    const selectedBoxRow = selected ? Math.floor(selected.row / 3) : -1;
    const selectedBoxCol = selected ? Math.floor(selected.col / 3) : -1;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = state.board[r][c];
        const btn = cellButtons[r][c];
        const digits = noteSpans[r][c];

        const isSelected =
          selected !== null && selected.row === r && selected.col === c;
        const isPeer =
          selected !== null &&
          !isSelected &&
          (selected.row === r ||
            selected.col === c ||
            (Math.floor(r / 3) === selectedBoxRow &&
              Math.floor(c / 3) === selectedBoxCol));
        const isSameNumber =
          selectedValue !== 0 && !isSelected && cell.value === selectedValue;

        btn.classList.toggle('is-given', cell.isGiven);
        btn.classList.toggle('is-user', !cell.isGiven && cell.value !== 0);
        btn.classList.toggle('is-selected', isSelected);
        btn.classList.toggle('is-peer', isPeer);
        btn.classList.toggle('is-same-number', isSameNumber);
        btn.classList.toggle('is-conflict', cell.isConflict);

        const notesContainer = digits[0].parentElement as HTMLElement;

        if (cell.value !== 0) {
          notesContainer.style.display = 'none';
          // Preserve notesContainer in DOM, set text node or data
          let valueEl = btn.querySelector('.cell-value') as HTMLSpanElement | null;
          if (!valueEl) {
            valueEl = document.createElement('span');
            valueEl.className = 'cell-value';
            btn.appendChild(valueEl);
          }
          valueEl.textContent = String(cell.value);
          btn.setAttribute(
            'aria-label',
            `Baris ${r + 1} Kolom ${c + 1}, angka ${cell.value}${cell.isGiven ? ' bawaan' : ''}${cell.isConflict ? ' konflik' : ''}`,
          );
        } else {
          const valueEl = btn.querySelector('.cell-value');
          if (valueEl) valueEl.remove();

          notesContainer.style.display = 'grid';
          for (let d = 1; d <= 9; d++) {
            const hasNote = cell.notes.has(d);
            digits[d - 1].classList.toggle('is-visible', hasNote);
            digits[d - 1].classList.toggle(
              'is-matched',
              hasNote && selectedValue !== 0 && d === selectedValue,
            );
          }

          const notesList = Array.from(cell.notes).sort((a, b) => a - b);
          btn.setAttribute(
            'aria-label',
            notesList.length > 0
              ? `Baris ${r + 1} Kolom ${c + 1}, catatan ${notesList.join(', ')}`
              : `Baris ${r + 1} Kolom ${c + 1}, kosong`,
          );
        }
      }
    }
  };
}
