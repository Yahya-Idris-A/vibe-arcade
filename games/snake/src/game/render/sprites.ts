import type { ItemKind } from '../engine/types';

/** Semua cahaya digambar sekali di sini, lalu hanya ditempel saat bermain. */
export const HUE_STEPS = 24;
const TILE = 64;
const ICON = 160;

export const hueIndex = (hue: number): number => Math.round((((hue % 360) + 360) % 360) / 15) % HUE_STEPS;

export const ITEM_HUE: Record<ItemKind, number> = { food: 0, gold: 45, slow: 210, double: 315 };

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return [el, el.getContext('2d')!];
}

export class Sprites {
  private readonly atlas: HTMLCanvasElement;
  private readonly body: HTMLCanvasElement;
  private readonly icons: Record<ItemKind, HTMLCanvasElement>;

  constructor(bodyColors: readonly string[]) {
    const [atlas, ctx] = canvas(TILE * HUE_STEPS, TILE * 2);
    const r = TILE / 2;
    for (let i = 0; i < HUE_STEPS; i++) {
      const hue = i * 15;
      const x = i * TILE + r;
      const glow = ctx.createRadialGradient(x, r, 0, x, r, r);
      glow.addColorStop(0, `hsla(${hue}, 100%, 60%, 0.75)`);
      glow.addColorStop(0.35, `hsla(${hue}, 100%, 52%, 0.28)`);
      glow.addColorStop(1, `hsla(${hue}, 100%, 50%, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(i * TILE, 0, TILE, TILE);

      const spark = ctx.createRadialGradient(x, TILE + r, 0, x, TILE + r, r);
      spark.addColorStop(0, '#fff');
      spark.addColorStop(0.22, `hsla(${hue}, 100%, 80%, 1)`);
      spark.addColorStop(0.45, `hsla(${hue}, 100%, 58%, 0.5)`);
      spark.addColorStop(1, `hsla(${hue}, 100%, 50%, 0)`);
      ctx.fillStyle = spark;
      ctx.fillRect(i * TILE, TILE, TILE, TILE);
    }
    this.atlas = atlas;

    const [body, bodyCtx] = canvas(TILE * bodyColors.length, TILE * 2);
    bodyColors.forEach((color, i) => {
      bodyCtx.fillStyle = color;
      bodyCtx.beginPath();
      bodyCtx.arc(i * TILE + r, r, r - 1, 0, Math.PI * 2);
      bodyCtx.fill();
      bodyCtx.fillRect(i * TILE, TILE, TILE, TILE);
    });
    this.body = body;
    this.icons = {
      food: icon(drawFood),
      gold: icon(drawGold),
      slow: icon(drawSlow),
      double: icon(drawDouble),
    };
  }

  glow(ctx: CanvasRenderingContext2D, hue: number, x: number, y: number, size: number): void {
    ctx.drawImage(this.atlas, hue * TILE, 0, TILE, TILE, x - size / 2, y - size / 2, size, size);
  }

  spark(ctx: CanvasRenderingContext2D, hue: number, x: number, y: number, size: number): void {
    ctx.drawImage(this.atlas, hue * TILE, TILE, TILE, TILE, x - size / 2, y - size / 2, size, size);
  }

  disc(ctx: CanvasRenderingContext2D, color: number, x: number, y: number, size: number): void {
    ctx.drawImage(this.body, color * TILE, 0, TILE, TILE, x - size / 2, y - size / 2, size, size);
  }

  /**
   * Batang lurus mendatar atau tegak. Sengaja memakai atlas yang sama dengan `disc`:
   * GPU bisa menggambar semuanya sekaligus, jauh lebih murah daripada ratusan `stroke()`.
   */
  bar(ctx: CanvasRenderingContext2D, color: number, x0: number, y0: number, x1: number, y1: number, width: number): void {
    const horizontal = Math.abs(x1 - x0) > Math.abs(y1 - y0);
    const w = horizontal ? Math.abs(x1 - x0) + 0.04 : width;
    const h = horizontal ? width : Math.abs(y1 - y0) + 0.04;
    ctx.drawImage(this.body, color * TILE + 16, TILE + 16, 32, 32, (x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h);
  }

  item(ctx: CanvasRenderingContext2D, kind: ItemKind, x: number, y: number, size: number): void {
    ctx.drawImage(this.icons[kind], x - size / 2, y - size / 2, size, size);
  }
}

/** Koordinat gambar ikon: -1..1. */
function icon(draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const [el, ctx] = canvas(ICON, ICON);
  ctx.translate(ICON / 2, ICON / 2);
  ctx.scale(ICON / 2.3, ICON / 2.3);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx);
  return el;
}

function drawFood(ctx: CanvasRenderingContext2D): void {
  const fill = ctx.createRadialGradient(-0.25, -0.15, 0.05, 0, 0.12, 0.85);
  fill.addColorStop(0, '#ffb3a3');
  fill.addColorStop(0.35, '#ff4b3e');
  fill.addColorStop(1, '#c4102f');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(-0.24, 0.14, 0.56, 0, Math.PI * 2);
  ctx.arc(0.24, 0.14, 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd9c2';
  ctx.lineWidth = 0.13;
  ctx.beginPath();
  ctx.moveTo(0, -0.32);
  ctx.quadraticCurveTo(0.02, -0.65, 0.2, -0.82);
  ctx.stroke();
  ctx.fillStyle = '#7dff6b';
  ctx.beginPath();
  ctx.ellipse(0.42, -0.6, 0.27, 0.13, -0.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawGold(ctx: CanvasRenderingContext2D): void {
  const fill = ctx.createLinearGradient(0, -0.9, 0, 0.9);
  fill.addColorStop(0, '#fffbe0');
  fill.addColorStop(0.5, '#ffd23f');
  fill.addColorStop(1, '#ff9d00');
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.45 : 0.95;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function drawSlow(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#d4ebff';
  ctx.lineWidth = 0.15;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const at = (r: number, off: number): [number, number] => [Math.cos(a + off) * r, Math.sin(a + off) * r];
    ctx.moveTo(0, 0);
    ctx.lineTo(...at(0.9, 0));
    ctx.moveTo(...at(0.8, 0.36));
    ctx.lineTo(...at(0.52, 0));
    ctx.lineTo(...at(0.8, -0.36));
  }
  ctx.stroke();
}

function drawDouble(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#e62fb4';
  ctx.beginPath();
  ctx.arc(0, 0, 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 0.17;
  ctx.beginPath();
  // Tanda kali
  ctx.moveTo(-0.55, -0.12);
  ctx.lineTo(-0.17, 0.26);
  ctx.moveTo(-0.17, -0.12);
  ctx.lineTo(-0.55, 0.26);
  // Angka dua
  ctx.moveTo(0.1, -0.2);
  ctx.bezierCurveTo(0.12, -0.6, 0.58, -0.55, 0.52, -0.18);
  ctx.quadraticCurveTo(0.45, 0.08, 0.1, 0.4);
  ctx.lineTo(0.56, 0.4);
  ctx.stroke();
}
