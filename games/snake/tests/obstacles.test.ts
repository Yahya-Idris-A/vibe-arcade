import { describe, expect, it } from 'vitest';
import { getDifficulty } from '../src/game/engine/difficulty';
import { Game } from '../src/game/engine/game';
import { isConnected, placeObstacle } from '../src/game/engine/obstacles';
import { CELLS, SIZE, cellAt, type Dir } from '../src/game/engine/types';
import { seeded } from './helpers';

const wallCount = (w: Uint8Array) => w.reduce((a, b) => a + b, 0);

describe('rintangan', () => {
  it('mendeteksi area yang terputus', () => {
    const walls = new Uint8Array(CELLS);
    expect(isConnected(walls)).toBe(true);
    for (let y = 0; y < SIZE; y++) walls[cellAt(5, y)] = 1;
    expect(isConnected(walls)).toBe(false);
    walls[cellAt(5, 3)] = 0;
    expect(isConnected(walls)).toBe(true);
  });

  it('tidak memutus area atau membuat jalan buntu, bahkan saat dijejali', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = seeded(seed);
      const walls = new Uint8Array(CELLS);
      for (let i = 0; i < 25; i++) placeObstacle(walls, rng, () => false, 1)?.forEach((c) => (walls[c] = 1));
      expect(isConnected(walls)).toBe(true);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (walls[cellAt(x, y)]) continue;
          const exits = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => {
            const nx = x + dx!;
            const ny = y + dy!;
            return nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && !walls[cellAt(nx, ny)];
          });
          expect(exits.length).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it('hanya ada di Sulit dan Ekstrem, dan jalur awal selalu kosong', () => {
    for (let seed = 1; seed <= 30; seed++) {
      expect(wallCount(new Game(getDifficulty('mudah'), seeded(seed)).walls)).toBe(0);
      expect(wallCount(new Game(getDifficulty('sedang'), seeded(seed)).walls)).toBe(0);
      for (const id of ['sulit', 'ekstrem'] as const) {
        const g = new Game(getDifficulty(id), seeded(seed));
        expect(wallCount(g.walls)).toBeGreaterThan(10);
        for (let x = 0; x < SIZE; x++) expect(g.walls[cellAt(x, SIZE / 2)]).toBe(0);
      }
    }
  });

  it('di Ekstrem memberi peringatan dulu, lalu mengeras setelah 2 detik', () => {
    const g = new Game(getDifficulty('ekstrem'), seeded(3));
    const before = wallCount(g.walls);
    // Suapi lima makanan di jalur lurus baris awal.
    for (let i = 0; i < 5; i++) {
      g.food = g.neighbor(g.snake[0]!, g.dir);
      g.advance(1000 / g.speed + 0.001);
    }
    expect(g.foods).toBe(5);
    expect(g.pending).not.toBeNull();
    expect(wallCount(g.walls)).toBe(before);
    const cells = g.pending!.cells;
    g.food = 0;
    // Berputar di tempat, jauh dari rintangan baru.
    let turn = 0;
    g.onBeforeStep = () => g.turn(((turn++ % 4) + 2) % 4 as Dir);
    g.setSnake([cellAt(10, 12), cellAt(9, 12)], 1);
    g.advance(1500);
    expect(g.pending).not.toBeNull();
    g.advance(1500);
    expect(g.status).toBe('playing');
    expect(g.pending).toBeNull();
    for (const c of cells) expect(g.walls[c]).toBe(1);
    expect(g.wallsVersion).toBe(1);
  });
});
