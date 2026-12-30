import type { Game } from './game';
import { CELLS, type Dir } from './types';

const DIRS: readonly Dir[] = [0, 1, 2, 3];

/** Pemain otomatis untuk latar menu: jalur terpendek ke makanan, atau langkah aman mana pun. */
export function autopilot(game: Game): void {
  const head = game.snake[0]!;
  const isOpen = (cell: number) => cell >= 0 && !game.walls[cell] && !game.isSnake(cell);
  const first = new Int8Array(CELLS).fill(-1);
  const queue: number[] = [];
  let fallback: Dir | null = null;
  for (const d of DIRS) {
    const cell = game.neighbor(head, d);
    if (!isOpen(cell)) continue;
    if (fallback === null || d === game.dir) fallback = d;
    first[cell] = d;
    queue.push(cell);
  }
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    if (cell === game.food) {
      game.turn(first[cell] as Dir);
      return;
    }
    for (const d of DIRS) {
      const next = game.neighbor(cell, d);
      if (!isOpen(next) || first[next] !== -1) continue;
      first[next] = first[cell]!;
      queue.push(next);
    }
  }
  if (fallback !== null) game.turn(fallback);
}
