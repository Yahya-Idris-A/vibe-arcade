import type { ThemeId } from '../themes';

export type Level = 'mudah' | 'sedang' | 'sulit';
export type Mode = 'solo' | 'duo';
export const PAIRS: Record<Level, number> = { mudah: 6, sedang: 10, sulit: 15 };

export interface Settings { level: Level; mode: Mode; theme: ThemeId }
export interface Best { moves: number; ms: number }

export interface GameData extends Settings {
  /** Nomor gambar tiap kartu. */
  cards: readonly number[];
  matched: boolean[];
  /** Kartu yang terbuka tetapi belum cocok. Dua kartu berarti salah dan menunggu ditutup. */
  open: number[];
  moves: number;
  combo: number;
  bestCombo: number;
  turn: 0 | 1;
  points: [number, number];
  ms: number;
}

export interface Flip {
  /** Pasangan salah yang ditutup oleh sentuhan ini. */
  closed: number[];
  opened: number | null;
  result: 'match' | 'miss' | null;
  /** Kedua kartu yang baru dibandingkan. */
  pair: number[];
}

export const newGame = (settings: Settings, cards: readonly number[]): GameData => ({
  ...settings, cards, matched: cards.map(() => false), open: [],
  moves: 0, combo: 0, bestCombo: 0, turn: 0, points: [0, 0], ms: 0,
});

export const isBetter = (a: Best, b: Best | null): boolean =>
  !b || a.moves < b.moves || (a.moves === b.moves && a.ms < b.ms);

export class Game {
  constructor(readonly data: GameData) {}

  get won(): boolean {
    return this.data.matched.every(Boolean);
  }

  get started(): boolean {
    return this.data.moves > 0 || this.data.open.length > 0;
  }

  get hasMiss(): boolean {
    return this.data.open.length === 2;
  }

  /** null berarti seri. Hanya bermakna setelah permainan 2 pemain selesai. */
  get winner(): 0 | 1 | null {
    const [a, b] = this.data.points;
    return a === b ? null : a > b ? 0 : 1;
  }

  /** Mengembalikan null jika sentuhan tidak mengubah apa pun. */
  flip(index: number): Flip | null {
    const d = this.data;
    if (d.matched[index] !== false) return null;
    if (d.open.length === 1 && d.open[0] === index) return null;
    const closed = this.closeMiss();
    // Menyentuh salah satu kartu yang salah cukup menutup keduanya.
    if (closed.includes(index)) return { closed, opened: null, result: null, pair: [] };

    d.open.push(index);
    if (d.open.length < 2) return { closed, opened: index, result: null, pair: [] };

    const pair = [...d.open];
    d.moves++;
    if (d.cards[pair[0]!] !== d.cards[index]) {
      d.combo = 0;
      return { closed, opened: index, result: 'miss', pair };
    }
    for (const i of pair) d.matched[i] = true;
    d.open = [];
    d.combo++;
    d.bestCombo = Math.max(d.bestCombo, d.combo);
    if (d.mode === 'duo') d.points[d.turn]++;
    return { closed, opened: index, result: 'match', pair };
  }

  /** Menutup pasangan yang salah. Di mode 2 pemain, giliran berpindah pada saat ini. */
  closeMiss(): number[] {
    if (!this.hasMiss) return [];
    const closed = this.data.open;
    this.data.open = [];
    if (this.data.mode === 'duo') this.data.turn = this.data.turn === 0 ? 1 : 0;
    return closed;
  }
}
