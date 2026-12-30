export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Mudah',
  medium: 'Sedang',
  hard: 'Sulit',
  expert: 'Ahli',
};

export interface Cell {
  row: number;
  col: number;
  value: number;
  isGiven: boolean;
  notes: Set<number>;
  isConflict: boolean;
}

export interface CellCoord {
  row: number;
  col: number;
}

export type GameStatus = 'playing' | 'paused' | 'won';

export interface GameState {
  difficulty: Difficulty;
  board: Cell[][];
  solution: number[][];
  selectedCell: CellCoord | null;
  isNotesMode: boolean;
  mistakes: number;
  elapsedSeconds: number;
  status: GameStatus;
}

export interface SerializedCell {
  row: number;
  col: number;
  value: number;
  isGiven: boolean;
  notes: number[];
}

export interface SerializedGameState {
  difficulty: Difficulty;
  board: SerializedCell[][];
  solution: number[][];
  selectedCell: CellCoord | null;
  isNotesMode: boolean;
  mistakes: number;
  elapsedSeconds: number;
  status: GameStatus;
}
