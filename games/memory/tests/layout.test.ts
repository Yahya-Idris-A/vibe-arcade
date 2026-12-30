import { expect, it } from 'vitest';
import { computeLayout } from '../src/game/render/layout';

it.each([
  [30, 296, 400], [30, 351, 560], [30, 400, 355], [20, 351, 560], [12, 1200, 600], [30, 1200, 600],
])('%i kartu muat di %i×%i dan cukup besar untuk disentuh', (count, w, h) => {
  const l = computeLayout(count, w, h);
  expect(l.cols * l.rows).toBe(count);
  expect(l.width * l.cols + l.gap * (l.cols - 1)).toBeLessThanOrEqual(w);
  expect(l.height * l.rows + l.gap * (l.rows - 1)).toBeLessThanOrEqual(h);
  expect(l.width).toBeGreaterThanOrEqual(44);
});
