import type { Dir } from '../engine/board';

const KEYS: Record<string, Dir> = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export const keyToDir = (code: string): Dir | null => KEYS[code] ?? null;

const SWIPE_PX = 24;

/** Satu geseran jari menghasilkan satu langkah, langsung saat jaraknya cukup tanpa menunggu jari diangkat. */
export class SwipeTracker {
  private x = 0;
  private y = 0;
  private armed = false;

  start(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.armed = true;
  }

  move(x: number, y: number): Dir | null {
    const dx = x - this.x;
    const dy = y - this.y;
    if (!this.armed || Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return null;
    this.armed = false;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
    return dy > 0 ? 2 : 0;
  }
}
