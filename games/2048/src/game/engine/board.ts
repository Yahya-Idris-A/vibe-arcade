export const SIZE = 4;
export const CELLS = SIZE * SIZE;
export const MAX_VALUE = 131072;

/** 0 atas, 1 kanan, 2 bawah, 3 kiri. */
export type Dir = 0 | 1 | 2 | 3;

/** Id tetap sama selama ubin hidup, supaya gerakannya bisa dianimasikan. */
export interface Tile {
  readonly id: number;
  readonly value: number;
}

export type Grid = readonly (Tile | null)[];

export interface Merge {
  /** Ubin yang bertahan dan nilainya menjadi dua kali lipat. */
  keep: number;
  /** Ubin yang melebur ke dalamnya. */
  gone: number;
  to: number;
  value: number;
}

export interface MoveResult {
  grid: Grid;
  moved: boolean;
  merges: Merge[];
  gained: number;
}

/** Urutan sel tiap baris, dimulai dari sisi yang dituju. */
const LINES: readonly (readonly number[][])[] = ([0, 1, 2, 3] as const).map((dir) =>
  Array.from({ length: SIZE }, (_, line) =>
    Array.from({ length: SIZE }, (_, step) => {
      const along = dir === 0 || dir === 3 ? step : SIZE - 1 - step;
      return dir === 0 || dir === 2 ? along * SIZE + line : line * SIZE + along;
    }),
  ),
);

export function move(grid: Grid, dir: Dir): MoveResult {
  const next: (Tile | null)[] = new Array(CELLS).fill(null);
  const merges: Merge[] = [];
  let moved = false;
  let gained = 0;

  for (const line of LINES[dir]!) {
    let slot = 0;
    /** Ubin terakhir di baris ini yang masih boleh bergabung. */
    let open: Tile | null = null;
    for (const cell of line) {
      const tile = grid[cell];
      if (!tile) continue;
      if (open && open.value === tile.value && tile.value < MAX_VALUE) {
        const to = line[slot - 1]!;
        const value = tile.value * 2;
        next[to] = { id: open.id, value };
        merges.push({ keep: open.id, gone: tile.id, to, value });
        gained += value;
        open = null;
        moved = true;
      } else {
        const to = line[slot++]!;
        next[to] = tile;
        open = tile;
        if (to !== cell) moved = true;
      }
    }
  }
  return { grid: moved ? next : grid, moved, merges, gained };
}

export function canMove(grid: Grid): boolean {
  return ([0, 1, 2, 3] as const).some((dir) => move(grid, dir).moved);
}

export function maxValue(grid: Grid): number {
  return grid.reduce((max, tile) => Math.max(max, tile?.value ?? 0), 0);
}
