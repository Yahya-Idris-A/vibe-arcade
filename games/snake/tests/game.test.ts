import { describe, expect, it } from 'vitest';
import { autopilot } from '../src/game/engine/autopilot';
import { DIFFICULTIES, getDifficulty } from '../src/game/engine/difficulty';
import { Game, SLOW_MS } from '../src/game/engine/game';
import { CELLS, SIZE, cellAt, type DifficultyId } from '../src/game/engine/types';
import { seeded } from './helpers';

function make(id: DifficultyId, seed = 1): Game {
  const g = new Game(getDifficulty(id), seeded(seed));
  g.food = cellAt(0, 0);
  return g;
}
const step = (g: Game) => g.advance((1 - g.progress) * (1000 / g.speed) + 1e-6);

describe('gerak dan tabrakan', () => {
  it('di Mudah menembus keempat tepi', () => {
    const cases = [
      [cellAt(5, 0), cellAt(5, 1), 0, cellAt(5, SIZE - 1)],
      [cellAt(SIZE - 1, 5), cellAt(SIZE - 2, 5), 1, cellAt(0, 5)],
      [cellAt(5, SIZE - 1), cellAt(5, SIZE - 2), 2, cellAt(5, 0)],
      [cellAt(0, 5), cellAt(1, 5), 3, cellAt(SIZE - 1, 5)],
    ] as const;
    for (const [head, neck, dir, expected] of cases) {
      const g = make('mudah');
      g.setSnake([head, neck], dir);
      step(g);
      expect(g.status).toBe('playing');
      expect(g.snake[0]).toBe(expected);
    }
  });

  it('di tingkat lain tepi mematikan', () => {
    for (const id of ['sedang', 'sulit', 'ekstrem'] as const) {
      const g = make(id);
      g.setSnake([cellAt(SIZE - 1, 5), cellAt(SIZE - 2, 5)], 1);
      step(g);
      expect(g.status).toBe('dead');
      expect(g.drainEvents().map((e) => e.type)).toEqual(['die']);
    }
  });

  it('rintangan mematikan', () => {
    const g = make('sulit');
    g.setSnake([cellAt(10, 12), cellAt(9, 12)], 1);
    g.walls[cellAt(11, 12)] = 1;
    step(g);
    expect(g.status).toBe('dead');
  });

  it('menabrak badan mematikan, tetapi mengejar ekor aman', () => {
    const square = [cellAt(5, 5), cellAt(5, 6), cellAt(6, 6), cellAt(6, 5)];
    const safe = make('mudah');
    safe.setSnake([...square], 0);
    safe.turn(1);
    step(safe);
    expect(safe.status).toBe('playing');

    const dead = make('mudah');
    dead.setSnake([...square, cellAt(7, 5)], 0);
    dead.turn(1);
    step(dead);
    expect(dead.status).toBe('dead');
  });

  it('antrean menampung dua belokan dan menolak putar balik', () => {
    const g = make('mudah');
    expect(g.turn(3)).toBe(false);
    expect(g.turn(1)).toBe(false);
    expect(g.turn(0)).toBe(true);
    expect(g.turn(2)).toBe(false);
    expect(g.turn(3)).toBe(true);
    expect(g.turn(0)).toBe(false);
    step(g);
    expect(g.dir).toBe(0);
    step(g);
    expect(g.dir).toBe(3);
  });

  it('jumlah langkah tidak bergantung pada frame rate', () => {
    const a = make('mudah');
    const b = make('mudah');
    a.advance(1950);
    for (let i = 0; i < 195; i++) b.advance(10);
    expect(b.snake).toEqual(a.snake);
    expect(b.progress).toBeCloseTo(a.progress, 6);
  });
});

describe('makanan dan efek', () => {
  it('makanan menambah skor, panjang, dan kecepatan', () => {
    const g = make('mudah');
    const { speed } = g;
    const { length } = g.snake;
    g.food = g.neighbor(g.snake[0]!, 1);
    step(g);
    expect([g.score, g.snake.length]).toEqual([10, length + 1]);
    expect(g.speed).toBeGreaterThan(speed);
    expect(g.isSnake(g.food)).toBe(false);
  });

  it('kecepatan berhenti di batas maksimum', () => {
    for (const d of DIFFICULTIES) {
      const g = new Game(d, seeded(1));
      g.foods = 500;
      expect(g.speed).toBe(d.maxSpeed);
    }
  });

  it('emas bernilai 50 dan digandakan oleh Skor ×2', () => {
    const g = make('mudah');
    const put = (kind: 'gold' | 'double') => {
      g.bonus = { kind, cell: g.neighbor(g.snake[0]!, 1), remaining: 5000, duration: 5000 };
      step(g);
    };
    put('gold');
    expect(g.score).toBe(50);
    put('double');
    put('gold');
    expect(g.score).toBe(150);
  });

  it('Lambat memperlambat lalu habis', () => {
    const g = make('mudah');
    g.bonus = { kind: 'slow', cell: g.neighbor(g.snake[0]!, 1), remaining: 5000, duration: 5000 };
    step(g);
    expect(g.speed).toBeCloseTo(7 * 0.65);
    g.advance(SLOW_MS + 1);
    expect(g.speed).toBe(7);
  });

  it('bonus hilang setelah waktunya habis', () => {
    const g = make('mudah');
    g.bonus = { kind: 'gold', cell: cellAt(3, 3), remaining: 200, duration: 6000 };
    g.advance(250);
    expect(g.bonus).toBeNull();
    expect(g.drainEvents().some((e) => e.type === 'bonus-expired')).toBe(true);
  });

  it('papan penuh berarti menang', () => {
    const g = make('mudah');
    // Jalur berkelok menutup semua sel kecuali satu.
    const path: number[] = [];
    for (let y = 0; y < SIZE; y++) {
      for (let i = 0; i < SIZE; i++) path.push(cellAt(y % 2 ? SIZE - 1 - i : i, y));
    }
    g.setSnake(path.slice(1), 3);
    g.food = path[0]!;
    step(g);
    expect(g.snake.length).toBe(CELLS);
    expect(g.status).toBe('won');
  });
});

describe('permainan penuh oleh pemain otomatis', () => {
  it.each(DIFFICULTIES.map((d) => d.id))('%s tetap konsisten sampai selesai', (id) => {
    let foods = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(getDifficulty(id), seeded(seed));
      g.onBeforeStep = () => autopilot(g);
      for (let i = 0; i < 6000 && g.status === 'playing'; i++) {
        g.advance(16.7 * 4);
        expect(new Set(g.snake).size).toBe(g.snake.length);
        expect(g.snake.some((c) => g.walls[c])).toBe(false);
        if (g.food >= 0) expect(g.isSnake(g.food) || g.walls[g.food] === 1).toBe(false);
      }
      foods += g.foods;
    }
    expect(foods / 8).toBeGreaterThan(15);
  });
});
