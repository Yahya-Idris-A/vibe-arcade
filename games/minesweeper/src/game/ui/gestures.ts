export interface GestureActions {
  /** Jari atau tombol mouse turun, dan mungkin menjadi ketukan. */
  press(x: number, y: number): void;
  /** Tekanan berakhir, atau berubah menjadi geseran. */
  release(): void;
  tap(x: number, y: number, touch: boolean): void;
  hold(x: number, y: number): void;
  pan(dx: number, dy: number): void;
  zoom(x: number, y: number, factor: number): void;
  /** Kecepatan saat jari dilepas ketika menggeser, dalam piksel per detik. */
  fling(vx: number, vy: number): void;
}
interface Pointer { x: number; y: number }

export const HOLD_MS = 300;
const SLOP = { touch: 10, mouse: 5 };
/** Jari yang diam selama ini sebelum dilepas tidak melempar papan. */
const FLING_WINDOW_MS = 60;

/** Membedakan ketuk, tahan, geser, dan cubit. Tidak menyentuh DOM. */
export class Gestures {
  private readonly pointers = new Map<number, Pointer>();
  private start: Pointer = { x: 0, y: 0 };
  /** 'done' berarti sentuhan sudah dipakai untuk tahan, jadi sisanya diabaikan. */
  private state: 'press' | 'move' | 'done' = 'done';
  private touch = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private vx = 0;
  private vy = 0;
  private lastMove = 0;

  constructor(private readonly actions: GestureActions) {}

  down(id: number, x: number, y: number, touch: boolean): void {
    this.pointers.set(id, { x, y });
    if (this.pointers.size > 1) {
      this.moving();
      return;
    }
    this.start = { x, y };
    this.touch = touch;
    this.state = 'press';
    this.vx = this.vy = 0;
    this.actions.press(x, y);
    if (!touch) return;
    this.timer = setTimeout(() => {
      this.state = 'done';
      this.actions.release();
      this.actions.hold(this.start.x, this.start.y);
    }, HOLD_MS);
  }

  move(id: number, x: number, y: number, time: number): void {
    const pointer = this.pointers.get(id);
    if (!pointer) return;
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    if (this.pointers.size > 1) {
      const other = [...this.pointers].find(([key]) => key !== id)![1];
      const before = Math.hypot(pointer.x - other.x, pointer.y - other.y);
      const after = Math.hypot(x - other.x, y - other.y);
      this.actions.pan(dx / 2, dy / 2);
      if (before > 0 && after > 0) this.actions.zoom((x + other.x) / 2, (y + other.y) / 2, after / before);
    } else if (this.state === 'press') {
      const slop = this.touch ? SLOP.touch : SLOP.mouse;
      if (Math.hypot(x - this.start.x, y - this.start.y) <= slop) return;
      this.moving();
      this.lastMove = time;
    } else if (this.state === 'move') {
      this.actions.pan(dx, dy);
      const seconds = Math.max(1, time - this.lastMove) / 1000;
      this.vx += (dx / seconds - this.vx) * 0.4;
      this.vy += (dy / seconds - this.vy) * 0.4;
      this.lastMove = time;
    }
    pointer.x = x;
    pointer.y = y;
  }

  up(id: number, time: number): void {
    if (!this.pointers.delete(id)) return;
    if (this.pointers.size > 0) {
      this.vx = this.vy = 0;
      return;
    }
    clearTimeout(this.timer);
    if (this.state === 'press') {
      this.actions.release();
      this.actions.tap(this.start.x, this.start.y, this.touch);
    } else if (this.state === 'move' && time - this.lastMove < FLING_WINDOW_MS) {
      this.actions.fling(this.vx, this.vy);
    }
    this.state = 'done';
  }

  cancel(id: number): void {
    if (!this.pointers.delete(id)) return;
    clearTimeout(this.timer);
    if (this.state === 'press') this.actions.release();
    if (this.pointers.size === 0) this.state = 'done';
  }

  private moving(): void {
    clearTimeout(this.timer);
    if (this.state === 'press') this.actions.release();
    this.state = 'move';
  }
}
