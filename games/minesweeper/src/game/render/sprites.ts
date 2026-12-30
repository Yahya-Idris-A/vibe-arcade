const NUMBER_COLORS = ['', '#1d5fc2', '#23742a', '#cc2b2b', '#5a2ea6', '#8c2c14', '#0d6e78', '#2c2c2c', '#705a48'];
const GRASS = [['#8ccf4d', '#a5df65', '#5f9f31'], ['#7dc241', '#97d458', '#5f9f31']] as const;
const SOIL = ['#f0dcb0', '#e8d09e'] as const;
const FLOWER_COLORS = ['#ff6f91', '#ffffff', '#ffc93c', '#b388ff', '#ff8f4d'] as const;
const VARIANTS = 4;
const INK = '#2b2016';
const BIT = 64;

/** Jenis partikel. Rumput dan papan tanda memakai sprite petak, sisanya gambar kecil. */
export const TILE = 0;
export const SIGN = 1;
export const DIRT = 2;
export const SHARD = 3;
export const PETAL = 4;
export const BEE = 5;
export const BUTTERFLY = 6;
export const FLOWERS = FLOWER_COLORS.length;

type Ctx = CanvasRenderingContext2D;
type Image = HTMLCanvasElement;

/** Kanvas persegi dengan satuan gambar 100 × 100. */
function square(size: number, draw: (ctx: Ctx) => void): Image {
  const el = document.createElement('canvas');
  el.width = el.height = Math.max(1, Math.round(size));
  const ctx = el.getContext('2d')!;
  ctx.scale(el.width / 100, el.height / 100);
  draw(ctx);
  return el;
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Semua gambar dibuat sekali untuk satu ukuran petak; saat bermain hanya disalin. */
export class Sprites {
  readonly soil: readonly Image[];
  readonly numbers: readonly (Image | null)[];
  readonly sign: Image;
  readonly wrong: Image;
  readonly hive: Image;
  readonly broken: Image;
  readonly blooms: readonly Image[];
  readonly sprouts: readonly Image[];
  private readonly grasses: readonly Image[];
  private readonly bits: readonly (readonly Image[])[];

  constructor(cell: number) {
    this.grasses = [0, 1].flatMap((shade) => Array.from({ length: VARIANTS }, (_, v) => square(cell, (c) => drawGrass(c, shade, v))));
    this.soil = SOIL.map((color, i) => square(cell, (c) => {
      c.fillStyle = color;
      c.fillRect(0, 0, 100, 100);
      ellipse(c, 22 + i * 50, 80, 4, 3, '#d9bd87');
      ellipse(c, 78 - i * 48, 20, 3, 2.4, '#d9bd87');
    }));
    this.numbers = NUMBER_COLORS.map((color, n) => (n === 0 ? null : square(cell, (c) => {
      c.font = '800 70px Grandstander, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = color;
      const text = c.measureText(String(n));
      c.fillText(String(n), 50, 50 + (text.actualBoundingBoxAscent - text.actualBoundingBoxDescent) / 2);
    })));
    this.sign = square(cell, drawSign);
    this.wrong = square(cell, (c) => {
      drawSign(c);
      c.lineCap = 'round';
      for (const [color, width] of [['#fff', 19], ['#d42a2a', 11]] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(20, 20);
        c.lineTo(80, 80);
        c.moveTo(80, 20);
        c.lineTo(20, 80);
        c.stroke();
      }
    });
    this.hive = square(cell, (c) => drawHive(c, false));
    this.broken = square(cell, (c) => drawHive(c, true));
    this.blooms = FLOWER_COLORS.map((color, i) => square(cell, (c) => drawFlower(c, 50, 48, 40, color, i % 2 ? 6 : 5)));
    this.sprouts = FLOWER_COLORS.map((color, i) => square(cell, (c) => {
      drawFlower(c, 34 + i * 4, 60, 17, color, 5);
      drawFlower(c, 70 - i * 3, 34, 12, FLOWER_COLORS[(i + 2) % FLOWERS]!, 5);
    }));
    const bit = (draw: (c: Ctx) => void) => square(BIT, draw);
    this.bits = [
      this.grasses,
      [this.sign],
      ['#a8743c', '#8a5a2b', '#c99a5b'].map((color) => bit((c) => ellipse(c, 50, 50, 46, 38, color, 0.5))),
      ['#f0a92b', '#d98a16', '#ffce5c'].map((color) => bit((c) => box(c, 8, 26, 84, 48, 18, color))),
      FLOWER_COLORS.map((color) => bit((c) => {
        ellipse(c, 50, 50, 46, 27, color);
        ellipse(c, 34, 50, 18, 8, 'rgb(255 255 255 / 0.5)');
      })),
      [bit(drawBee)],
      ['#ff8fb1', '#7fb8ff', '#ffb545'].map((color) => bit((c) => drawButterfly(c, color))),
    ];
  }

  grass(index: number, cols: number): Image {
    return this.grasses[grassId(index, cols)]!;
  }

  bit(kind: number, color: number): Image {
    return this.bits[kind]![color]!;
  }
}

/** Dua warna berselang-seling, dengan variasi tetap per petak. */
export function grassId(index: number, cols: number): number {
  const col = index % cols;
  const row = Math.floor(index / cols);
  return ((col + row) % 2) * VARIANTS + ((col * 7 + row * 13 + ((col * row) % 5)) % VARIANTS);
}

function drawGrass(ctx: Ctx, shade: number, variant: number): void {
  const [base, light, dark] = GRASS[shade]!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 100, 100);
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  const tufts = [[[26, 40], [70, 78]], [[72, 36]], [[34, 74], [76, 30]], [[50, 58]]][variant]!;
  for (const [x, y] of tufts as [number, number][]) {
    for (const [lean, color] of [[-9, dark], [9, dark], [0, light]] as const) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + lean * 0.3, y);
      ctx.quadraticCurveTo(x + lean * 0.4, y - 10, x + lean, y - 17);
      ctx.stroke();
    }
  }
}

function drawSign(ctx: Ctx): void {
  ellipse(ctx, 50, 87, 22, 6, 'rgb(40 60 10 / 0.35)');
  box(ctx, 44, 40, 12, 48, 4, '#7a4a20');
  box(ctx, 14, 14, 72, 42, 9, '#7a4a20');
  box(ctx, 18, 17, 64, 35, 6, '#e9b872');
  // Lebah kecil di papan: hati-hati, ada sarang.
  ellipse(ctx, 43, 27, 8, 6, '#fff', -0.5);
  ellipse(ctx, 57, 27, 8, 6, '#fff', 0.5);
  ellipse(ctx, 50, 37, 15, 10, INK);
  for (const x of [41, 50, 59]) box(ctx, x - 2.5, 29, 5, 16, 2, '#ffc928');
}

function drawHive(ctx: Ctx, broken: boolean): void {
  ellipse(ctx, 50, 87, 34, 7, 'rgb(90 50 10 / 0.35)');
  const rings = [[26, 22], [42, 33], [59, 39], [76, 34]] as const;
  rings.forEach(([y, half], i) => {
    if (broken && i === 0) return;
    box(ctx, 50 - half, y - 10, half * 2, 19, 9.5, i % 2 ? '#e2951c' : '#f7b733');
    box(ctx, 50 - half + 7, y - 7, half * 0.8, 4, 2, '#ffe08a');
  });
  ellipse(ctx, 50, 66, 11, 12, INK);
  if (!broken) return;
  ctx.fillStyle = INK;
  ctx.beginPath();
  for (const [x, y] of [[22, 34], [36, 42], [44, 33], [54, 46], [64, 34], [78, 36], [66, 28], [32, 27]] as const) ctx.lineTo(x, y);
  ctx.fill();
}

function drawFlower(ctx: Ctx, x: number, y: number, r: number, color: string, petals: number): void {
  ellipse(ctx, x + r * 0.62, y + r * 0.78, r * 0.42, r * 0.2, '#3f8f35', 0.6);
  ellipse(ctx, x - r * 0.62, y + r * 0.78, r * 0.42, r * 0.2, '#3f8f35', -0.6);
  for (const [grow, fill] of [[1.09, 'rgb(60 40 60 / 0.28)'], [1, color]] as const) {
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2 - Math.PI / 2;
      ellipse(ctx, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.45 * grow, r * 0.34 * grow, fill, a);
    }
  }
  ellipse(ctx, x, y, r * 0.28, r * 0.28, color === '#ffc93c' ? '#a65a14' : '#ffd23f');
}

function drawBee(ctx: Ctx): void {
  ellipse(ctx, 42, 28, 20, 14, '#e3f4ff', 0.5);
  ellipse(ctx, 62, 26, 20, 14, '#fff', -0.5);
  ellipse(ctx, 50, 56, 40, 26, INK);
  ellipse(ctx, 50, 56, 35, 21, '#ffc928');
  box(ctx, 34, 35, 10, 42, 4, INK);
  box(ctx, 53, 35, 10, 42, 4, INK);
  ellipse(ctx, 77, 52, 5, 5, INK);
}

function drawButterfly(ctx: Ctx, color: string): void {
  ellipse(ctx, 27, 34, 26, 22, color, 0.6);
  ellipse(ctx, 73, 34, 26, 22, color, -0.6);
  ellipse(ctx, 32, 68, 18, 16, color, -0.5);
  ellipse(ctx, 68, 68, 18, 16, color, 0.5);
  ellipse(ctx, 25, 33, 9, 8, '#fff');
  ellipse(ctx, 75, 33, 9, 8, '#fff');
  box(ctx, 46, 20, 8, 62, 4, INK);
}
