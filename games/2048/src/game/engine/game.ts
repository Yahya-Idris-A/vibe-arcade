import { CELLS, canMove, maxValue, move, type Dir, type Grid, type Merge, type Tile } from './board';

export const GOAL = 2048;
export const HISTORY_LIMIT = 100;
const FOUR_CHANCE = 0.1;

export type Status = 'playing' | 'won' | 'lost';

/** Keadaan sebelum sebuah langkah, untuk undo. */
export interface Snapshot {
  grid: Grid;
  score: number;
  /** Ubin yang melebur pada langkah itu, beserta selnya, agar undo bisa memisahkannya lagi. */
  splits: [id: number, cell: number][];
}

export interface GameData {
  grid: Grid;
  score: number;
  /** Pemain sudah melewati layar menang. */
  continued: boolean;
  history: Snapshot[];
}

export interface Step {
  merges: Merge[];
  gained: number;
  spawned: number;
}

export class Game {
  grid: Grid;
  score: number;
  continued: boolean;
  status: Status = 'playing';
  readonly history: Snapshot[];
  private nextId: number;

  constructor(data: GameData | null = null, private readonly random: () => number = Math.random) {
    this.grid = data?.grid ?? new Array(CELLS).fill(null);
    this.score = data?.score ?? 0;
    this.continued = data?.continued ?? false;
    this.history = data?.history ?? [];
    this.nextId = 1;
    for (const { grid } of [this, ...this.history]) {
      for (const tile of grid) if (tile) this.nextId = Math.max(this.nextId, tile.id + 1);
    }
    if (!data) {
      this.spawn();
      this.spawn();
    }
    this.refreshStatus();
  }

  /** Mengembalikan null jika tidak ada ubin yang bisa bergeser. */
  play(dir: Dir): Step | null {
    if (this.status !== 'playing') return null;
    const result = move(this.grid, dir);
    if (!result.moved) return null;
    this.history.push({
      grid: this.grid,
      score: this.score,
      splits: result.merges.map((m) => [m.gone, m.to]),
    });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
    this.grid = result.grid;
    this.score += result.gained;
    const spawned = this.spawn();
    this.refreshStatus();
    return { merges: result.merges, gained: result.gained, spawned };
  }

  undo(): Snapshot | null {
    const last = this.history.pop();
    if (!last) return null;
    this.grid = last.grid;
    this.score = last.score;
    this.refreshStatus();
    return last;
  }

  /** Lanjut bermain setelah mencapai 2048. */
  keepGoing(): void {
    this.continued = true;
    this.refreshStatus();
  }

  private refreshStatus(): void {
    if (!this.continued && maxValue(this.grid) >= GOAL) this.status = 'won';
    else this.status = canMove(this.grid) ? 'playing' : 'lost';
  }

  private spawn(): number {
    const empty = this.grid.flatMap((tile, cell) => (tile ? [] : [cell]));
    const cell = empty[Math.floor(this.random() * empty.length)]!;
    const tile: Tile = { id: this.nextId++, value: this.random() < FOUR_CHANCE ? 4 : 2 };
    this.grid = this.grid.map((old, i) => (i === cell ? tile : old));
    return tile.id;
  }
}
