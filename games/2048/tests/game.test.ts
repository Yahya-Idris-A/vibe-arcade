import { describe, expect, it } from 'vitest';
import { Game, HISTORY_LIMIT } from '../src/game/engine/game';
import type { Dir } from '../src/game/engine/board';
import { STUCK, data, grid, values } from './helpers';

const count = (game: Game) => game.grid.filter(Boolean).length;

describe('Game', () => {
  it('mulai dengan dua ubin', () => {
    const game = new Game();
    expect(count(game)).toBe(2);
    expect(game.status).toBe('playing');
  });

  it('memunculkan 4 hanya pada 10% teratas peluang', () => {
    expect(values(new Game(null, () => 0.05).grid).filter(Boolean)).toEqual([4, 4]);
    expect(values(new Game(null, () => 0.1).grid).filter(Boolean)).toEqual([2, 2]);
  });

  it('menambah satu ubin dan skor setelah langkah valid', () => {
    const game = new Game(data(grid(2, 2)));
    const step = game.play(3)!;
    expect(step.gained).toBe(4);
    expect(game.score).toBe(4);
    expect(count(game)).toBe(2);
    expect(new Set(game.grid.flatMap((t) => (t ? [t.id] : []))).size).toBe(2);
  });

  it('langkah tidak valid tidak memunculkan ubin', () => {
    const game = new Game(data(grid(2)));
    expect(game.play(3)).toBeNull();
    expect(count(game)).toBe(1);
    expect(game.history).toHaveLength(0);
  });

  it('menang di 2048, lalu bisa lanjut', () => {
    const game = new Game(data(grid(1024, 1024)));
    game.play(3);
    expect(game.status).toBe('won');
    expect(game.play(1)).toBeNull();
    game.keepGoing();
    expect(game.status).toBe('playing');
    expect(game.play(1)).not.toBeNull();
  });

  it('kalah saat buntu, dan undo menghidupkannya lagi', () => {
    // Setelah geser ke kiri, sel kosong terakhir diisi 2 dan papan buntu.
    const cells = [...STUCK.slice(0, 12), 0, 4, 8, 16];
    const game = new Game(data(grid(...cells)), () => 0.5);
    game.play(3);
    expect(game.status).toBe('lost');
    game.undo();
    expect(game.status).toBe('playing');
    expect(values(game.grid)).toEqual(cells);
  });

  it('undo mengembalikan papan, id, dan skor', () => {
    const start = grid(2, 2, 4);
    const game = new Game(data(start));
    game.play(3);
    expect(game.undo()!.splits).toEqual([[2, 0]]);
    expect(game.grid).toBe(start);
    expect(game.score).toBe(0);
    expect(game.undo()).toBeNull();
  });

  it('membatasi riwayat undo', () => {
    const game = new Game();
    for (let i = 0; i < 2000 && game.history.length < HISTORY_LIMIT; i++) {
      if (!game.play((i % 4) as Dir) && game.status === 'lost') game.undo();
    }
    game.play(0) ?? game.play(1) ?? game.play(2) ?? game.play(3);
    expect(game.history.length).toBeLessThanOrEqual(HISTORY_LIMIT);
  });
});
