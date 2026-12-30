import { CELLS, MAX_VALUE, type Grid, type Tile } from './engine/board';
import { HISTORY_LIMIT, type Game, type GameData, type Snapshot } from './engine/game';

const KEYS = { game: '2048_game_v1', best: '2048_best_v1', prefs: '2048_prefs_v1' };

export interface Best { score: number; tile: number }
export interface Prefs { sound: boolean; haptics: boolean }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isTileValue = (v: unknown): v is number =>
  isCount(v) && v >= 2 && v <= MAX_VALUE && (v & (v - 1)) === 0;

function parseGrid(raw: unknown): Grid | null {
  if (!Array.isArray(raw) || raw.length !== CELLS) return null;
  const ids = new Set<number>();
  const grid: (Tile | null)[] = [];
  for (const cell of raw) {
    if (cell === 0) {
      grid.push(null);
      continue;
    }
    if (!Array.isArray(cell)) return null;
    const [id, value] = cell as unknown[];
    if (!isCount(id) || !isTileValue(value) || ids.has(id)) return null;
    ids.add(id);
    grid.push({ id, value });
  }
  return ids.size > 0 ? grid : null;
}

function parseSnapshot(raw: unknown): Snapshot | null {
  if (!isObject(raw) || !isCount(raw.score) || !Array.isArray(raw.splits)) return null;
  const grid = parseGrid(raw.grid);
  const valid = raw.splits.every(
    (s: unknown) => Array.isArray(s) && isCount(s[0]) && isCount(s[1]) && s[1] < CELLS,
  );
  return grid && valid ? { grid, score: raw.score, splits: raw.splits as Snapshot['splits'] } : null;
}

const packGrid = (grid: Grid) => grid.map((tile) => (tile ? [tile.id, tile.value] : 0));

export function serializeGame(game: Game): string {
  return JSON.stringify({
    grid: packGrid(game.grid),
    score: game.score,
    continued: game.continued,
    history: game.history.map((s) => ({ ...s, grid: packGrid(s.grid) })),
  });
}

/** Mengembalikan null jika data rusak. Riwayat undo yang rusak dibuang tanpa menghapus permainannya. */
export function parseGame(text: string | null): GameData | null {
  try {
    const raw: unknown = JSON.parse(text ?? 'null');
    if (!isObject(raw) || !isCount(raw.score)) return null;
    const grid = parseGrid(raw.grid);
    if (!grid) return null;
    const history = Array.isArray(raw.history) ? raw.history.slice(-HISTORY_LIMIT).map(parseSnapshot) : [];
    return {
      grid,
      score: raw.score,
      continued: raw.continued === true,
      history: history.every((s) => s !== null) ? history : [],
    };
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Penyimpanan penuh atau diblokir: permainan tetap jalan tanpa disimpan.
  }
}

function readObject(key: string): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(read(key) ?? 'null');
    return isObject(raw) ? raw : {};
  } catch {
    return {};
  }
}

export const loadGame = (): GameData | null => parseGame(read(KEYS.game));
export const saveGame = (game: Game): void => write(KEYS.game, serializeGame(game));

export function loadBest(): Best {
  const { score, tile } = readObject(KEYS.best);
  return { score: isCount(score) ? score : 0, tile: isTileValue(tile) ? tile : 0 };
}
export const saveBest = (best: Best): void => write(KEYS.best, JSON.stringify(best));

export function loadPrefs(): Prefs {
  const { sound, haptics } = readObject(KEYS.prefs);
  return { sound: sound !== false, haptics: haptics !== false };
}
export const savePrefs = (prefs: Prefs): void => write(KEYS.prefs, JSON.stringify(prefs));
