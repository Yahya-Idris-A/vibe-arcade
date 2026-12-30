import { expect, it } from 'vitest';
import { createSpring, isAtRest, stepSpring } from '../src/game/render/spring';

function run(fps: number, damping: number, seconds: number) {
  const s = createSpring(0);
  s.target = 1;
  let peak = 0;
  for (let i = 0; i < fps * seconds; i++) {
    stepSpring(s, 24, damping, 1 / fps);
    peak = Math.max(peak, s.value);
  }
  return { s, peak };
}

it.each([0.4, 1])('sama di 60 dan 120 Hz (redaman %s)', (damping) => {
  const a = run(60, damping, 0.2).s;
  const b = run(120, damping, 0.2).s;
  expect(a.value).toBeCloseTo(b.value, 9);
  expect(a.velocity).toBeCloseTo(b.velocity, 7);
});

it('memantul hanya jika redaman di bawah 1, lalu berhenti', () => {
  expect(run(120, 0.4, 1).peak).toBeGreaterThan(1.1);
  expect(run(120, 1, 1).peak).toBeLessThanOrEqual(1);
  expect(isAtRest(run(60, 0.4, 2).s, 0.001)).toBe(true);
});
