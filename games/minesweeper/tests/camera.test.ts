import { expect, it } from 'vitest';
import { Camera } from '../src/game/render/camera';

function camera(cols: number, rows: number, width: number, height: number) {
  const c = new Camera();
  c.resize(width, height);
  c.setBoard(cols, rows);
  return c;
}
/** Titik tengah petak di layar. */
const center = (c: Camera, col: number, row: number) => [c.x + (col + 0.5) * c.size, c.y + (row + 0.5) * c.size] as const;

it('menampilkan papan utuh jika muat, dan bisa digeser jika tidak', () => {
  for (const width of [320, 375]) {
    const easy = camera(9, 9, width, 480);
    expect(easy.scrolls).toBe(false);
    expect(easy.x).toBeGreaterThan(0);
    expect(easy.x + easy.size * 9).toBeLessThan(width);
  }
  const hard = camera(30, 16, 375, 520);
  expect([hard.scrolls, hard.size]).toEqual([true, 36]);
  expect(camera(30, 16, 1280, 640).scrolls).toBe(false);
});

it('menemukan petak yang tepat setelah digeser dan di-zoom', () => {
  const c = camera(30, 16, 375, 520);
  for (const [dx, dy, factor] of [[-200, 40, 1.4], [999, 999, 0.6], [-999, -999, 1.7], [30, -80, 0.3]] as const) {
    c.panBy(dx, dy);
    c.zoomAt(100, 200, factor);
    for (const [col, row] of [[0, 0], [29, 15], [12, 7]] as const) {
      expect(c.cellAt(...center(c, col, row))).toBe(row * 30 + col);
    }
  }
  expect(c.cellAt(c.x - 1, c.y + 5)).toBe(-1);
  expect(c.cellAt(c.x + 5, c.y + c.size * 16 + 1)).toBe(-1);
});

it('zoom mempertahankan titik di bawah jari', () => {
  const c = camera(30, 16, 375, 520);
  const before = (150 - c.x) / c.size;
  c.zoomAt(150, 260, 1.5);
  expect((150 - c.x) / c.size).toBeCloseTo(before, 6);
  c.zoomAt(150, 260, 100);
  expect(c.size).toBe(72);
  c.zoomAt(150, 260, 0.001);
  expect(c.whole).toBe(true);
});

it('tidak bisa digeser melewati tepi papan', () => {
  const c = camera(30, 16, 375, 520);
  c.panBy(5000, 5000);
  expect(c.x).toBeGreaterThan(0);
  expect(c.x).toBeLessThan(30);
  c.panBy(-9000, -9000);
  expect(c.x + 30 * c.size).toBeGreaterThan(375 - 30);
  expect(c.x + 30 * c.size).toBeLessThan(375);
});

it('menggeser ke petak yang dipilih dengan keyboard', () => {
  const c = camera(30, 16, 375, 520);
  for (const [col, row] of [[0, 0], [29, 15], [29, 0], [15, 8]] as const) {
    c.reveal(row * 30 + col);
    const [x, y] = center(c, col, row);
    expect(x > 0 && x < 375 && y > 0 && y < 520).toBe(true);
  }
});

it('saat layar berubah ukuran, titik tengah dipertahankan', () => {
  const c = camera(30, 16, 375, 520);
  c.zoomAt(180, 260, 1.5);
  const before = (375 / 2 - c.x) / c.size;
  c.resize(520, 375);
  expect((520 / 2 - c.x) / c.size).toBeCloseTo(before, 6);
  const whole = camera(9, 9, 375, 520);
  whole.resize(900, 700);
  expect(whole.size).toBe(56);
});
