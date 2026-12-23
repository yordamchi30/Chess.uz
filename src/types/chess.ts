export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type GameMode = 'bot' | 'local';
export type AppTab = 'play' | 'lessons' | 'puzzles' | 'history';
export type BotLevel = 'beginner' | 'amateur' | 'intermediate' | 'master';
export type BoardThemeId = 'club' | 'walnut' | 'slate';
export type SideChoice = 'w' | 'b' | 'random';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  light: string;
  dark: string;
  lastLight: string;
  lastDark: string;
  coordLight: string;
  coordDark: string;
  border: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  club: {
    id: 'club',
    name: 'Yashil klub',
    light: '#edeed1',
    dark: '#729452',
    lastLight: '#f6f669',
    lastDark: '#baca44',
    coordLight: '#729452',
    coordDark: '#edeed1',
    border: '#3d522b',
  },
  walnut: {
    id: 'walnut',
    name: 'Yong\'oq',
    light: '#f0d9b5',
    dark: '#b58863',
    lastLight: '#f7ec7e',
    lastDark: '#dac34b',
    coordLight: '#b58863',
    coordDark: '#f0d9b5',
    border: '#5e422c',
  },
  slate: {
    id: 'slate',
    name: 'Tosh ko\'k',
    light: '#dee3e6',
    dark: '#6c8094',
    lastLight: '#a9d3e8',
    lastDark: '#5fa0c4',
    coordLight: '#6c8094',
    coordDark: '#dee3e6',
    border: '#384654',
  },
};

export interface TimeControl {
  id: string;
  label: string;
  shortLabel: string;
  initialMs: number;
  incrementMs: number;
}

export const TIME_CONTROLS: TimeControl[] = [
  { id: '1+0', label: 'Bullet · 1+0', shortLabel: '1+0', initialMs: 60_000, incrementMs: 0 },
  { id: '3+2', label: 'Blitz · 3+2', shortLabel: '3+2', initialMs: 180_000, incrementMs: 2_000 },
  { id: '10+0', label: 'Rapid · 10+0', shortLabel: '10+0', initialMs: 600_000, incrementMs: 0 },
  { id: 'unlimited', label: 'Cheksiz', shortLabel: '∞', initialMs: 0, incrementMs: 0 },
];

export interface BotConfig {
  id: BotLevel;
  name: string;
  rating: number;
  depth: number;
  randomness: number;
  description: string;
}

export const BOT_LEVELS: BotConfig[] = [
  {
    id: 'beginner',
    name: 'Boshlang\'ich',
    rating: 800,
    depth: 1,
    randomness: 160,
    description: 'Shaxmat asoslarini o\'rganish uchun qulay raqib.',
  },
  {
    id: 'amateur',
    name: 'Havaskor',
    rating: 1200,
    depth: 2,
    randomness: 65,
    description: 'Oddiy xatolardan foydalanadi, yaxshi mashq beradi.',
  },
  {
    id: 'intermediate',
    name: 'O\'rta',
    rating: 1600,
    depth: 2,
    randomness: 18,
    description: 'Pozitsion fikrlaydi va taktik zarbalarni ko\'radi.',
  },
  {
    id: 'master',
    name: 'Usta',
    rating: 2000,
    depth: 3,
    randomness: 4,
    description: 'Chuqur hisob-kitob qiladigan kuchli raqib.',
  },
];

export interface SavedGame {
  id: string;
  date: string;
  mode: GameMode;
  playerColor: Color;
  opponentName: string;
  opponentRating: number | null;
  timeControlLabel: string;
  result: 'win' | 'loss' | 'draw';
  resultText: string;
  reason: string;
  ratingDelta: number | null;
  movesCount: number;
  pgn: string;
  opening: string | null;
  sanMoves: string[];
}

export interface UserStats {
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  bestStreak: number;
  solvedPuzzleIds: string[];
  completedLessonIds: string[];
}

export interface UserSettings {
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
  showCoords: boolean;
  showLegalMoves: boolean;
  darkMode: boolean;
  mode: GameMode;
  botLevel: BotLevel;
  timeControlId: string;
  sideChoice: SideChoice;
}

export interface TacticalPuzzle {
  id: string;
  title: string;
  difficulty: 'Oson' | 'O\'rta' | 'Qiyin';
  rating: number;
  fen: string;
  playerColor: Color;
  moves: string[]; // Alternating player move, opponent reply, player move... in UCI (e.g. "e2e4", "e7e5") or SAN
  hint: string;
  theme: string;
}

export interface GameResultState {
  winner: Color | 'draw';
  reason: string;
  title: string;
  subtitle: string;
  ratingDelta: number | null;
}

export interface LastMove {
  from: string;
  to: string;
}

export interface HintMove {
  from: string;
  to: string;
}

export type LessonCategory = 'Asoslar' | 'Maxsus qoidalar' | 'Taktika' | 'Debyut va Mat';

export interface ChessLesson {
  id: string;
  order: number;
  title: string;
  category: LessonCategory;
  difficulty: 'Boshlang\'ich' | 'O\'rta' | 'Qiyin';
  durationMin: number;
  summary: string;
  instruction: string;
  fen: string;
  playerColor: Color;
  moves: string[];
  hint: string;
  successNote: string;
  highlightSquares?: string[];
}
