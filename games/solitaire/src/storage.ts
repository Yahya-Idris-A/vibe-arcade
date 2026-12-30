import type { GameState, SuitMode, ThemeId } from './engine/types';

export interface ModeStats {
  played: number;
  won: number;
  bestScore: number;
  fastestSeconds: number | null;
  currentStreak: number;
  bestStreak: number;
}

export type StatsMap = Record<SuitMode, ModeStats>;

export interface UserPreferences {
  theme: ThemeId;
  muted: boolean;
}

export interface SavedSession {
  state: GameState;
  elapsedSeconds: number;
}

const KEYS = {
  session: 'spider_solitaire_session_v1',
  stats: 'spider_solitaire_stats_v1',
  prefs: 'spider_solitaire_prefs_v1',
};

function defaultModeStats(): ModeStats {
  return {
    played: 0,
    won: 0,
    bestScore: 0,
    fastestSeconds: null,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function createDefaultStats(): StatsMap {
  return {
    1: defaultModeStats(),
    2: defaultModeStats(),
    4: defaultModeStats(),
  };
}

export function loadStats(): StatsMap {
  try {
    const raw = localStorage.getItem(KEYS.stats);
    if (!raw) return createDefaultStats();
    const parsed = JSON.parse(raw) as Partial<StatsMap>;
    return {
      1: { ...defaultModeStats(), ...parsed[1] },
      2: { ...defaultModeStats(), ...parsed[2] },
      4: { ...defaultModeStats(), ...parsed[4] },
    };
  } catch {
    return createDefaultStats();
  }
}

export function saveStats(stats: StatsMap): void {
  try {
    localStorage.setItem(KEYS.stats, JSON.stringify(stats));
  } catch {
    // ignore quota errors
  }
}

export function recordGamePlayed(suitMode: SuitMode): void {
  const stats = loadStats();
  stats[suitMode].played += 1;
  saveStats(stats);
}

export function recordGameWon(suitMode: SuitMode, score: number, elapsedSeconds: number): void {
  const stats = loadStats();
  const s = stats[suitMode];
  s.won += 1;
  if (score > s.bestScore) s.bestScore = score;
  if (s.fastestSeconds === null || elapsedSeconds < s.fastestSeconds) {
    s.fastestSeconds = elapsedSeconds;
  }
  s.currentStreak += 1;
  if (s.currentStreak > s.bestStreak) s.bestStreak = s.currentStreak;
  saveStats(stats);
}

export function resetStreakIfLost(suitMode: SuitMode): void {
  const stats = loadStats();
  stats[suitMode].currentStreak = 0;
  saveStats(stats);
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(KEYS.prefs);
    if (!raw) return { theme: 'emerald', muted: false };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: parsed.theme ?? 'emerald',
      muted: parsed.muted ?? false,
    };
  } catch {
    return { theme: 'emerald', muted: false };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(KEYS.prefs, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(KEYS.session);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (!parsed?.state?.tableau || parsed.state.tableau.length !== 10) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(state: GameState, elapsedSeconds: number): void {
  try {
    localStorage.setItem(KEYS.session, JSON.stringify({ state, elapsedSeconds }));
  } catch {
    // ignore
  }
}

let pendingSession: (() => SavedSession) | null = null;
let isSaveQueued = false;

/** Writes the most recently scheduled session immediately, if there is one. */
export function flushSession(): void {
  const read = pendingSession;
  pendingSession = null;
  if (!read) return;
  const { state, elapsedSeconds } = read();
  saveSession(state, elapsedSeconds);
}

/** Serialises the session when the main thread is idle, so saving never lands inside an animation frame. */
export function scheduleSessionSave(read: () => SavedSession): void {
  pendingSession = read;
  if (isSaveQueued) return;
  isSaveQueued = true;
  const run = () => {
    isSaveQueued = false;
    flushSession();
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 1500 });
  } else {
    window.setTimeout(run, 300);
  }
}
