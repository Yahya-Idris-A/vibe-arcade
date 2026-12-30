import { describe, expect, it } from 'vitest';
import { QualityMonitor } from '../src/game/render/quality';
import { SwipeTracker, keyToDir } from '../src/game/ui/input';

describe('input', () => {
  it('memetakan panah dan WASD', () => {
    expect(['ArrowUp', 'KeyD', 'ArrowDown', 'KeyA', 'KeyZ'].map(keyToDir)).toEqual([0, 1, 2, 3, null]);
  });

  it('mengabaikan geseran kecil dan memilih sumbu dominan', () => {
    const s = new SwipeTracker();
    s.start(100, 100);
    expect(s.move(110, 105)).toBeNull();
    expect(s.move(130, 110)).toBe(1);
  });

  it('mengenali beberapa belokan dalam satu sentuhan', () => {
    const s = new SwipeTracker();
    s.start(0, 0);
    expect(s.move(30, 0)).toBe(1);
    expect(s.move(32, 30)).toBe(2);
    expect(s.move(0, 32)).toBe(3);
  });
});

describe('kualitas', () => {
  const run = (ms: number, frames: number) => {
    const q = new QualityMonitor();
    for (let i = 0; i < frames; i++) q.sample(ms);
    return q.level;
  };
  it('tetap penuh pada 60 FPS, turun bertahap saat lambat, dan berhenti di tingkat terendah', () => {
    expect(run(16.7, 600)).toBe(0);
    expect(run(6.9, 600)).toBe(0);
    expect(run(18.5, 120)).toBe(1);
    expect(run(30, 60)).toBe(0);
    expect(run(30, 120)).toBe(1);
    expect(run(30, 600)).toBe(2);
  });
});
