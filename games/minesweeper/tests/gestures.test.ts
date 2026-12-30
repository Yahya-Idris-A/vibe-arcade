import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Gestures, HOLD_MS } from '../src/game/ui/gestures';

let log: string[];
let g: Gestures;
const r = Math.round;
beforeEach(() => {
  vi.useFakeTimers();
  log = [];
  g = new Gestures({
    press: () => {},
    release: () => {},
    tap: (x, y) => log.push(`tap ${x},${y}`),
    hold: (x, y) => log.push(`hold ${x},${y}`),
    pan: (dx, dy) => log.push(`pan ${dx},${dy}`),
    zoom: (x, y, f) => log.push(`zoom ${r(x)},${r(y)} ${f.toFixed(2)}`),
    fling: (vx) => log.push(`fling ${Math.sign(vx)}`),
  });
});
afterEach(() => vi.useRealTimers());

it('ketuk, walau jari bergeser sedikit', () => {
  g.down(1, 50, 50, true);
  g.move(1, 56, 54, 10);
  g.up(1, 100);
  expect(log).toEqual(['tap 50,50']);
});

it('tahan, lalu gerakan dan lepasnya diabaikan', () => {
  g.down(1, 50, 50, true);
  vi.advanceTimersByTime(HOLD_MS);
  g.move(1, 120, 50, 400);
  g.up(1, 420);
  expect(log).toEqual(['hold 50,50']);
});

it('mouse yang ditahan tetap menjadi klik', () => {
  g.down(1, 50, 50, false);
  vi.advanceTimersByTime(2000);
  g.up(1, 2000);
  expect(log).toEqual(['tap 50,50']);
});

it('geser tidak pernah menjadi ketuk atau tahan', () => {
  g.down(1, 50, 50, true);
  g.move(1, 70, 50, 16);
  g.move(1, 90, 50, 32);
  vi.advanceTimersByTime(1000);
  g.up(1, 40);
  expect(log).toEqual(['pan 20,0', 'fling 1']);
});

it('berhenti sebelum dilepas tidak melempar papan', () => {
  g.down(1, 50, 50, true);
  g.move(1, 70, 50, 16);
  g.move(1, 90, 50, 32);
  g.up(1, 500);
  expect(log).toEqual(['pan 20,0']);
});

it('cubit memperbesar di tengah dua jari, dan melepasnya tidak membuka petak', () => {
  g.down(1, 100, 100, true);
  g.down(2, 200, 100, true);
  g.move(2, 300, 100, 16);
  vi.advanceTimersByTime(1000);
  g.up(2, 30);
  g.up(1, 200);
  expect(log).toEqual(['pan 50,0', 'zoom 200,100 2.00']);
});

it('sentuhan yang dibatalkan sistem tidak melakukan apa-apa', () => {
  g.down(1, 50, 50, true);
  g.cancel(1);
  vi.advanceTimersByTime(1000);
  g.up(1, 1000);
  expect(log).toEqual([]);
  g.down(3, 10, 10, true);
  g.up(3, 1100);
  expect(log).toEqual(['tap 10,10']);
});
