export interface Spring {
  value: number;
  velocity: number;
  target: number;
}

export const createSpring = (value: number): Spring => ({ value, velocity: 0, target: value });

/**
 * Memajukan pegas `dt` detik dengan rumus eksak, jadi lintasannya sama di layar 60 maupun 120 Hz.
 * `damping` 1 berhenti tanpa memantul; makin kecil, makin lama bergoyang.
 */
export function stepSpring(s: Spring, omega: number, damping: number, dt: number): void {
  const x = s.value - s.target;
  const v = s.velocity;
  if (damping >= 1) {
    const drift = v + omega * x;
    const decay = Math.exp(-omega * dt);
    s.value = s.target + (x + drift * dt) * decay;
    s.velocity = (v - drift * omega * dt) * decay;
    return;
  }
  const rate = damping * omega;
  const wd = omega * Math.sqrt(1 - damping * damping);
  const decay = Math.exp(-rate * dt);
  const cos = Math.cos(wd * dt);
  const sin = Math.sin(wd * dt);
  s.value = s.target + decay * (x * cos + ((v + rate * x) / wd) * sin);
  s.velocity = decay * (v * cos - ((rate * v + omega * omega * x) / wd) * sin);
}

export const isAtRest = (s: Spring, distance: number): boolean =>
  Math.abs(s.value - s.target) < distance && Math.abs(s.velocity) < distance * 20;
