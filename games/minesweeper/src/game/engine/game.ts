import { LEVELS, neighbors, placeMines, type Board, type Level } from './mines';

/** Bentuk yang disimpan. `mines` kosong selama petak pertama belum dibuka. */
export interface GameData { level: Level; mines: number[]; opened: number[]; flags: number[]; ms: number }

export type Status = 'ready' | 'playing' | 'won' | 'lost';
/** `ring` adalah jarak dari petak yang disentuh, untuk gelombang animasi. */
export interface Opened { index: number; ring: number }

export class Game {
  readonly level: Level;
  readonly board: Board;
  readonly mine: Uint8Array;
  readonly count: Uint8Array;
  readonly open: Uint8Array;
  readonly flag: Uint8Array;
  status: Status = 'ready';
  ms: number;
  /** Ranjau yang kena, atau -1. */
  hit = -1;
  private left: number;

  constructor(data: GameData) {
    this.level = data.level;
    this.board = LEVELS[data.level];
    this.ms = data.ms;
    const size = this.board.cols * this.board.rows;
    this.mine = new Uint8Array(size);
    this.count = new Uint8Array(size);
    this.open = new Uint8Array(size);
    this.flag = new Uint8Array(size);
    this.left = size - this.board.mines;
    for (const i of data.flags) this.flag[i] = 1;
    if (data.mines.length > 0) this.bury(data.mines);
    for (const i of data.opened) {
      this.open[i] = 1;
      this.left--;
    }
  }

  get finished(): boolean {
    return this.status === 'won' || this.status === 'lost';
  }

  /** Bisa negatif jika bendera lebih banyak dari ranjau. */
  get flagsLeft(): number {
    return this.board.mines - this.flag.reduce((sum, f) => sum + f, 0);
  }

  get openedCount(): number {
    return this.open.reduce((sum, o) => sum + o, 0);
  }

  /** Mengembalikan petak yang terbuka, atau daftar kosong jika tidak terjadi apa-apa. */
  openCell(index: number): Opened[] {
    if (this.finished || this.open[index] || this.flag[index]) return [];
    if (this.status === 'ready') this.bury(placeMines(this.board, index));
    if (this.mine[index]) {
      this.open[index] = 1;
      this.hit = index;
      this.status = 'lost';
      return [{ index, ring: 0 }];
    }
    const result: Opened[] = [{ index, ring: 0 }];
    this.open[index] = 1;
    for (let at = 0; at < result.length; at++) {
      const { index: i, ring } = result[at]!;
      if (this.count[i]) continue;
      for (const n of neighbors(i, this.board)) {
        if (this.open[n] || this.flag[n]) continue;
        this.open[n] = 1;
        result.push({ index: n, ring: ring + 1 });
      }
    }
    this.left -= result.length;
    if (this.left === 0) {
      this.status = 'won';
      this.flag.set(this.mine);
    }
    return result;
  }

  /** Mengembalikan true jika petak bisa diberi atau dicabut benderanya. */
  toggleFlag(index: number): boolean {
    if (this.finished || this.open[index]) return false;
    this.flag[index] = this.flag[index] ? 0 : 1;
    return true;
  }

  toData(): GameData {
    return {
      level: this.level, mines: indexes(this.status === 'ready' ? [] : this.mine),
      opened: indexes(this.open), flags: indexes(this.flag), ms: this.ms,
    };
  }

  private bury(mines: readonly number[]): void {
    for (const i of mines) {
      this.mine[i] = 1;
      for (const n of neighbors(i, this.board)) this.count[n]!++;
    }
    this.status = 'playing';
  }
}

export const newGame = (level: Level): Game => new Game({ level, mines: [], opened: [], flags: [], ms: 0 });

function indexes(cells: ArrayLike<number>): number[] {
  const result: number[] = [];
  for (let i = 0; i < cells.length; i++) if (cells[i]) result.push(i);
  return result;
}
