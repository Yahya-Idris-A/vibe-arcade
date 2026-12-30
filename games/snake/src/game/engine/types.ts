export const SIZE = 24;
export const CELLS = SIZE * SIZE;

export type Dir = 0 | 1 | 2 | 3; // atas, kanan, bawah, kiri
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export type Rng = () => number;
export type DifficultyId = 'mudah' | 'sedang' | 'sulit' | 'ekstrem';
export type BonusKind = 'gold' | 'slow' | 'double';
export type ItemKind = 'food' | BonusKind;
export type Status = 'playing' | 'dead' | 'won';

export interface Bonus {
  kind: BonusKind;
  cell: number;
  remaining: number;
  duration: number;
}

/** Rintangan yang masih berkedip dan belum bisa ditabrak. */
export interface PendingObstacle {
  cells: number[];
  remaining: number;
}

export type GameEvent =
  | { type: 'eat'; kind: ItemKind; cell: number; points: number }
  | { type: 'die'; cell: number }
  | { type: 'win' }
  | { type: 'bonus-expired'; cell: number }
  | { type: 'obstacle'; cells: number[] };

export const cellAt = (x: number, y: number): number => y * SIZE + x;
export const cellX = (cell: number): number => cell % SIZE;
export const cellY = (cell: number): number => Math.floor(cell / SIZE);
