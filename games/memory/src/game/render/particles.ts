import type { Bounds } from './bounds';
import type { Sprites } from './sprites';

const CAPACITY = 600;
export const SPARK = 0;
export const STAR = 1;
export const CONFETTI = 2;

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
  private readonly spin = new Float32Array(CAPACITY);
  private readonly color = new Uint8Array(CAPACITY);
  private readonly kind = new Uint8Array(CAPACITY);
  private readonly fields = [
    this.x, this.y, this.vx, this.vy, this.life, this.maxLife, this.size, this.spin, this.color, this.kind,
  ];

  /** Jumlah partikel setelah disesuaikan dengan tingkat kualitas. */
  scaled(amount: number): number {
    return Math.ceil(amount * (this.limit / CAPACITY));
  }

  emit(kind: number, x: number, y: number, angle: number, speed: number, life: number, size: number, color: number): void {
    if (this.count >= this.limit) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = Math.cos(angle) * speed;
    this.vy[i] = Math.sin(angle) * speed;
    this.life[i] = this.maxLife[i] = life;
    this.size[i] = size;
    this.spin[i] = Math.random() * 6.28;
    this.color[i] = color;
    this.kind[i] = kind;
  }

  update(dt: number, gravity: number): void {
    const drag = Math.exp(-2.4 * dt);
    for (let i = 0; i < this.count; ) {
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) {
        const last = --this.count;
        for (let f = 0; f < this.fields.length; f++) this.fields[f]![i] = this.fields[f]![last]!;
        continue;
      }
      this.vx[i]! *= drag;
      this.vy[i] = this.vy[i]! * drag + gravity * dt;
      this.x[i]! += this.vx[i]! * dt;
      this.y[i]! += this.vy[i]! * dt;
      this.spin[i]! += dt * 7;
      i++;
    }
  }

  /** Memperluas `area` sampai mencakup semua partikel. */
  extend(area: Bounds): void {
    for (let i = 0; i < this.count; i++) {
      const reach = this.size[i]!;
      area.add(this.x[i]! - reach, this.y[i]! - reach, this.x[i]! + reach, this.y[i]! + reach);
    }
  }

  draw(ctx: CanvasRenderingContext2D, sprites: Sprites, dpr: number): void {
    for (let i = 0; i < this.count; i++) {
      const kind = this.kind[i]!;
      const a = this.spin[i]!;
      // Mengecil sampai habis, jadi tidak perlu transparansi.
      const size = this.size[i]! * Math.min(1, (this.life[i]! / this.maxLife[i]!) * 2.2);
      const flip = kind === CONFETTI ? Math.cos(a * 1.7) : 1;
      const turn = kind === SPARK ? 0 : a * 0.4;
      const cos = Math.cos(turn) * dpr;
      const sin = Math.sin(turn) * dpr;
      ctx.setTransform(cos, sin, -sin * flip, cos * flip, this.x[i]! * dpr, this.y[i]! * dpr);
      sprites.bit(ctx, kind, this.color[i]!, size);
    }
  }
}
