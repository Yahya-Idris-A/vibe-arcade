import { expect, it } from 'vitest';
import { SwipeTracker, keyToDir } from '../src/game/ui/input';

it('mengenali panah dan WASD', () => {
  expect(['ArrowUp', 'KeyD', 'ArrowDown', 'KeyA', 'KeyX'].map(keyToDir)).toEqual([0, 1, 2, 3, null]);
});

it('satu geseran menghasilkan satu langkah', () => {
  const swipe = new SwipeTracker();
  swipe.start(100, 100);
  expect(swipe.move(110, 100)).toBeNull();
  expect(swipe.move(130, 105)).toBe(1);
  expect(swipe.move(300, 100)).toBeNull();
  swipe.start(300, 100);
  expect(swipe.move(295, 60)).toBe(0);
});
