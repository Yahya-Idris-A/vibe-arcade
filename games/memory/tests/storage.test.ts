import { describe, expect, it } from 'vitest';
import { createDeck } from '../src/game/engine/deck';
import { Game, newGame, type GameData } from '../src/game/engine/game';
import { parseGame, parsePrefs, parseRecords } from '../src/game/storage';

const base = (): GameData =>
  newGame({ level: 'mudah', mode: 'duo', theme: 'buah' }, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
const parse = (data: unknown) => parseGame(JSON.stringify(data));

describe('permainan tersimpan', () => {
  it('kembali persis sama, termasuk pasangan salah yang masih terbuka', () => {
    const game = new Game(newGame({ level: 'sulit', mode: 'duo', theme: 'laut' }, createDeck(15, 16)));
    const second = game.data.cards.findIndex((c) => c !== game.data.cards[0]);
    game.flip(0);
    game.flip(second);
    expect(parse(game.data)).toEqual(game.data);
  });

  it.each<[string, unknown]>([
    ['kosong', null],
    ['bukan objek', 7],
    ['tingkat asing', { ...base(), level: 'toString' }],
    ['tema asing', { ...base(), theme: 'mobil' }],
    ['jumlah kartu salah', { ...base(), cards: [0, 0] }],
    ['gambar tanpa pasangan', { ...base(), cards: [0, 6, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5] }],
    ['gambar di luar tema', { ...base(), cards: [99, 99, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5] }],
    ['pasangan cocok sebelah', { ...base(), matched: base().matched.map((_, i) => i === 0) }],
    ['kartu terbuka ganda', { ...base(), open: [1, 1] }],
    ['kartu terbuka di luar papan', { ...base(), open: [12] }],
    ['pasangan cocok belum tercatat', { ...base(), open: [0, 1] }],
    ['waktu negatif', { ...base(), ms: -1 }],
    ['giliran asing', { ...base(), turn: 2 }],
    ['poin rusak', { ...base(), points: [1] }],
    ['sudah selesai', { ...base(), matched: base().matched.map(() => true) }],
  ])('menolak data %s', (_, data) => {
    expect(parse(data)).toBeNull();
  });

  it('menolak teks yang bukan JSON', () => {
    expect(parseGame('{')).toBeNull();
  });
});

it('rekor yang rusak dibuang tanpa menghapus yang lain', () => {
  expect(parseRecords('{"mudah":{"moves":8,"ms":100},"sedang":{"moves":3,"ms":1},"sulit":"x"}'))
    .toEqual({ mudah: { moves: 8, ms: 100 }, sedang: null, sulit: null });
});

it('pilihan yang rusak kembali ke bawaan', () => {
  expect(parsePrefs('{"level":"x","mode":3,"theme":null,"sound":false}'))
    .toEqual({ level: 'mudah', mode: 'solo', theme: 'sulap', sound: false, haptics: true });
});
