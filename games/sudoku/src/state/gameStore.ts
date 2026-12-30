import { generatePuzzle } from '../engine/generator';
import { findConflicts } from '../engine/solver';
import type {
  Cell,
  Difficulty,
  GameState,
  SerializedGameState,
} from '../types/sudoku';

const STORAGE_KEY = 'sudoku_web_state_v1';
const MAX_HISTORY = 200;

interface HistorySnapshot {
  board: Cell[][];
  mistakes: number;
}

type StateListener = (state: GameState) => void;
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map((row) =>
    row.map((cell) => ({
      row: cell.row,
      col: cell.col,
      value: cell.value,
      isGiven: cell.isGiven,
      notes: new Set(cell.notes),
      isConflict: cell.isConflict,
    })),
  );
}

function buildBoardFromGrid(puzzle: number[][]): Cell[][] {
  const board: Cell[][] = [];
  for (let r = 0; r < 9; r++) {
    const row: Cell[] = [];
    for (let c = 0; c < 9; c++) {
      const value = puzzle[r][c];
      row.push({
        row: r,
        col: c,
        value,
        isGiven: value !== 0,
        notes: new Set<number>(),
        isConflict: false,
      });
    }
    board.push(row);
  }
  return board;
}

function recalculateConflicts(board: Cell[][]): void {
  const values = board.map((row) => row.map((cell) => cell.value));
  const conflicts = findConflicts(values);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      board[r][c].isConflict = conflicts[r][c];
    }
  }
}

function isBoardWon(board: Cell[][]): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c].value === 0 || board[r][c].isConflict) {
        return false;
      }
    }
  }
  return true;
}

function removePeerNotes(
  board: Cell[][],
  row: number,
  col: number,
  num: number,
): void {
  for (let i = 0; i < 9; i++) {
    board[row][i].notes.delete(num);
    board[i][col].notes.delete(num);
  }
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = boxRow; r < boxRow + 3; r++) {
    for (let c = boxCol; c < boxCol + 3; c++) {
      board[r][c].notes.delete(num);
    }
  }
}

function isValidDifficulty(val: unknown): val is Difficulty {
  return val === 'easy' || val === 'medium' || val === 'hard' || val === 'expert';
}

export class GameStore {
  private state: GameState;
  private history: HistorySnapshot[] = [];
  private listeners = new Set<StateListener>();
  private storage: StorageLike | null;

  constructor(storage?: StorageLike | null, initialDifficulty: Difficulty = 'easy') {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      try {
        this.storage = typeof globalThis.localStorage !== 'undefined'
          ? globalThis.localStorage
          : null;
      } catch {
        this.storage = null;
      }
    }

    const restored = this.loadFromStorage();
    if (restored) {
      this.state = restored;
    } else {
      this.state = this.createNewState(initialDifficulty);
      this.saveToStorage();
    }
  }

  private createNewState(difficulty: Difficulty): GameState {
    const { puzzle, solution } = generatePuzzle(difficulty);
    const board = buildBoardFromGrid(puzzle);
    recalculateConflicts(board);

    return {
      difficulty,
      board,
      solution,
      selectedCell: null,
      isNotesMode: false,
      mistakes: 0,
      elapsedSeconds: 0,
      status: 'playing',
    };
  }

  private pushHistory(): void {
    this.history.push({
      board: cloneBoard(this.state.board),
      mistakes: this.state.mistakes,
    });
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
    }
  }

  private emit(): void {
    this.saveToStorage();
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private saveToStorage(): void {
    if (!this.storage) return;
    try {
      const serialized: SerializedGameState = {
        difficulty: this.state.difficulty,
        board: this.state.board.map((row) =>
          row.map((cell) => ({
            row: cell.row,
            col: cell.col,
            value: cell.value,
            isGiven: cell.isGiven,
            notes: Array.from(cell.notes),
          })),
        ),
        solution: this.state.solution,
        selectedCell: this.state.selectedCell,
        isNotesMode: this.state.isNotesMode,
        mistakes: this.state.mistakes,
        elapsedSeconds: this.state.elapsedSeconds,
        status: this.state.status,
      };
      this.storage.setItem(STORAGE_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }

  private loadFromStorage(): GameState | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SerializedGameState;

      if (
        !parsed ||
        !isValidDifficulty(parsed.difficulty) ||
        !Array.isArray(parsed.board) ||
        parsed.board.length !== 9 ||
        !Array.isArray(parsed.solution) ||
        parsed.solution.length !== 9
      ) {
        return null;
      }

      const board: Cell[][] = parsed.board.map((row, r) =>
        row.map((cell, c) => ({
          row: r,
          col: c,
          value: typeof cell.value === 'number' ? cell.value : 0,
          isGiven: Boolean(cell.isGiven),
          notes: new Set(Array.isArray(cell.notes) ? cell.notes : []),
          isConflict: false,
        })),
      );
      recalculateConflicts(board);

      return {
        difficulty: parsed.difficulty,
        board,
        solution: parsed.solution,
        selectedCell: parsed.selectedCell ?? null,
        isNotesMode: Boolean(parsed.isNotesMode),
        mistakes: typeof parsed.mistakes === 'number' ? parsed.mistakes : 0,
        elapsedSeconds: typeof parsed.elapsedSeconds === 'number' ? parsed.elapsedSeconds : 0,
        status:
          parsed.status === 'won'
            ? 'won'
            : parsed.status === 'paused'
              ? 'paused'
              : 'playing',
      };
    } catch {
      return null;
    }
  }

  getState(): GameState {
    return this.state;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  canUndo(): boolean {
    return this.history.length > 0 && this.state.status === 'playing';
  }

  newGame(difficulty: Difficulty): void {
    this.history = [];
    this.state = this.createNewState(difficulty);
    this.emit();
  }

  selectCell(row: number, col: number): void {
    if (row < 0 || row > 8 || col < 0 || col > 8) return;
    this.state.selectedCell = { row, col };
    this.emit();
  }

  moveSelection(dRow: number, dCol: number): void {
    if (!this.state.selectedCell) {
      this.state.selectedCell = { row: 0, col: 0 };
      this.emit();
      return;
    }
    const nextRow = Math.max(0, Math.min(8, this.state.selectedCell.row + dRow));
    const nextCol = Math.max(0, Math.min(8, this.state.selectedCell.col + dCol));
    if (
      nextRow !== this.state.selectedCell.row ||
      nextCol !== this.state.selectedCell.col
    ) {
      this.state.selectedCell = { row: nextRow, col: nextCol };
      this.emit();
    }
  }

  toggleNotesMode(force?: boolean): void {
    const next = typeof force === 'boolean' ? force : !this.state.isNotesMode;
    if (next === this.state.isNotesMode) return;
    this.state.isNotesMode = next;
    this.emit();
  }

  inputNumber(num: number): void {
    if (this.state.status !== 'playing') return;
    if (!this.state.selectedCell) return;
    if (num < 1 || num > 9) return;

    const { row, col } = this.state.selectedCell;
    const cell = this.state.board[row][col];
    if (cell.isGiven) return;

    if (this.state.isNotesMode) {
      if (cell.value !== 0) return;
      this.pushHistory();
      if (cell.notes.has(num)) {
        cell.notes.delete(num);
      } else {
        cell.notes.add(num);
      }
      this.emit();
      return;
    }

    if (cell.value === num) return;

    this.pushHistory();
    cell.value = num;
    cell.notes.clear();
    removePeerNotes(this.state.board, row, col, num);
    recalculateConflicts(this.state.board);

    if (num !== this.state.solution[row][col]) {
      this.state.mistakes++;
    }

    if (isBoardWon(this.state.board)) {
      this.state.status = 'won';
    }

    this.emit();
  }

  eraseCell(): void {
    if (this.state.status !== 'playing') return;
    if (!this.state.selectedCell) return;

    const { row, col } = this.state.selectedCell;
    const cell = this.state.board[row][col];
    if (cell.isGiven) return;
    if (cell.value === 0 && cell.notes.size === 0) return;

    this.pushHistory();
    cell.value = 0;
    cell.notes.clear();
    recalculateConflicts(this.state.board);
    this.emit();
  }

  undo(): void {
    if (this.state.status !== 'playing') return;
    const snapshot = this.history.pop();
    if (!snapshot) return;

    this.state.board = snapshot.board;
    this.state.mistakes = snapshot.mistakes;
    recalculateConflicts(this.state.board);
    this.emit();
  }

  useHint(): void {
    if (this.state.status !== 'playing') return;

    let target: Cell | null = null;
    if (this.state.selectedCell) {
      const { row, col } = this.state.selectedCell;
      const candidate = this.state.board[row][col];
      if (!candidate.isGiven && candidate.value !== this.state.solution[row][col]) {
        target = candidate;
      }
    }

    if (!target) {
      const candidates: Cell[] = [];
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          const cell = this.state.board[r][c];
          if (!cell.isGiven && cell.value !== this.state.solution[r][c]) {
            candidates.push(cell);
          }
        }
      }
      if (candidates.length === 0) return;
      target = candidates[Math.floor(Math.random() * candidates.length)];
    }

    this.pushHistory();
    const answer = this.state.solution[target.row][target.col];
    target.value = answer;
    target.notes.clear();
    this.state.selectedCell = { row: target.row, col: target.col };
    removePeerNotes(this.state.board, target.row, target.col, answer);
    recalculateConflicts(this.state.board);

    if (isBoardWon(this.state.board)) {
      this.state.status = 'won';
    }

    this.emit();
  }

  togglePause(): void {
    if (this.state.status === 'won') return;
    this.state.status = this.state.status === 'playing' ? 'paused' : 'playing';
    this.emit();
  }

  tickTimer(): void {
    if (this.state.status !== 'playing') return;
    this.state.elapsedSeconds++;
    this.emit();
  }

  getRemainingCounts(): Record<number, number> {
    const counts: Record<number, number> = {
      1: 9,
      2: 9,
      3: 9,
      4: 9,
      5: 9,
      6: 9,
      7: 9,
      8: 9,
      9: 9,
    };

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = this.state.board[r][c].value;
        if (val >= 1 && val <= 9) {
          counts[val] = Math.max(0, counts[val] - 1);
        }
      }
    }

    return counts;
  }
}
