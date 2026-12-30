import { describe, expect, it } from 'vitest';
import { MAX_VALUE, canMove, move, type Dir } from '../src/game/engine/board';
import { STUCK, grid, values } from './helpers';

const row = (cells: number[], dir: Dir) => values(move(grid(...cells), dir).grid).slice(0, 4);

describe('move', () => {
  it('menggabungkan dua pasang menjadi dua ubin', () => {
    const result = move(grid(2, 2, 2, 2), 3);
    expect(values(result.grid).slice(0, 4)).toEqual([4, 4, 0, 0]);
    expect(result.gained).toBe(8);
  });

  it('hanya menggabungkan sekali per langkah', () => {
    expect(row([4, 2, 2, 0], 3)).toEqual([4, 4, 0, 0]);
    expect(row([2, 2, 4, 0], 3)).toEqual([4, 4, 0, 0]);
  });

  it('mendahulukan pasangan di sisi yang dituju', () => {
    expect(row([2, 2, 2, 0], 3)).toEqual([4, 2, 0, 0]);
    expect(row([2, 2, 2, 0], 1)).toEqual([0, 0, 2, 4]);
  });

  it('tidak menggabungkan ubin yang terhalang', () => {
    expect(row([2, 4, 2, 0], 3)).toEqual([2, 4, 2, 0]);
  });

  it('bergerak ke atas dan ke bawah', () => {
    const column = grid(2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 8);
    expect(values(move(column, 0).grid)).toEqual([4, 0, 0, 0, 8, ...Array(11).fill(0)]);
    expect(values(move(column, 2).grid)).toEqual([...Array(8).fill(0), 4, 0, 0, 0, 8, 0, 0, 0]);
  });

  it('melaporkan ubin yang bertahan dan yang melebur', () => {
    expect(move(grid(0, 2, 0, 2), 3).merges).toEqual([{ keep: 2, gone: 4, to: 0, value: 4 }]);
  });

  it('tidak mengubah papan jika tidak ada yang bergeser', () => {
    const g = grid(2, 4);
    const result = move(g, 3);
    expect(result.moved).toBe(false);
    expect(result.grid).toBe(g);
  });

  it('tidak melewati nilai terbesar', () => {
    expect(row([MAX_VALUE, MAX_VALUE, 0, 0], 3)).toEqual([MAX_VALUE, MAX_VALUE, 0, 0]);
  });
});

describe('canMove', () => {
  it('mengenali papan buntu', () => {
    expect(canMove(grid(...STUCK))).toBe(false);
    expect(canMove(grid(...STUCK.slice(0, 15)))).toBe(true);
    expect(canMove(grid(...STUCK.slice(0, 15), 4))).toBe(true);
  });
});
