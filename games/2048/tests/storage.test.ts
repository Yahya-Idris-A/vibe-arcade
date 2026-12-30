import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine/game';
import { parseGame, serializeGame } from '../src/game/storage';
import { data, grid } from './helpers';

describe('penyimpanan', () => {
  it('memulihkan permainan beserta undo', () => {
    const game = new Game(data(grid(2, 2, 4)));
    game.play(3);
    const restored = new Game(parseGame(serializeGame(game)));
    expect(restored.grid).toEqual(game.grid);
    expect(restored.score).toBe(4);
    restored.undo();
    expect(restored.grid).toEqual(grid(2, 2, 4));
  });

  it('menolak data rusak', () => {
    const cells = (first: unknown) => [first, ...Array(15).fill(0)];
    const save = (first: unknown) => JSON.stringify({ grid: cells(first), score: 0, history: [] });
    expect(parseGame(save([1, 2]))).not.toBeNull();
    for (const bad of [null, '', '{', '[]', '{}', save([1, 3]), save([1, 1]), save([1, 262144]), save(null), save(0),
      JSON.stringify({ grid: [[1, 2]], score: 0 }),
      JSON.stringify({ grid: cells([1, 2]), score: -4 }),
      JSON.stringify({ grid: [[1, 2], [1, 4], ...Array(14).fill(0)], score: 0 })]) {
      expect(parseGame(bad)).toBeNull();
    }
  });

  it('membuang riwayat rusak tanpa menghapus permainan', () => {
    const text = JSON.stringify({ grid: [[1, 2], ...Array(15).fill(0)], score: 8, history: [{ grid: 1 }] });
    expect(parseGame(text)).toMatchObject({ score: 8, history: [] });
  });
});
