import type { Game, GameData } from './engine/game';
import { LEVELS, type Level } from './engine/mines';

const KEYS = { game: 'minesweeper_game_v1', best: 'minesweeper_best_v1', prefs: 'minesweeper_prefs_v1' };

/** Waktu tercepat per tingkat, dalam milidetik. */
export type Records = Record<Level, number | null>;
export interface Prefs { level: Level; sound: boolean; haptics: boolean }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isTime = (v: unknown): v is number => Number.isFinite(v) && (v as number) >= 0;
const isLevel = (v: unknown): v is Level => typeof v === 'string' && Object.hasOwn(LEVELS, v);

/** Mengembalikan null jika data rusak atau permainannya sudah selesai. */
export function parseGame(text: string | null): GameData | null {
  const { level, mines, opened, flags, ms } = parseObject(text);
  if (!isLevel(level) || !isTime(ms)) return null;
  const board = LEVELS[level];
  const size = board.cols * board.rows;
  const isCells = (v: unknown): v is number[] =>
    Array.isArray(v) && new Set(v).size === v.length && v.every((i) => Number.isInteger(i) && i >= 0 && i < size);
  if (!isCells(mines) || !isCells(opened) || !isCells(flags)) return null;
  // Ranjau baru ada setelah petak pertama dibuka.
  if (mines.length !== (opened.length > 0 ? board.mines : 0)) return null;
  const isOpen = new Set(opened);
  if (mines.some((i) => isOpen.has(i)) || flags.some((i) => isOpen.has(i))) return null;
  if (opened.length === size - board.mines) return null;
  return { level, mines, opened, flags, ms };
}

export function parseRecords(text: string | null): Records {
  const raw = parseObject(text);
  const best = (level: Level) => (isTime(raw[level]) ? (raw[level] as number) : null);
  return { mudah: best('mudah'), sedang: best('sedang'), sulit: best('sulit') };
}

export function parsePrefs(text: string | null): Prefs {
  const { level, sound, haptics } = parseObject(text);
  return { level: isLevel(level) ? level : 'mudah', sound: sound !== false, haptics: haptics !== false };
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
export const saveGame = (game: Game): void => write(KEYS.game, game.finished ? null : game.toData());
export const loadPrefs = (): Prefs => parsePrefs(read(KEYS.prefs));
export const savePrefs = (prefs: Prefs): void => write(KEYS.prefs, prefs);
export const loadRecords = (): Records => parseRecords(read(KEYS.best));

/** Menyimpan waktu jika lebih cepat. Mengembalikan true jika menjadi rekor baru. */
export function saveRecord(records: Records, level: Level, ms: number): boolean {
  const best = records[level];
  if (best !== null && ms >= best) return false;
  records[level] = ms;
  write(KEYS.best, records);
  return true;
}
