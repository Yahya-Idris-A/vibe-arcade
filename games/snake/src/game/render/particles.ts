import type { Sprites } from './sprites';

const CAPACITY = 600;

/** Pool partikel berukuran tetap. Tidak mengalokasikan memori saat bermain. */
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
  private readonly hue = new Uint8Array(CAPACITY);

  clear(): void {
    this.count = 0;
  }

  emit(x: number, y: number, vx: number, vy: number, life: number, size: number, hue: number): void {
    if (this.count >= this.limit) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.hue[i] = hue;
  }

  burst(x: number, y: number, amount: number, speed: number, hue: number, life = 0.7): void {
    const scaled = Math.ceil(amount * (this.limit / CAPACITY));
    for (let i = 0; i < scaled; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.25 + Math.random() * 0.75);
      const l = life * (0.5 + Math.random() * 0.5);
      this.emit(x, y, Math.cos(angle) * v, Math.sin(angle) * v, l, 0.3 + Math.random() * 0.45, hue);
    }
  }

  update(dt: number): void {
    const drag = Math.exp(-2.8 * dt);
    for (let i = 0; i < this.count; ) {
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) {
        this.move(--this.count, i);
        continue;
      }
      this.vx[i]! *= drag;
      this.vy[i]! *= drag;
      this.x[i]! += this.vx[i]! * dt;
      this.y[i]! += this.vy[i]! * dt;
      i++;
    }
  }

  /** Panggil saat mode gambar sudah `lighter`. */
  draw(ctx: CanvasRenderingContext2D, sprites: Sprites): void {
    for (let i = 0; i < this.count; i++) {
      const t = this.life[i]! / this.maxLife[i]!;
      ctx.globalAlpha = Math.min(1, t * 1.6);
      sprites.spark(ctx, this.hue[i]!, this.x[i]!, this.y[i]!, this.size[i]! * (0.4 + 0.6 * t));
    }
    ctx.globalAlpha = 1;
  }

  private move(from: number, to: number): void {
    this.x[to] = this.x[from]!;
    this.y[to] = this.y[from]!;
    this.vx[to] = this.vx[from]!;
    this.vy[to] = this.vy[from]!;
    this.life[to] = this.life[from]!;
    this.maxLife[to] = this.maxLife[from]!;
    this.size[to] = this.size[from]!;
    this.hue[to] = this.hue[from]!;
  }
}
