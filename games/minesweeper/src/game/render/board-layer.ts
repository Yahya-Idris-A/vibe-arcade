import { neighbors, type Board } from '../engine/mines';
import { FRAME } from './camera';
import { FLOWERS, type Sprites } from './sprites';

/** Yang terlihat di petak. Bisa tertinggal dari aturan permainan selama gelombang animasi berjalan. */
export const BARE = 0;
export const GRASS = 1;
export const FLAG = 2;
export const NUMBER = 3;
export const HIVE = 4;
export const BROKEN = 5;
export const WRONG = 6;
export const BLOOM = 7;
export const SPROUT = 8;

export const isGrass = (look: number): boolean => look === GRASS || look === FLAG || look === WRONG || look === BLOOM;

/** Gambar seluruh papan. Petak hanya digambar ulang di sini saat berubah. */
export class BoardLayer {
  readonly canvas = document.createElement('canvas');
  look: Uint8Array = new Uint8Array(0);
  counts: Uint8Array = new Uint8Array(0);
  /** Petak yang isinya sedang dianimasikan di atas papan, jadi belum digambar di sini. */
  readonly lifted = new Set<number>();
  board: Board = { cols: 1, rows: 1, mines: 0 };
  cell = 1;
  frame = 0;
  private sprites: Sprites | null = null;
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly stale = new Set<number>();

  reset(board: Board, look: Uint8Array, counts: Uint8Array): void {
    this.board = board;
    this.look = look;
    this.counts = counts;
    this.lifted.clear();
    this.stale.clear();
  }

  /** Menggambar ulang semuanya dengan ukuran petak `cell` piksel layar. */
  build(sprites: Sprites, cell: number): void {
    const { cols, rows } = this.board;
    this.sprites = sprites;
    this.cell = cell;
    this.frame = Math.round(cell * FRAME);
    this.canvas.width = cols * cell + this.frame * 2;
    this.canvas.height = rows * cell + this.frame * 2;
    const { ctx } = this;
    const { width, height } = this.canvas;
    ctx.fillStyle = '#8f5a2b';
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, this.frame);
    ctx.fill();
    ctx.fillStyle = '#b97d42';
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height - this.frame * 0.35, this.frame);
    ctx.fill();
    for (let i = 0; i < this.look.length; i++) this.draw(i);
    this.stale.clear();
  }

  /** Menandai petak untuk digambar ulang. `around` ikut memperbarui tepi rumput di petak sekitarnya. */
  touch(index: number, around: boolean): void {
    this.stale.add(index);
    if (around) for (const n of neighbors(index, this.board)) this.stale.add(n);
  }

  /** Menggambar petak yang ditandai dan melaporkan masing-masing. */
  flush(onDraw: (index: number) => void): void {
    for (const i of this.stale) {
      this.draw(i);
      onDraw(i);
    }
    this.stale.clear();
  }

  /** Isi petak tanpa alasnya, dengan titik tengah di (0, 0). */
  drawContent(ctx: CanvasRenderingContext2D, sprites: Sprites, index: number, size: number): void {
    const image = this.content(sprites, index);
    if (image) ctx.drawImage(image, -size / 2, -size / 2, size, size);
  }

  private content(sprites: Sprites, i: number): HTMLCanvasElement | null {
    switch (this.look[i]) {
      case FLAG: return sprites.sign;
      case NUMBER: return sprites.numbers[this.counts[i]!]!;
      case HIVE: return sprites.hive;
      case BROKEN: return sprites.broken;
      case WRONG: return sprites.wrong;
      case BLOOM: return sprites.blooms[(i * 7) % FLOWERS]!;
      case SPROUT: return sprites.sprouts[(i * 3) % FLOWERS]!;
      default: return null;
    }
  }

  private draw(i: number): void {
    const { ctx, cell, look, sprites } = this;
    const { cols, rows } = this.board;
    if (!sprites) return;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = this.frame + col * cell;
    const y = this.frame + row * cell;
    // Rumput yang sedang tumbuh dianimasikan di atas tanahnya.
    if (isGrass(look[i]!) && !(look[i] === GRASS && this.lifted.has(i))) {
      ctx.drawImage(sprites.grass(i, cols), x, y);
    } else {
      ctx.drawImage(sprites.soil[(col + row) % 2]!, x, y);
      const grassAt = (dx: number, dy: number) =>
        col + dx >= 0 && col + dx < cols && row + dy >= 0 && row + dy < rows && isGrass(look[i + dx + dy * cols]!);
      const edge = Math.max(1, Math.round(cell * 0.07));
      const far = cell - edge;
      const north = grassAt(0, -1);
      // Rumput lebih tinggi dari tanah: sisinya terlihat dan bayangannya jatuh ke bawah.
      if (north) {
        ctx.fillStyle = 'rgb(110 72 24 / 0.28)';
        ctx.fillRect(x, y + edge, cell, edge * 1.3);
      }
      ctx.fillStyle = '#568f2c';
      if (north) ctx.fillRect(x, y, cell, edge);
      if (grassAt(0, 1)) ctx.fillRect(x, y + far, cell, edge);
      if (grassAt(-1, 0)) ctx.fillRect(x, y, edge, cell);
      if (grassAt(1, 0)) ctx.fillRect(x + far, y, edge, cell);
      if (grassAt(-1, -1)) ctx.fillRect(x, y, edge, edge);
      if (grassAt(1, -1)) ctx.fillRect(x + far, y, edge, edge);
      if (grassAt(-1, 1)) ctx.fillRect(x, y + far, edge, edge);
      if (grassAt(1, 1)) ctx.fillRect(x + far, y + far, edge, edge);
    }
    if (this.lifted.has(i)) return;
    const image = this.content(sprites, i);
    if (image) ctx.drawImage(image, x, y);
  }
}
