/** A value that chases `target` with critically damped motion (fast, no overshoot). */
export interface Spring {
  value: number;
  velocity: number;
  target: number;
}

export function createSpring(value: number): Spring {
  return { value, velocity: 0, target: value };
}

/**
 * Advances the spring by `dt` seconds using the exact solution of the motion equation.
 * Because it is not a step-by-step approximation, the path is identical at any frame rate,
 * and changing `target` mid-flight keeps both position and velocity continuous.
 */
export function stepSpring(s: Spring, omega: number, dt: number): void {
  const offset = s.value - s.target;
  const drift = s.velocity + omega * offset;
  const decay = Math.exp(-omega * dt);
  s.value = s.target + (offset + drift * dt) * decay;
  s.velocity = (s.velocity - drift * omega * dt) * decay;
}

export function snapSpring(s: Spring, value: number): void {
  s.value = value;
  s.target = value;
  s.velocity = 0;
}

export function isSpringNear(s: Spring, distance: number): boolean {
  return Math.abs(s.value - s.target) < distance;
}

export function isSpringAtRest(s: Spring, distance: number, speed: number): boolean {
  return isSpringNear(s, distance) && Math.abs(s.velocity) < speed;
}
