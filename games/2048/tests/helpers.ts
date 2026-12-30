import type { Grid } from '../src/game/engine/board';
import type { GameData } from '../src/game/engine/game';

export const grid = (...values: number[]): Grid =>
  Array.from({ length: 16 }, (_, i) => (values[i] ? { id: i + 1, value: values[i]! } : null));

export const values = (g: Grid): number[] => g.map((tile) => tile?.value ?? 0);

export const data = (g: Grid, extra: Partial<GameData> = {}): GameData => ({
  grid: g, score: 0, continued: false, history: [], ...extra,
});

/** Papan penuh tanpa pasangan. */
export const STUCK = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
