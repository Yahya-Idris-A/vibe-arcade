import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/game/engine/game';

/** Papan 9×9 dengan semua ranjau di baris paling bawah dan satu di pojok kiri atas baris ke-8. */
const MINES = [63, 72, 73, 74, 75, 76, 77, 78, 79, 80];
const wall = (opened: number[] = [], flags: number[] = []) => new Game({ level: 'mudah', mines: MINES, opened, flags, ms: 0 });

describe('membuka petak', () => {
  it('petak pertama membuka daerah karena tetangganya aman', () => {
    for (let n = 0; n < 50; n++) {
      const game = newGame('sulit');
      const opened = game.openCell(0);
      expect(game.status).toBe('playing');
      expect(game.count[0]).toBe(0);
      expect(opened.length).toBeGreaterThanOrEqual(4);
      expect(opened.some(({ index }) => game.mine[index])).toBe(false);
    }
  });

  it('hanya membuka satu petak jika ada angkanya', () => {
    const game = wall();
    expect(game.openCell(64)).toEqual([{ index: 64, ring: 0 }]);
    expect(game.count[64]).toBe(4);
  });

  it('daerah kosong terbuka sampai angka, dengan jarak dari titik sentuh', () => {
    const game = wall();
    const opened = game.openCell(0);
    expect(opened).toHaveLength(71);
    expect(new Set(opened.map((o) => o.index)).size).toBe(71);
    expect(opened.find((o) => o.index === 30)!.ring).toBe(3);
    expect(game.status).toBe('won');
  });

  it('melewati bendera, dan bendera menahan sentuhan', () => {
    const game = wall([], [40]);
    expect(game.openCell(40)).toEqual([]);
    expect(game.openCell(0)).toHaveLength(70);
    expect(game.status).toBe('playing');
    game.toggleFlag(40);
    expect(game.openCell(40)).toHaveLength(1);
    expect(game.status).toBe('won');
  });

  it('petak yang sudah terbuka tidak melakukan apa-apa', () => {
    const game = wall();
    game.openCell(64);
    expect(game.openCell(64)).toEqual([]);
    expect(game.toggleFlag(64)).toBe(false);
  });
});

it('kena ranjau berarti kalah dan permainan berhenti', () => {
  const game = wall([64]);
  expect(game.openCell(80)).toEqual([{ index: 80, ring: 0 }]);
  expect([game.status, game.hit]).toEqual(['lost', 80]);
  expect(game.openCell(0)).toEqual([]);
  expect(game.toggleFlag(0)).toBe(false);
});

it('menang menandai semua ranjau', () => {
  const game = wall([], [72]);
  game.openCell(0);
  expect(game.flagsLeft).toBe(0);
  expect([...game.flag]).toEqual([...game.mine]);
});

it('sisa bendera bisa negatif', () => {
  const game = wall();
  for (let i = 0; i < 11; i++) game.toggleFlag(i);
  expect(game.flagsLeft).toBe(-1);
});

it('bendera sebelum petak pertama tetap ada setelah ranjau ditempatkan', () => {
  const game = newGame('mudah');
  game.toggleFlag(80);
  game.openCell(0);
  expect([game.flag[80], game.open[80]]).toEqual([1, 0]);
});

it('sama setelah disimpan dan dimuat', () => {
  const game = wall([64], [72]);
  const copy = new Game(game.toData());
  expect(copy).toEqual(game);
  copy.openCell(0);
  expect(copy.status).toBe('won');
});
