import { PAIRS, isBetter, type Best, type GameData, type Level, type Settings } from './engine/game';
import { THEMES, type ThemeId } from './themes';

const KEYS = { game: 'memory_game_v1', best: 'memory_best_v1', prefs: 'memory_prefs_v1' };

export type Records = Record<Level, Best | null>;
export interface Prefs extends Settings { sound: boolean; haptics: boolean }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isTime = (v: unknown): v is number => Number.isFinite(v) && (v as number) >= 0;
const isLevel = (v: unknown): v is Level => typeof v === 'string' && Object.hasOwn(PAIRS, v);
const isTheme = (v: unknown): v is ThemeId => typeof v === 'string' && Object.hasOwn(THEMES, v);

/** Mengembalikan null jika data rusak atau permainannya sudah selesai. */
export function parseGame(text: string | null): GameData | null {
  const raw = parseObject(text);
  const { level, mode, theme, cards, matched, open, moves, combo, bestCombo, turn, points, ms } = raw;
  if (!isLevel(level) || !isTheme(theme) || (mode !== 'solo' && mode !== 'duo')) return null;

  const size = PAIRS[level] * 2;
  if (!Array.isArray(cards) || !Array.isArray(matched) || cards.length !== size || matched.length !== size) return null;
  if (!cards.every((c) => isCount(c) && c < THEMES[theme].pictures.length)) return null;
  if (!matched.every((m) => typeof m === 'boolean')) return null;
  const cellsOf = new Map<number, number[]>();
  cards.forEach((c: number, i) => cellsOf.set(c, [...(cellsOf.get(c) ?? []), i]));
  for (const cells of cellsOf.values()) {
    if (cells.length !== 2 || matched[cells[0]!] !== matched[cells[1]!]) return null;
  }

  if (!Array.isArray(open) || open.length > 2 || new Set(open).size !== open.length) return null;
  if (!open.every((i) => isCount(i) && i < size && !matched[i])) return null;
  if (open.length === 2 && cards[open[0]] === cards[open[1]]) return null;
  if (!isCount(moves) || !isCount(combo) || !isCount(bestCombo) || !isTime(ms)) return null;
  if ((turn !== 0 && turn !== 1) || !Array.isArray(points) || !isCount(points[0]) || !isCount(points[1])) return null;
  if (matched.every(Boolean)) return null;
  return { level, mode, theme, cards, matched, open, moves, combo, bestCombo, turn, points: [points[0], points[1]], ms };
}

export function parseRecords(text: string | null): Records {
  const raw = parseObject(text);
  const best = (level: Level): Best | null => {
    const entry = raw[level];
    return isObject(entry) && isCount(entry.moves) && entry.moves >= PAIRS[level] && isTime(entry.ms)
      ? { moves: entry.moves, ms: entry.ms }
      : null;
  };
  return { mudah: best('mudah'), sedang: best('sedang'), sulit: best('sulit') };
}

export function parsePrefs(text: string | null): Prefs {
  const { sound, haptics, level, mode, theme } = parseObject(text);
  return {
    sound: sound !== false,
    haptics: haptics !== false,
    level: isLevel(level) ? level : 'mudah',
    mode: mode === 'duo' ? 'duo' : 'solo',
    theme: isTheme(theme) ? theme : 'sulap',
  };
}

function parseObject(text: string | null): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(text ?? 'null');
    return isObject(raw) ? raw : {};
  } catch {
    return {};
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Penyimpanan penuh atau diblokir: permainan tetap jalan tanpa disimpan.
  }
}

export const loadGame = (): GameData | null => parseGame(read(KEYS.game));
export const saveGame = (game: GameData): void => write(KEYS.game, game);
export const loadPrefs = (): Prefs => parsePrefs(read(KEYS.prefs));
export const savePrefs = (prefs: Prefs): void => write(KEYS.prefs, prefs);
export const loadRecords = (): Records => parseRecords(read(KEYS.best));

/** Menyimpan hasil jika lebih baik. Mengembalikan true jika menjadi rekor baru. */
export function saveRecord(records: Records, level: Level, result: Best): boolean {
  if (!isBetter(result, records[level])) return false;
  records[level] = result;
  write(KEYS.best, records);
  return true;
}
