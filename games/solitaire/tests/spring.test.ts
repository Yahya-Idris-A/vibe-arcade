import { describe, expect, it } from 'vitest';
import { createSpring, stepSpring } from '../src/ui/spring';

function run(fps: number, seconds: number, retargetAt?: number) {
  const s = createSpring(0);
  s.target = 400;
  for (let i = 0; i < Math.round(fps * seconds); i++) {
    if (retargetAt !== undefined && i === Math.round(retargetAt * fps)) s.target = -100;
    stepSpring(s, 19, 1 / fps);
  }
  return s;
}

describe('Spring', () => {
  it('follows the same path at every refresh rate, even when redirected', () => {
    for (const time of [0.05, 0.1, 0.25]) {
      const reference = run(60, time, 0.05);
      for (const fps of [120, 240]) {
        const other = run(fps, time, 0.05);
        expect(other.value).toBeCloseTo(reference.value, 6);
        expect(other.velocity).toBeCloseTo(reference.velocity, 5);
      }
    }
  });

  it('keeps position and velocity continuous when redirected mid-flight', () => {
    const s = run(60, 0.1);
    const { value, velocity } = s;
    s.target = -500;
    stepSpring(s, 19, 1e-6);
    expect(s.value).toBeCloseTo(value, 2);
    expect(Math.abs(s.velocity - velocity)).toBeLessThan(1);
  });

  it('reaches its target without overshooting', () => {
    const s = createSpring(0);
    s.target = 100;
    for (let i = 0; i < 120; i++) {
      stepSpring(s, 19, 1 / 60);
      expect(s.value).toBeLessThanOrEqual(100);
    }
    expect(s.value).toBeCloseTo(100, 3);
  });
});
