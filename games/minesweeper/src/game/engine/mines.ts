export type Level = 'mudah' | 'sedang' | 'sulit';
export interface Board { cols: number; rows: number; mines: number }

export const LEVELS: Record<Level, Board> = {
  mudah: { cols: 9, rows: 9, mines: 10 },
  sedang: { cols: 16, rows: 16, mines: 40 },
  sulit: { cols: 30, rows: 16, mines: 99 },
};

export function neighbors(index: number, { cols, rows }: Pick<Board, 'cols' | 'rows'>): number[] {
  const x = index % cols;
  const y = Math.floor(index / cols);
  const result: number[] = [];
  for (let ny = Math.max(0, y - 1); ny <= Math.min(rows - 1, y + 1); ny++) {
    for (let nx = Math.max(0, x - 1); nx <= Math.min(cols - 1, x + 1); nx++) {
      if (nx !== x || ny !== y) result.push(ny * cols + nx);
    }
  }
  return result;
}

/** Mengacak letak ranjau (Fisher–Yates sebagian). Petak pertama dan tetangganya selalu bebas ranjau. */
export function placeMines(board: Board, first: number, random: () => number = Math.random): number[] {
  const safe = new Set([first, ...neighbors(first, board)]);
  const cells: number[] = [];
  for (let i = 0; i < board.cols * board.rows; i++) if (!safe.has(i)) cells.push(i);
  for (let i = 0; i < board.mines; i++) {
    const j = i + Math.floor(random() * (cells.length - i));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  return cells.slice(0, board.mines);
}
