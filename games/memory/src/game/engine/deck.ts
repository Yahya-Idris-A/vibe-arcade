export type Random = () => number;

/** Fisher–Yates: setiap urutan punya peluang yang sama. */
export function shuffle<T>(items: T[], random: Random = Math.random): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** Memilih `pairs` gambar secara acak dari `available`, lalu mengocok kedua salinannya. */
export function createDeck(pairs: number, available: number, random: Random = Math.random): number[] {
  if (pairs > available) throw new Error('Gambar tidak cukup');
  const chosen = shuffle(Array.from({ length: available }, (_, i) => i), random).slice(0, pairs);
  return shuffle([...chosen, ...chosen], random);
}
