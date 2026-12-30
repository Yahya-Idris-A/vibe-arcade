import type { Bounds } from './bounds';
import { BEE, BUTTERFLY, DIRT, PETAL, type Sprites } from './sprites';

const CAPACITY = 600;
/** Per jenis: rumput, papan tanda, tanah, pecahan sarang, kelopak, lebah, kupu-kupu. Gravitasi dalam petak per detik². */
const GRAVITY = [30, 30, 28, 30, 3.2, 0, -0.8];
const DRAG = [0.8, 0.8, 1.6, 1.2, 1.8, 0.5, 1];
const SPIN = [1, 1, 0.6, 1.4, 0.5, 0, 0];

/** Pool partikel berukuran tetap. Tidak mengalokasikan memori saat bermain. Satuan: piksel CSS dan detik. */
export class Particles {
  limit = CAPACITY;
  count = 0;
  private readonly x = new Float32Array(CAPACITY);
  private readonly y = new Float32Array(CAPACITY);
  private readonly vx = new Float32Array(CAPACITY);
  private readonly vy = new Float32Array(CAPACITY);
  private readonly life = new Float32Array(CAPACITY);
  private readonly maxLife = new Float32Array(CAPACITY);
  private readonly size = new Float32Array(CAPACITY);
  private readonly turn = new Float32Array(CAPACITY);
  private readonly spin = new Float32Array(CAPACITY);
  private readonly color = new Uint8Array(CAPACITY);
  private readonly kind = new Uint8Array(CAPACITY);
  private readonly fields = [
    this.x, this.y, this.vx, this.vy, this.life, this.maxLife, this.size, this.turn, this.spin, this.color, this.kind,
  ];

  /** Jumlah partikel setelah disesuaikan dengan tingkat kualitas. */
  scaled(amount: number): number {
    return Math.ceil(amount * (this.limit / CAPACITY));
  }

  emit(kind: number, x: number, y: number, vx: number, vy: number, life: number, size: number, color: number): void {
    if (this.count >= this.limit) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = this.maxLife[i] = life;
    this.size[i] = size;
    // Rumput dan papan tanda mulai tegak supaya terlihat lepas dari petaknya.
    this.turn[i] = kind < DIRT ? 0 : Math.random() * 6.28;
    this.spin[i] = (Math.random() - 0.5) * 16 * SPIN[kind]!;
    this.color[i] = color;
    this.kind[i] = kind;
  }

  update(dt: number, cell: number): void {
    for (let i = 0; i < this.count; ) {
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) {
        const last = --this.count;
        for (let f = 0; f < this.fields.length; f++) this.fields[f]![i] = this.fields[f]![last]!;
        continue;
      }
      const kind = this.kind[i]!;
      const drag = Math.exp(-DRAG[kind]! * dt);
      if (kind >= PETAL) {
        // Kelopak melayang; lebah dan kupu-kupu berkelok.
        const phase = this.life[i]! * (kind === BEE ? 9 : 4) + i;
        const sway = cell * dt * (kind === BEE ? 34 : 9);
        this.vx[i]! += Math.cos(phase) * sway;
        if (kind !== PETAL) this.vy[i]! += Math.sin(phase * 1.3) * sway;
      }
      this.vx[i]! *= drag;
      this.vy[i] = this.vy[i]! * drag + GRAVITY[kind]! * cell * dt;
      this.x[i]! += this.vx[i]! * dt;
      this.y[i]! += this.vy[i]! * dt;
      this.turn[i]! += this.spin[i]! * dt;
      i++;
    }
  }

  /** Mengikuti papan saat digeser. */
  shift(dx: number, dy: number): void {
    for (let i = 0; i < this.count; i++) {
      this.x[i]! += dx;
      this.y[i]! += dy;
    }
  }

  /** Memperluas `area` sampai mencakup semua partikel. */
  extend(area: Bounds): void {
    for (let i = 0; i < this.count; i++) {
      const reach = this.size[i]! * 0.75 + 1;
      area.add(this.x[i]! - reach, this.y[i]! - reach, this.x[i]! + reach, this.y[i]! + reach);
    }
  }

  draw(ctx: CanvasRenderingContext2D, sprites: Sprites, dpr: number): void {
    for (let i = 0; i < this.count; i++) {
      const kind = this.kind[i]!;
      const life = this.life[i]!;
      // Mengecil sampai habis, jadi tidak perlu transparansi.
      const size = this.size[i]! * Math.min(1, (life / this.maxLife[i]!) * 2.6);
      let turn = this.turn[i]!;
      let squash = 1;
      if (kind === BEE) {
        turn = Math.sin(life * 13 + i) * 0.25;
        squash = this.vx[i]! < 0 ? -1 : 1;
      } else if (kind === BUTTERFLY) {
        turn = Math.sin(life * 3 + i) * 0.4;
        squash = 0.35 + 0.65 * Math.abs(Math.cos(life * 11 + i));
      } else if (kind === PETAL) {
        squash = Math.cos(life * 5 + i);
      }
      const cos = Math.cos(turn) * dpr;
      const sin = Math.sin(turn) * dpr;
      ctx.setTransform(cos * squash, sin * squash, -sin, cos, this.x[i]! * dpr, this.y[i]! * dpr);
      ctx.drawImage(sprites.bit(kind, this.color[i]!), -size / 2, -size / 2, size, size);
    }
  }
}
