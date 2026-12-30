import { expect, it } from 'vitest';
import { createDeck, shuffle } from '../src/game/engine/deck';

it('tiap gambar muncul tepat dua kali', () => {
  for (const pairs of [6, 10, 15]) {
    const deck = createDeck(pairs, 16);
    const counts = new Map<number, number>();
    for (const card of deck) counts.set(card, (counts.get(card) ?? 0) + 1);
    expect(deck).toHaveLength(pairs * 2);
    expect(counts.size).toBe(pairs);
    expect([...counts.values()].every((n) => n === 2)).toBe(true);
  }
});

it('menolak jika gambar tidak cukup', () => {
  expect(() => createDeck(15, 14)).toThrow();
});

it('setiap urutan berpeluang sama', () => {
  const counts = new Map<string, number>();
  for (let i = 0; i < 12_000; i++) {
    const key = shuffle([1, 2, 3]).join('');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect(counts.size).toBe(6);
  for (const n of counts.values()) expect(Math.abs(n - 2000)).toBeLessThan(300);
});
