import { describe, expect, it } from 'vitest';
import { GameStore } from '../src/state/gameStore';
import type { CellCoord } from '../src/types/sudoku';

function findEmptyCells(store: GameStore, count = 3): CellCoord[] {
  const board = store.getState().board;
  const cells: CellCoord[] = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!board[r][c].isGiven && board[r][c].value === 0) {
        cells.push({ row: r, col: c });
        if (cells.length >= count) return cells;
      }
    }
  }
  return cells;
}

function findGivenCell(store: GameStore): CellCoord {
  const board = store.getState().board;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c].isGiven) return { row: r, col: c };
    }
  }
  throw new Error('No given cell found');
}

describe('GameStore', () => {
  it('supports adding and toggling pencil-mark notes in empty cells', () => {
    const store = new GameStore(null, 'easy');
    const [empty] = findEmptyCells(store, 1);

    store.selectCell(empty.row, empty.col);
    store.toggleNotesMode(true);
    expect(store.getState().isNotesMode).toBe(true);

    store.inputNumber(1);
    store.inputNumber(4);
    store.inputNumber(9);
    expect(Array.from(store.getState().board[empty.row][empty.col].notes).sort()).toEqual([
      1, 4, 9,
    ]);

    // Toggling the same note removes it
    store.inputNumber(4);
    expect(Array.from(store.getState().board[empty.row][empty.col].notes).sort()).toEqual([
      1, 9,
    ]);
  });

  it('auto-cleans peer notes when a final number is placed', () => {
    const store = new GameStore(null, 'easy');
    const board = store.getState().board;

    // Find two empty cells in the same row
    let targetA: CellCoord | null = null;
    let targetB: CellCoord | null = null;
    for (let r = 0; r < 9 && !targetB; r++) {
      const rowEmpties: CellCoord[] = [];
      for (let c = 0; c < 9; c++) {
        if (!board[r][c].isGiven) rowEmpties.push({ row: r, col: c });
      }
      if (rowEmpties.length >= 2) {
        [targetA, targetB] = rowEmpties;
      }
    }

    expect(targetA).not.toBeNull();
    expect(targetB).not.toBeNull();

    const answerA = store.getState().solution[targetA!.row][targetA!.col];

    // Add answerA as a note in targetB
    store.toggleNotesMode(true);
    store.selectCell(targetB!.row, targetB!.col);
    store.inputNumber(answerA);
    expect(store.getState().board[targetB!.row][targetB!.col].notes.has(answerA)).toBe(true);

    // Place answerA in targetA as final value
    store.toggleNotesMode(false);
    store.selectCell(targetA!.row, targetA!.col);
    store.inputNumber(answerA);

    expect(store.getState().board[targetA!.row][targetA!.col].value).toBe(answerA);
    expect(store.getState().board[targetB!.row][targetB!.col].notes.has(answerA)).toBe(false);
  });

  it('prevents modifying or noting given cells', () => {
    const store = new GameStore(null, 'easy');
    const given = findGivenCell(store);
    const original = store.getState().board[given.row][given.col].value;

    store.selectCell(given.row, given.col);
    store.inputNumber((original % 9) + 1);
    expect(store.getState().board[given.row][given.col].value).toBe(original);

    store.toggleNotesMode(true);
    store.inputNumber(1);
    expect(store.getState().board[given.row][given.col].notes.size).toBe(0);
  });

  it('supports undo for both notes and final values, and eraseCell', () => {
    const store = new GameStore(null, 'easy');
    const [empty] = findEmptyCells(store, 1);

    store.selectCell(empty.row, empty.col);
    store.toggleNotesMode(true);
    store.inputNumber(3);
    expect(store.getState().board[empty.row][empty.col].notes.has(3)).toBe(true);

    store.undo();
    expect(store.getState().board[empty.row][empty.col].notes.has(3)).toBe(false);

    store.toggleNotesMode(false);
    store.inputNumber(7);
    expect(store.getState().board[empty.row][empty.col].value).toBe(7);

    store.eraseCell();
    expect(store.getState().board[empty.row][empty.col].value).toBe(0);

    store.undo();
    expect(store.getState().board[empty.row][empty.col].value).toBe(7);
  });

  it('transitions to won status when all cells are solved without conflicts', () => {
    const store = new GameStore(null, 'easy');
    const state = store.getState();

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (!state.board[r][c].isGiven) {
          store.selectCell(r, c);
          store.inputNumber(state.solution[r][c]);
        }
      }
    }

    expect(store.getState().status).toBe('won');
  });
});
