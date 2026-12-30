export interface Layout { cols: number; rows: number; width: number; height: number; gap: number; left: number; top: number }

/** Lebar kartu dibanding tingginya. */
const ASPECT = 0.78;
const MAX_HEIGHT = 220;

/** Mencari susunan kolom yang membuat kartu paling besar, tanpa menyisakan baris yang tidak penuh. */
export function computeLayout(count: number, areaWidth: number, areaHeight: number): Layout {
  const gap = Math.round(Math.max(6, Math.min(16, Math.min(areaWidth, areaHeight) * 0.022)));
  let best = { cols: 1, rows: count, height: 0 };
  for (let cols = 2; cols <= count / 2; cols++) {
    if (count % cols) continue;
    const rows = count / cols;
    const height = Math.min(
      (areaHeight - gap * (rows - 1)) / rows,
      (areaWidth - gap * (cols - 1)) / cols / ASPECT,
      MAX_HEIGHT,
    );
    if (height > best.height) best = { cols, rows, height };
  }
  const { cols, rows } = best;
  const height = Math.max(1, Math.floor(best.height));
  const width = Math.max(1, Math.floor(height * ASPECT));
  return {
    cols, rows, width, height, gap,
    left: (areaWidth - width * cols - gap * (cols - 1)) / 2,
    top: (areaHeight - height * rows - gap * (rows - 1)) / 2,
  };
}
