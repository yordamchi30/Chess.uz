import type { SavedGame, UserSettings, UserStats } from '../types/chess';

const STATS_KEY = 'chess_uz_stats_v1';
const HISTORY_KEY = 'chess_uz_history_v1';
const SETTINGS_KEY = 'chess_uz_settings_v1';

export const DEFAULT_STATS: UserStats = {
  rating: 1200,
  wins: 0,
  losses: 0,
  draws: 0,
  streak: 0,
  bestStreak: 0,
  solvedPuzzleIds: [],
  completedLessonIds: [],
};

export const DEFAULT_SETTINGS: UserSettings = {
  boardTheme: 'club',
  soundEnabled: true,
  showCoords: true,
  showLegalMoves: true,
  darkMode: true,
  mode: 'bot',
  botLevel: 'amateur',
  timeControlId: '10+0',
  sideChoice: 'w',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function loadStats(): UserStats {
  const stats = safeRead<UserStats>(STATS_KEY, DEFAULT_STATS);
  return {
    ...stats,
    solvedPuzzleIds: Array.isArray(stats.solvedPuzzleIds) ? stats.solvedPuzzleIds : [],
    completedLessonIds: Array.isArray(stats.completedLessonIds) ? stats.completedLessonIds : [],
  };
}

export function saveStats(stats: UserStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): UserSettings {
  return safeRead<UserSettings>(SETTINGS_KEY, DEFAULT_SETTINGS);
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHistory(): SavedGame[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedGame[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(games: SavedGame[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(games.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function calculateEloDelta(
  playerRating: number,
  opponentRating: number,
  score: 1 | 0.5 | 0
): number {
  const k = 32;
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  return Math.round(k * (score - expected));
}
