import { CELLS, DX, DY, SIZE, cellAt, cellX, cellY, type Rng } from './types';

/** Bentuk rintangan sebagai daftar [x, y]. Semuanya cembung atau siku, jadi tidak membentuk kantong. */
const SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
];

/** Benar jika semua sel tanpa tembok saling terhubung (tepi papan dianggap tertutup). */
export function isConnected(walls: Uint8Array): boolean {
  const start = walls.indexOf(0);
  if (start < 0) return true;
  const seen = new Uint8Array(CELLS);
  const stack = [start];
  seen[start] = 1;
  let count = 0;
  while (stack.length > 0) {
    const cell = stack.pop()!;
    count++;
    for (let d = 0; d < 4; d++) {
      const x = cellX(cell) + DX[d]!;
      const y = cellY(cell) + DY[d]!;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const next = cellAt(x, y);
      if (seen[next] || walls[next]) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }
  let free = 0;
  for (let i = 0; i < CELLS; i++) if (!walls[i]) free++;
  return count === free;
}

/**
 * Cari tempat untuk satu rintangan baru. Selalu ada celah minimal `gap` sel ke
 * tembok lain dan ke tepi, sehingga tidak ada jalan buntu.
 */
export function placeObstacle(
  walls: Uint8Array,
  rng: Rng,
  isBlocked: (cell: number) => boolean,
  gap: number,
): number[] | null {
  for (let attempt = 0; attempt < 80; attempt++) {
    const shape = SHAPES[Math.floor(rng() * SHAPES.length)]!;
    const ox = Math.floor(rng() * SIZE);
    const oy = Math.floor(rng() * SIZE);
    const cells: number[] = [];
    const fits = shape.every(([sx, sy]) => {
      const x = ox + sx;
      const y = oy + sy;
      if (x < 2 || y < 2 || x >= SIZE - 2 || y >= SIZE - 2) return false;
      for (let ny = y - gap; ny <= y + gap; ny++) {
        for (let nx = x - gap; nx <= x + gap; nx++) {
          if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && walls[cellAt(nx, ny)]) return false;
        }
      }
      const cell = cellAt(x, y);
      cells.push(cell);
      return !isBlocked(cell);
    });
    if (!fits) continue;
    const candidate = walls.slice();
    for (const cell of cells) candidate[cell] = 1;
    if (isConnected(candidate)) return cells;
  }
  return null;
}
