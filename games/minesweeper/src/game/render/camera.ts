/** Lebar bingkai kayu di sekeliling papan, dalam satuan petak. */
export const FRAME = 0.2;
/** Papan ditampilkan utuh jika petaknya minimal sebesar ini. */
const WHOLE = 34;
/** Ukuran awal petak jika papan harus digeser. */
const COMFORT = 36;
const START_MAX = 56;
const ZOOM_MAX = 72;
/** Jarak papan dari tepi layar saat digeser sampai ujung. */
const PAD = 8;

export interface View { x: number; y: number; size: number }

/** Letak papan di layar. `x`, `y` adalah pojok petak pertama dan `size` lebar petak, dalam piksel CSS. */
export class Camera implements View {
  x = 0;
  y = 0;
  size = COMFORT;
  private cols = 1;
  private rows = 1;
  private width = 1;
  private height = 1;

  /** Ukuran petak saat seluruh papan terlihat. */
  get fit(): number {
    return Math.min(this.width / (this.cols + FRAME * 2), this.height / (this.rows + FRAME * 2), START_MAX);
  }

  get start(): number {
    return this.fit >= WHOLE ? this.fit : COMFORT;
  }

  /** true jika papan lebih besar dari layar pada ukuran awalnya. */
  get scrolls(): boolean {
    return this.start > this.fit;
  }

  get whole(): boolean {
    return this.size <= this.fit * 1.01;
  }

  setBoard(cols: number, rows: number): void {
    this.cols = cols;
    this.rows = rows;
    this.reset();
  }

  /** Mempertahankan titik tengah kecuali papan sedang di ukuran awalnya. */
  resize(width: number, height: number): void {
    const home = Math.abs(this.size - this.start) < 0.5;
    const cellX = (this.width / 2 - this.x) / this.size;
    const cellY = (this.height / 2 - this.y) / this.size;
    this.width = width;
    this.height = height;
    if (home) this.size = this.start;
    this.size = this.limit(this.size);
    this.x = width / 2 - cellX * this.size;
    this.y = height / 2 - cellY * this.size;
    this.clamp();
  }

  reset(): void {
    this.set(this.centered(this.start, this.cols / 2, this.rows / 2));
  }

  set({ x, y, size }: View): void {
    this.size = this.limit(size);
    this.x = x;
    this.y = y;
    this.clamp();
  }

  /** Tampilan berukuran `size` dengan titik papan (`cellX`, `cellY`) di tengah layar, sejauh tepi papan mengizinkan. */
  centered(size: number, cellX: number, cellY: number): View {
    const other = new Camera();
    Object.assign(other, this);
    other.set({ size, x: this.width / 2 - cellX * size, y: this.height / 2 - cellY * size });
    return { x: other.x, y: other.y, size: other.size };
  }

  panBy(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  /** Titik di bawah jari atau kursor tetap di tempatnya. */
  zoomAt(px: number, py: number, factor: number): void {
    const size = this.limit(this.size * factor);
    const ratio = size / this.size;
    this.x = px - (px - this.x) * ratio;
    this.y = py - (py - this.y) * ratio;
    this.size = size;
    this.clamp();
  }

  cellAt(px: number, py: number): number {
    const col = Math.floor((px - this.x) / this.size);
    const row = Math.floor((py - this.y) / this.size);
    return col >= 0 && row >= 0 && col < this.cols && row < this.rows ? row * this.cols + col : -1;
  }

  /** Menggeser secukupnya supaya petak terlihat bersama tetangganya. */
  reveal(index: number): void {
    const x = this.x + (index % this.cols) * this.size;
    const y = this.y + Math.floor(index / this.cols) * this.size;
    const { size } = this;
    this.panBy(
      Math.max(0, size - x) + Math.min(0, this.width - size * 2 - x),
      Math.max(0, size - y) + Math.min(0, this.height - size * 2 - y),
    );
  }

  private limit(size: number): number {
    return Math.max(this.fit, Math.min(Math.max(ZOOM_MAX, this.start), size));
  }

  private clamp(): void {
    this.x = clampAxis(this.x, this.cols * this.size, this.width, FRAME * this.size);
    this.y = clampAxis(this.y, this.rows * this.size, this.height, FRAME * this.size);
  }
}

function clampAxis(value: number, length: number, view: number, frame: number): number {
  if (length + frame * 2 <= view + 0.01) return (view - length) / 2;
  return Math.max(view - length - frame - PAD, Math.min(frame + PAD, value));
}
