import type { Dir } from '../engine/types';

const KEYS: Record<string, Dir> = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function keyToDir(code: string): Dir | null {
  return KEYS[code] ?? null;
}

const SWIPE_PX = 22;

/**
 * Mengubah gerakan jari menjadi arah. Titik acuan pindah setiap kali arah
 * terdeteksi, jadi beberapa belokan bisa dibuat dalam satu sentuhan.
 */
export class SwipeTracker {
  private x = 0;
  private y = 0;

  start(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  move(x: number, y: number): Dir | null {
    const dx = x - this.x;
    const dy = y - this.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return null;
    this.start(x, y);
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
    return dy > 0 ? 2 : 0;
  }
}
