import { expect, it } from 'vitest';
import { LEVELS, neighbors, placeMines, type Level } from '../src/game/engine/mines';

it('menghitung tetangga di pojok, tepi, dan tengah', () => {
  const board = LEVELS.mudah;
  expect(neighbors(0, board)).toEqual([1, 9, 10]);
  expect(neighbors(4, board)).toHaveLength(5);
  expect(neighbors(40, board)).toHaveLength(8);
  expect(neighbors(80, board)).toEqual([70, 71, 79]);
});

it.each(Object.keys(LEVELS) as Level[])('%s: jumlah ranjau tepat dan petak pertama selalu aman', (level) => {
  const board = LEVELS[level];
  const size = board.cols * board.rows;
  for (const first of [0, board.cols - 1, size - 1, Math.floor(size / 2)]) {
    for (let n = 0; n < 40; n++) {
      const mines = new Set(placeMines(board, first));
      expect(mines.size).toBe(board.mines);
      for (const i of [first, ...neighbors(first, board)]) expect(mines.has(i)).toBe(false);
      for (const i of mines) expect(i >= 0 && i < size).toBe(true);
    }
  }
});

it('menyebar ranjau merata', () => {
  const hits = new Array<number>(81).fill(0);
  for (let n = 0; n < 6000; n++) for (const i of placeMines(LEVELS.mudah, 0)) hits[i]!++;
  const expected = (6000 * 10) / 77;
  hits.forEach((count, i) => {
    if (![0, 1, 9, 10].includes(i)) expect(Math.abs(count - expected)).toBeLessThan(expected * 0.2);
  });
});
