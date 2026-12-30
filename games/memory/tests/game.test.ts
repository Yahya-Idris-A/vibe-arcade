import { describe, expect, it } from 'vitest';
import { Game, isBetter, newGame, type Mode } from '../src/game/engine/game';

const create = (mode: Mode = 'solo') =>
  new Game(newGame({ level: 'mudah', mode, theme: 'laut' }, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]));

describe('membuka kartu', () => {
  it('pasangan cocok tetap terbuka dan dihitung satu langkah', () => {
    const g = create();
    expect(g.flip(0)).toEqual({ closed: [], opened: 0, result: null, pair: [] });
    expect(g.flip(1)).toEqual({ closed: [], opened: 1, result: 'match', pair: [0, 1] });
    expect(g.data).toMatchObject({ moves: 1, open: [], combo: 1 });
    expect(g.flip(0)).toBeNull();
  });

  it('kartu yang sama tidak bisa dibuka dua kali', () => {
    const g = create();
    g.flip(0);
    expect(g.flip(0)).toBeNull();
    expect(g.data.moves).toBe(0);
  });

  it('pasangan salah menunggu ditutup', () => {
    const g = create();
    g.flip(0);
    expect(g.flip(2)!.result).toBe('miss');
    expect(g.hasMiss).toBe(true);
    expect(g.closeMiss()).toEqual([0, 2]);
    expect(g.closeMiss()).toEqual([]);
  });

  it('sentuhan cepat menutup pasangan salah dan langsung membuka kartu baru', () => {
    const g = create();
    g.flip(0);
    g.flip(2);
    expect(g.flip(4)).toEqual({ closed: [0, 2], opened: 4, result: null, pair: [] });
    expect(g.data.open).toEqual([4]);
  });

  it('menyentuh kartu yang salah hanya menutup keduanya', () => {
    const g = create();
    g.flip(0);
    g.flip(2);
    expect(g.flip(2)).toEqual({ closed: [0, 2], opened: null, result: null, pair: [] });
    expect(g.data.open).toEqual([]);
  });

  it('mengabaikan nomor kartu di luar papan', () => {
    expect(create().flip(99)).toBeNull();
  });
});

it('combo naik saat cocok beruntun dan kembali nol saat salah', () => {
  const g = create();
  [0, 1, 2, 3].forEach((i) => g.flip(i));
  expect(g.data.combo).toBe(2);
  g.flip(4);
  g.flip(6);
  expect(g.data).toMatchObject({ combo: 0, bestCombo: 2 });
});

describe('2 pemain', () => {
  it('cocok memberi poin dan giliran tambahan, salah memindahkan giliran', () => {
    const g = create('duo');
    g.flip(0);
    g.flip(1);
    expect(g.data).toMatchObject({ turn: 0, points: [1, 0] });
    g.flip(2);
    g.flip(4);
    expect(g.data.turn).toBe(0); // berpindah saat kartunya ditutup
    g.flip(2);
    expect(g.data.turn).toBe(1);
    g.flip(2);
    g.flip(3);
    expect(g.data).toMatchObject({ turn: 1, points: [1, 1] });
  });

  it('menentukan pemenang dan seri', () => {
    const g = create('duo');
    for (let i = 0; i < 6; i++) g.flip(i);
    g.flip(6);
    g.flip(8);
    g.closeMiss();
    for (let i = 6; i < 10; i++) g.flip(i);
    expect(g.won).toBe(false);
    expect(g.winner).toBe(0);
    g.flip(10);
    g.flip(11);
    expect(g.won).toBe(true);
    expect(g.winner).toBeNull();
  });

  it('main sendiri tidak mencatat poin', () => {
    const g = create();
    g.flip(0);
    g.flip(1);
    expect(g.data.points).toEqual([0, 0]);
  });
});

it('rekor: langkah dulu, lalu waktu', () => {
  expect(isBetter({ moves: 9, ms: 9e4 }, null)).toBe(true);
  expect(isBetter({ moves: 8, ms: 9e4 }, { moves: 9, ms: 1e4 })).toBe(true);
  expect(isBetter({ moves: 9, ms: 1e4 }, { moves: 9, ms: 2e4 })).toBe(true);
  expect(isBetter({ moves: 9, ms: 2e4 }, { moves: 9, ms: 2e4 })).toBe(false);
  expect(isBetter({ moves: 10, ms: 1 }, { moves: 9, ms: 2e4 })).toBe(false);
});
