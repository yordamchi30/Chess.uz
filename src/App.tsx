/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  BookOpen,
  Check,
  Copy,
  Flag,
  History,
  Lightbulb,
  Moon,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Settings,
  Sun,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BOARD_THEMES,
  BOT_LEVELS,
  TIME_CONTROLS,
  type AppTab,
  type BoardThemeId,
  type BotLevel,
  type Color,
  type GameMode,
  type GameResultState,
  type HintMove,
  type LastMove,
  type PieceType,
  type SavedGame,
  type SideChoice,
  type UserSettings,
  type UserStats,
} from './types/chess';
import { CHESS_LESSONS } from './data/lessons';
import { TACTICAL_PUZZLES } from './data/puzzles';
import { ChessBoard } from './components/ChessBoard';
import { ChessPiece } from './components/ChessPiece';
import { LessonsView } from './components/LessonsView';
import { PuzzlesView } from './components/PuzzlesView';
import { HistoryView } from './components/HistoryView';
import { computeMaterialDiff, findBestMove } from './utils/engine';
import { detectOpening } from './utils/openings';
import { playChessSound } from './utils/sounds';
import {
  calculateEloDelta,
  loadHistory,
  loadSettings,
  loadStats,
  saveHistory,
  saveSettings,
  saveStats,
} from './utils/storage';
import { initTelegramWebApp, triggerHaptic } from './utils/telegram';

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

function resolveSide(choice: SideChoice): Color {
  if (choice === 'random') {
    return Math.random() < 0.5 ? 'w' : 'b';
  }
  return choice;
}

export default function App() {
  const telegramUser = useMemo(() => initTelegramWebApp(), []);
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [stats, setStats] = useState<UserStats>(() => loadStats());
  const [history, setHistory] = useState<SavedGame[]>(() => loadHistory());
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Live game state
  const chessRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState<string>(() => chessRef.current.fen());
  const [sanMoves, setSanMoves] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [hintMove, setHintMove] = useState<HintMove | null>(null);
  const [playerColor, setPlayerColor] = useState<Color>(() => resolveSide(loadSettings().sideChoice));
  const [boardOrientation, setBoardOrientation] = useState<Color>(() => playerColor);
  const [botThinking, setBotThinking] = useState(false);
  const [gameResult, setGameResult] = useState<GameResultState | null>(null);
  const [pgnCopied, setPgnCopied] = useState(false);

  // Clocks
  const activeTimeControl = useMemo(
    () => TIME_CONTROLS.find((tc) => tc.id === settings.timeControlId) ?? TIME_CONTROLS[2],
    [settings.timeControlId]
  );
  const [whiteTimeMs, setWhiteTimeMs] = useState(activeTimeControl.initialMs);
  const [blackTimeMs, setBlackTimeMs] = useState(activeTimeControl.initialMs);
  const botTimerRef = useRef<number | null>(null);

  const boardTheme = BOARD_THEMES[settings.boardTheme];
  const activeBot = useMemo(
    () => BOT_LEVELS.find((b) => b.id === settings.botLevel) ?? BOT_LEVELS[1],
    [settings.botLevel]
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveStats(stats);
  }, [stats]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const updateSettings = (patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const finalizeGame = useCallback(
    (
      winner: Color | 'draw',
      reason: string,
      overrideColor?: Color
    ) => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      setBotThinking(false);

      const pColor = overrideColor ?? playerColor;
      const isBotMode = settings.mode === 'bot';
      let outcome: 'win' | 'loss' | 'draw' = 'draw';
      let title = 'Durang';
      let subtitle = reason;

      if (winner === 'draw') {
        outcome = 'draw';
        title = 'Durang';
        playChessSound('draw', settings.soundEnabled);
        triggerHaptic('medium');
      } else if (!isBotMode) {
        outcome = winner === 'w' ? 'win' : 'loss';
        title = winner === 'w' ? 'Oqlar g‘alaba qozondi' : 'Qoralar g‘alaba qozondi';
        playChessSound('win', settings.soundEnabled);
        triggerHaptic('success');
      } else if (winner === pColor) {
        outcome = 'win';
        title = 'Tabriklaymiz, siz yutdingiz!';
        playChessSound('win', settings.soundEnabled);
        triggerHaptic('success');
      } else {
        outcome = 'loss';
        title = 'Bu safar raqib ustun keldi';
        playChessSound('loss', settings.soundEnabled);
        triggerHaptic('error');
      }

      const delta = isBotMode
        ? calculateEloDelta(
            stats.rating,
            activeBot.rating,
            outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0
          )
        : null;

      if (isBotMode && delta !== null) {
        setStats((prev) => {
          const nextStreak = outcome === 'win' ? prev.streak + 1 : 0;
          return {
            ...prev,
            rating: Math.max(400, prev.rating + delta),
            wins: prev.wins + (outcome === 'win' ? 1 : 0),
            losses: prev.losses + (outcome === 'loss' ? 1 : 0),
            draws: prev.draws + (outcome === 'draw' ? 1 : 0),
            streak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
          };
        });
      }

      const currentMoves = chessRef.current.history();
      const opening = detectOpening(currentMoves);
      const saved: SavedGame = {
        id: `g-${Date.now()}`,
        date: new Date().toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        mode: settings.mode,
        playerColor: pColor,
        opponentName: isBotMode ? `${activeBot.name} bot` : 'Mahalliy o‘yin',
        opponentRating: isBotMode ? activeBot.rating : null,
        timeControlLabel: activeTimeControl.shortLabel,
        result: outcome,
        resultText: outcome === 'win' ? 'G‘alaba' : outcome === 'loss' ? 'Mag‘lubiyat' : 'Durang',
        reason,
        ratingDelta: delta,
        movesCount: Math.ceil(currentMoves.length / 2),
        pgn: chessRef.current.pgn(),
        opening,
        sanMoves: currentMoves,
      };
      setHistory((prev) => [saved, ...prev]);

      setGameResult({ winner, reason, title, subtitle, ratingDelta: delta });
    },
    [activeBot, activeTimeControl.shortLabel, playerColor, settings.mode, settings.soundEnabled, stats.rating]
  );

  const checkGameOver = useCallback(
    (chess: Chess): boolean => {
      if (chess.isCheckmate()) {
        const winner: Color = chess.turn() === 'w' ? 'b' : 'w';
        finalizeGame(winner, 'Shoh va mat');
        return true;
      }
      if (chess.isStalemate()) {
        finalizeGame('draw', 'Pat — yurish qolmadi');
        return true;
      }
      if (chess.isThreefoldRepetition()) {
        finalizeGame('draw', 'Uch marta takrorlangan holat');
        return true;
      }
      if (chess.isInsufficientMaterial()) {
        finalizeGame('draw', 'Mat uchun figuralar yetarli emas');
        return true;
      }
      if (chess.isDraw()) {
        finalizeGame('draw', '50 yurish qoidasi bo‘yicha durang');
        return true;
      }
      return false;
    },
    [finalizeGame]
  );

  const startNewGame = useCallback(
    (overrides?: { mode?: GameMode; botLevel?: BotLevel; timeControlId?: string; sideChoice?: SideChoice }) => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      const nextMode = overrides?.mode ?? settings.mode;
      const nextBot = overrides?.botLevel ?? settings.botLevel;
      const nextTcId = overrides?.timeControlId ?? settings.timeControlId;
      const nextSide = overrides?.sideChoice ?? settings.sideChoice;

      const tc = TIME_CONTROLS.find((t) => t.id === nextTcId) ?? TIME_CONTROLS[2];
      const nextColor: Color = nextMode === 'bot' ? resolveSide(nextSide) : 'w';

      chessRef.current = new Chess();
      setFen(chessRef.current.fen());
      setSanMoves([]);
      setLastMove(null);
      setHintMove(null);
      setBotThinking(false);
      setGameResult(null);
      setPlayerColor(nextColor);
      setBoardOrientation(nextColor);
      setWhiteTimeMs(tc.initialMs);
      setBlackTimeMs(tc.initialMs);
      setPgnCopied(false);

      if (overrides) {
        setSettings((prev) => ({
          ...prev,
          mode: nextMode,
          botLevel: nextBot,
          timeControlId: nextTcId,
          sideChoice: nextSide,
        }));
      }
    },
    [settings.botLevel, settings.mode, settings.sideChoice, settings.timeControlId]
  );

  // Trigger bot turn automatically
  useEffect(() => {
    if (activeTab !== 'play' || gameResult || settings.mode !== 'bot') return;
    const chess = chessRef.current;
    if (chess.isGameOver()) return;
    if (chess.turn() === playerColor) return;

    setBotThinking(true);
    const delay = 480 + Math.floor(Math.random() * 280);
    const fenSnapshot = chess.fen();

    botTimerRef.current = window.setTimeout(() => {
      const move = findBestMove(fenSnapshot, settings.botLevel);
      setBotThinking(false);
      if (!move) return;

      const moved = chessRef.current.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
      if (!moved) return;

      if (activeTimeControl.incrementMs > 0) {
        if (moved.color === 'w') setWhiteTimeMs((t) => t + activeTimeControl.incrementMs);
        else setBlackTimeMs((t) => t + activeTimeControl.incrementMs);
      }

      setFen(chessRef.current.fen());
      setSanMoves(chessRef.current.history());
      setLastMove({ from: moved.from, to: moved.to });
      setHintMove(null);

      if (moved.san.includes('#') || moved.san.includes('+')) {
        playChessSound('check', settings.soundEnabled);
      } else if (moved.flags.includes('k') || moved.flags.includes('q')) {
        playChessSound('castle', settings.soundEnabled);
      } else if (moved.captured) {
        playChessSound('capture', settings.soundEnabled);
      } else {
        playChessSound('move', settings.soundEnabled);
      }

      checkGameOver(chessRef.current);
    }, delay);

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [activeTab, activeTimeControl.incrementMs, checkGameOver, fen, gameResult, playerColor, settings.botLevel, settings.mode, settings.soundEnabled]);

  // Countdown clock once first move is made
  useEffect(() => {
    if (activeTab !== 'play' || gameResult || activeTimeControl.initialMs === 0 || sanMoves.length === 0) {
      return;
    }
    const interval = window.setInterval(() => {
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteTimeMs((prev) => {
          const next = prev - 1000;
          if (next <= 0) {
            window.clearInterval(interval);
            finalizeGame('b', 'Oqlarning vaqti tugadi');
            return 0;
          }
          return next;
        });
      } else {
        setBlackTimeMs((prev) => {
          const next = prev - 1000;
          if (next <= 0) {
            window.clearInterval(interval);
            finalizeGame('w', 'Qoralarning vaqti tugadi');
            return 0;
          }
          return next;
        });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [activeTab, activeTimeControl.initialMs, finalizeGame, gameResult, sanMoves.length]);

  const handlePlayerMove = (from: string, to: string, promotion?: PieceType) => {
    if (gameResult || botThinking) return;
    const chess = chessRef.current;
    if (settings.mode === 'bot' && chess.turn() !== playerColor) return;

    try {
      const moved = chess.move({ from, to, promotion: promotion ?? 'q' });
      if (!moved) return;

      if (activeTimeControl.incrementMs > 0) {
        if (moved.color === 'w') setWhiteTimeMs((t) => t + activeTimeControl.incrementMs);
        else setBlackTimeMs((t) => t + activeTimeControl.incrementMs);
      }

      setFen(chess.fen());
      setSanMoves(chess.history());
      setLastMove({ from: moved.from, to: moved.to });
      setHintMove(null);

      if (moved.san.includes('#') || moved.san.includes('+')) {
        playChessSound('check', settings.soundEnabled);
      } else if (moved.flags.includes('k') || moved.flags.includes('q')) {
        playChessSound('castle', settings.soundEnabled);
      } else if (moved.captured) {
        playChessSound('capture', settings.soundEnabled);
      } else {
        playChessSound('move', settings.soundEnabled);
      }
      triggerHaptic('light');

      checkGameOver(chess);
    } catch {
      // Ignore illegal move
    }
  };

  const handleUndo = () => {
    if (gameResult || botThinking || sanMoves.length === 0) return;
    const chess = chessRef.current;
    if (settings.mode === 'bot') {
      chess.undo();
      if (chess.turn() !== playerColor && chess.history().length > 0) {
        chess.undo();
      }
    } else {
      chess.undo();
    }
    const hist = chess.history({ verbose: true });
    const prev = hist[hist.length - 1];
    setFen(chess.fen());
    setSanMoves(hist.map((m) => m.san));
    setLastMove(prev ? { from: prev.from, to: prev.to } : null);
    setHintMove(null);
  };

  const handleShowHint = () => {
    if (gameResult || botThinking) return;
    const best = findBestMove(chessRef.current.fen(), 'intermediate');
    if (best) {
      setHintMove({ from: best.from, to: best.to });
    }
  };

  const handleCopyCurrentPgn = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(chessRef.current.pgn())
      .then(() => {
        setPgnCopied(true);
        window.setTimeout(() => setPgnCopied(false), 1800);
      })
      .catch(() => {});
  };

  const material = useMemo(() => computeMaterialDiff(chessRef.current), [fen]);
  const currentOpening = useMemo(() => detectOpening(sanMoves), [sanMoves]);
  const currentTurn = chessRef.current.turn() as Color;

  const topColor: Color = boardOrientation === 'w' ? 'b' : 'w';
  const bottomColor: Color = boardOrientation;

  const renderPlayerBar = (side: Color) => {
    const isTop = side === topColor;
    const isBotSide = settings.mode === 'bot' && side !== playerColor;
    const label = isBotSide
      ? `${activeBot.name} bot`
      : settings.mode === 'local'
        ? side === 'w'
          ? 'Oqlar'
          : 'Qoralar'
        : telegramUser.firstName;
    const rating = isBotSide ? activeBot.rating : stats.rating;
    const clockMs = side === 'w' ? whiteTimeMs : blackTimeMs;
    const isActiveTurn = currentTurn === side && !gameResult;
    const capturedList = side === 'w' ? material.whiteCaptured : material.blackCaptured;
    const lead = side === 'w' ? material.advantage : -material.advantage;

    return (
      <div
        className={`flex items-center justify-between gap-3 py-2 ${
          isTop ? 'mb-1.5' : 'mt-1.5'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#e5e9e6] dark:bg-[#222c27] flex items-center justify-center shrink-0">
            <ChessPiece type="k" color={side} className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#17201b] dark:text-[#eceee9] truncate">
              <span className="truncate">{label}</span>
              <span className="text-xs font-normal font-mono-tabular text-[#5f6b64] dark:text-[#96a39b]">
                {rating}
              </span>
              {isBotSide && botThinking && (
                <span className="text-xs font-normal text-[#b5811c] dark:text-[#e5b857]">
                  o‘ylamoqda...
                </span>
              )}
            </div>
            <div className="flex items-center gap-0.5 min-h-[16px]">
              {capturedList.slice(0, 10).map((p, idx) => (
                <ChessPiece
                  key={`${p}-${idx}`}
                  type={p}
                  color={side === 'w' ? 'b' : 'w'}
                  className="w-3.5 h-3.5 opacity-85"
                />
              ))}
              {lead > 0 && (
                <span className="ml-1 text-[11px] font-mono-tabular text-[#5f6b64] dark:text-[#9ca9a1]">
                  +{lead}
                </span>
              )}
            </div>
          </div>
        </div>

        {activeTimeControl.initialMs > 0 && (
          <div
            className={`px-3 py-1.5 rounded-lg font-mono-tabular text-sm font-semibold shrink-0 border ${
              isActiveTurn
                ? 'bg-[#17201b] text-white border-[#17201b] dark:bg-[#eceee9] dark:text-[#121715] dark:border-[#eceee9]'
                : 'bg-white text-[#4b5750] border-[#d6dcd8] dark:bg-[#19201d] dark:text-[#9aa79f] dark:border-[#2a342f]'
            }`}
          >
            {formatClock(clockMs)}
          </div>
        )}
      </div>
    );
  };

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'play', label: 'O‘yin', icon: Swords },
    { id: 'lessons', label: 'Darslar', icon: BookOpen },
    { id: 'puzzles', label: 'Masalalar', icon: Puzzle },
    { id: 'history', label: 'Tarix', icon: History },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f5f3] dark:bg-[#121715] text-[#17201b] dark:text-[#eceee9]">
      {/* Top Bar Contract: Brand — Nav Links — Primary Action */}
      <header className="sticky top-0 z-30 bg-[#f4f5f3]/92 dark:bg-[#121715]/92 backdrop-blur-md border-b border-[#dde2de] dark:border-[#222b27]">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="font-display text-xl font-bold tracking-tight text-[#17201b] dark:text-[#f2f4f0] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Chess.uz
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-[#17201b] dark:text-white border-[#d99b26]'
                      : 'text-[#5a665f] dark:text-[#98a39c] border-transparent hover:text-[#17201b] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-[#d0d6d2] dark:border-[#2f3a34] bg-white dark:bg-[#19201d] text-[#28332d] dark:text-[#dfe5e0] hover:bg-[#edf0ed] dark:hover:bg-[#232c28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Sozlamalar"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Sozlamalar</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-8">
        {activeTab === 'play' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,540px)_1fr] gap-6 lg:gap-8 items-start">
              {/* Board Column */}
              <div className="w-full max-w-[540px] mx-auto lg:mx-0">
                {renderPlayerBar(topColor)}
                <ChessBoard
                  fen={fen}
                  orientation={boardOrientation}
                  theme={boardTheme}
                  showCoords={settings.showCoords}
                  showLegalMoves={settings.showLegalMoves}
                  interactive={!gameResult && !botThinking}
                  allowedColor={settings.mode === 'bot' ? playerColor : 'both'}
                  lastMove={lastMove}
                  hintMove={hintMove}
                  onMove={handlePlayerMove}
                />
                {renderPlayerBar(bottomColor)}

                {/* Quick Actions Under Board */}
                <div className="flex items-center justify-between gap-2 mt-2 pt-3 border-t border-[#dde2de] dark:border-[#252e2a]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={sanMoves.length === 0 || Boolean(gameResult) || botThinking}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#303a35] bg-white dark:bg-[#19201d] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Orqaga
                    </button>
                    <button
                      type="button"
                      onClick={handleShowHint}
                      disabled={Boolean(gameResult) || botThinking}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#303a35] bg-white dark:bg-[#19201d] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-[#d99b26]" />
                      Maslahat
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoardOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#303a35] bg-white dark:bg-[#19201d] cursor-pointer whitespace-nowrap"
                      aria-label="Taxtani aylantirish"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Aylantirish</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!gameResult && sanMoves.length > 0 && (
                      <button
                        type="button"
                        onClick={() => finalizeGame(currentTurn === 'w' ? 'b' : 'w', 'Taslim bo‘lish')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#e3bcbc] dark:border-[#513131] text-[#a62626] dark:text-[#f87171] bg-white dark:bg-[#19201d] cursor-pointer whitespace-nowrap"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Taslim
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#d99b26] text-[#141917] hover:bg-[#c88d1f] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Yangi
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Control & Moves Column */}
              <div className="flex flex-col gap-5">
                {/* Summary Stats Strip */}
                <div className="grid grid-cols-3 gap-3 bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-4">
                  <div>
                    <div className="text-xs text-[#5f6b64] dark:text-[#96a39b]">Reyting</div>
                    <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-[#17201b] dark:text-[#f0f2ee]">
                      {stats.rating}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lessons')}
                    className="text-left group cursor-pointer"
                  >
                    <div className="text-xs text-[#5f6b64] dark:text-[#96a39b] group-hover:text-[#729452]">
                      Darslar
                    </div>
                    <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-[#17201b] dark:text-[#f0f2ee]">
                      {stats.completedLessonIds.length}/{CHESS_LESSONS.length}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('puzzles')}
                    className="text-left group cursor-pointer"
                  >
                    <div className="text-xs text-[#5f6b64] dark:text-[#96a39b] group-hover:text-[#729452]">
                      Masalalar
                    </div>
                    <div className="mt-0.5 text-xl font-semibold font-mono-tabular text-[#17201b] dark:text-[#f0f2ee]">
                      {stats.solvedPuzzleIds.length}/{TACTICAL_PUZZLES.length}
                    </div>
                  </button>
                </div>

                {/* Game Setup Panel */}
                <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-5 flex flex-col gap-4">
                  <div>
                    <div className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c] mb-2">
                      O‘yin rejimi
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#eff2ef] dark:bg-[#222b27]">
                      {(
                        [
                          { id: 'bot', label: 'Botga qarshi' },
                          { id: 'local', label: 'Ikki kishi' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => startNewGame({ mode: m.id })}
                          className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            settings.mode === m.id
                              ? 'bg-white dark:bg-[#141917] text-[#17201b] dark:text-white shadow-sm'
                              : 'text-[#5a665f] dark:text-[#98a39c]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.mode === 'bot' && (
                    <div>
                      <div className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c] mb-2">
                        Bot darajasi
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {BOT_LEVELS.map((lvl) => (
                          <button
                            key={lvl.id}
                            type="button"
                            onClick={() => startNewGame({ botLevel: lvl.id })}
                            className={`px-3 py-2 text-left rounded-lg border transition-colors cursor-pointer ${
                              settings.botLevel === lvl.id
                                ? 'border-[#d99b26] bg-[#fdf8eb] dark:bg-[#2a2417] text-[#17201b] dark:text-[#f8ecd0]'
                                : 'border-[#dde2de] dark:border-[#2c3631] hover:bg-[#f4f6f4] dark:hover:bg-[#202925]'
                            }`}
                          >
                            <div className="text-xs font-semibold">{lvl.name}</div>
                            <div className="text-[11px] font-mono-tabular text-[#616e66] dark:text-[#9aa79f]">
                              {lvl.rating}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c] mb-2">
                        Vaqt nazorati
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {TIME_CONTROLS.map((tc) => (
                          <button
                            key={tc.id}
                            type="button"
                            onClick={() => startNewGame({ timeControlId: tc.id })}
                            className={`py-1.5 px-2 text-xs font-mono-tabular font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                              settings.timeControlId === tc.id
                                ? 'border-[#17201b] bg-[#17201b] text-white dark:border-[#eceee9] dark:bg-[#eceee9] dark:text-[#121715]'
                                : 'border-[#dde2de] dark:border-[#2c3631] text-[#3d4942] dark:text-[#c5cec8]'
                            }`}
                          >
                            {tc.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {settings.mode === 'bot' && (
                      <div>
                        <div className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c] mb-2">
                          Rang tanlash
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'w', label: 'Oq' },
                              { id: 'b', label: 'Qora' },
                              { id: 'random', label: 'Auto' },
                            ] as const
                          ).map((side) => (
                            <button
                              key={side.id}
                              type="button"
                              onClick={() => startNewGame({ sideChoice: side.id })}
                              className={`py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                                settings.sideChoice === side.id
                                  ? 'border-[#17201b] bg-[#17201b] text-white dark:border-[#eceee9] dark:bg-[#eceee9] dark:text-[#121715]'
                                  : 'border-[#dde2de] dark:border-[#2c3631] text-[#3d4942] dark:text-[#c5cec8]'
                              }`}
                            >
                              {side.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Opening & Moves List */}
                <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e9edea] dark:border-[#252e2a]">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#17201b] dark:text-[#eceee9]">
                        Yurishlar tarixi
                      </div>
                      {currentOpening && (
                        <div className="text-xs text-[#5d6a62] dark:text-[#99a69e] truncate mt-0.5">
                          {currentOpening}
                        </div>
                      )}
                    </div>
                    {sanMoves.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCopyCurrentPgn}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#526058] dark:text-[#a2ada6] hover:text-[#17201b] dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {pgnCopied ? <Check className="w-3.5 h-3.5 text-[#4c7c34]" /> : <Copy className="w-3.5 h-3.5" />}
                        {pgnCopied ? 'Nusxalandi' : 'PGN'}
                      </button>
                    )}
                  </div>

                  {sanMoves.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#68756d] dark:text-[#8c9991]">
                      Boshlash uchun taxtadagi figurani tanlang.
                    </p>
                  ) : (
                    <div className="mt-3 max-h-48 overflow-y-auto move-scroll">
                      <div className="grid grid-cols-[2.2rem_1fr_1fr] gap-y-1 text-sm font-mono-tabular">
                        {Array.from({ length: Math.ceil(sanMoves.length / 2) }).map((_, pairIdx) => (
                          <React.Fragment key={pairIdx}>
                            <span className="text-[#78847d] dark:text-[#7a877f]">{pairIdx + 1}.</span>
                            <span className="text-[#17201b] dark:text-[#eceee9]">{sanMoves[pairIdx * 2]}</span>
                            <span className="text-[#17201b] dark:text-[#eceee9]">
                              {sanMoves[pairIdx * 2 + 1] ?? ''}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick promo link to 20 lessons */}
                <button
                  type="button"
                  onClick={() => setActiveTab('lessons')}
                  className="text-left p-4 rounded-xl bg-[#eef3eb] dark:bg-[#1c261b] border border-[#cad9c2] dark:border-[#2e402c] hover:border-[#729452] transition-colors cursor-pointer flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#233d1b] dark:text-[#cbe3bd]">
                      {CHESS_LESSONS.length} ta amaliy shaxmat darsi
                    </div>
                    <div className="text-xs text-[#49643f] dark:text-[#98b88a] mt-0.5">
                      Asoslar, rokirovka, en passant, taktik zarbalar va klassik matlar
                    </div>
                  </div>
                  <BookOpen className="w-5 h-5 text-[#4c7c34] dark:text-[#86c164] shrink-0" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'lessons' && (
          <LessonsView
            theme={boardTheme}
            showCoords={settings.showCoords}
            showLegalMoves={settings.showLegalMoves}
            soundEnabled={settings.soundEnabled}
            completedLessonIds={stats.completedLessonIds}
            onCompleteLesson={(lessonId) => {
              setStats((prev) =>
                prev.completedLessonIds.includes(lessonId)
                  ? prev
                  : { ...prev, completedLessonIds: [...prev.completedLessonIds, lessonId] }
              );
            }}
          />
        )}

        {activeTab === 'puzzles' && (
          <PuzzlesView
            theme={boardTheme}
            showCoords={settings.showCoords}
            showLegalMoves={settings.showLegalMoves}
            soundEnabled={settings.soundEnabled}
            solvedPuzzleIds={stats.solvedPuzzleIds}
            onSolvePuzzle={(puzzleId) => {
              setStats((prev) =>
                prev.solvedPuzzleIds.includes(puzzleId)
                  ? prev
                  : { ...prev, solvedPuzzleIds: [...prev.solvedPuzzleIds, puzzleId] }
              );
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            games={history}
            theme={boardTheme}
            showCoords={settings.showCoords}
            onClearHistory={() => setHistory([])}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#f4f5f3]/95 dark:bg-[#121715]/95 backdrop-blur-md border-t border-[#dde2de] dark:border-[#222b27] pb-safe"
        aria-label="Asosiy menyu"
      >
        <div className="grid grid-cols-4 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                  isActive
                    ? 'text-[#b57f1b] dark:text-[#e5b34f]'
                    : 'text-[#5f6b64] dark:text-[#8f9c94]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Game Result Modal */}
      {gameResult && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2c3631] rounded-2xl p-6 shadow-2xl animate-modal-in text-center">
            <h2 className="font-display text-2xl font-semibold text-[#17201b] dark:text-[#f0f2ee]">
              {gameResult.title}
            </h2>
            <p className="mt-1.5 text-sm text-[#58655e] dark:text-[#a1aca5]">
              {gameResult.subtitle}
            </p>

            {gameResult.ratingDelta !== null && (
              <div className="mt-4 py-3 px-4 rounded-xl bg-[#f3f5f3] dark:bg-[#222b27] text-sm font-mono-tabular">
                Reyting:{' '}
                <strong className="text-[#17201b] dark:text-white">{stats.rating}</strong>{' '}
                <span
                  className={
                    gameResult.ratingDelta >= 0
                      ? 'text-[#3c7324] dark:text-[#86c164]'
                      : 'text-[#b91c1c] dark:text-[#f87171]'
                  }
                >
                  ({gameResult.ratingDelta >= 0 ? '+' : ''}
                  {gameResult.ratingDelta})
                </span>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => startNewGame()}
                className="w-full py-2.5 text-sm font-semibold rounded-xl bg-[#d99b26] text-[#141917] hover:bg-[#c88d1f] transition-colors cursor-pointer"
              >
                Qayta o‘ynash
              </button>
              <button
                type="button"
                onClick={() => setGameResult(null)}
                className="w-full py-2 text-sm font-medium text-[#526058] dark:text-[#a2ada6] hover:text-[#17201b] dark:hover:text-white cursor-pointer"
              >
                Taxtani ko‘rish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sozlamalar"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2c3631] rounded-2xl p-6 shadow-2xl animate-modal-in">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl font-semibold text-[#17201b] dark:text-[#f0f2ee]">
                Sozlamalar
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-lg text-[#5e6a63] dark:text-[#98a39c] hover:bg-[#eff2ef] dark:hover:bg-[#232c28] cursor-pointer"
                aria-label="Yopish"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-5">
              {/* Board Themes */}
              <div>
                <div className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c] mb-2">
                  Taxta dizayni
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                    const t = BOARD_THEMES[id];
                    const active = settings.boardTheme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateSettings({ boardTheme: id })}
                        className={`p-2 rounded-xl border text-center cursor-pointer ${
                          active
                            ? 'border-[#d99b26] bg-[#fdf8eb] dark:bg-[#2a2417]'
                            : 'border-[#dce1dd] dark:border-[#2c3631]'
                        }`}
                      >
                        <div className="grid grid-cols-2 w-10 h-10 mx-auto rounded overflow-hidden mb-1.5 border border-black/15">
                          <span style={{ backgroundColor: t.light }} />
                          <span style={{ backgroundColor: t.dark }} />
                          <span style={{ backgroundColor: t.dark }} />
                          <span style={{ backgroundColor: t.light }} />
                        </div>
                        <span className="text-xs font-medium">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div className="divide-y divide-[#e8ece9] dark:divide-[#26302b] border-t border-b border-[#e8ece9] dark:border-[#26302b]">
                <button
                  type="button"
                  onClick={() => updateSettings({ darkMode: !settings.darkMode })}
                  className="w-full py-3 flex items-center justify-between text-sm cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {settings.darkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    Ko‘rinish rejimi
                  </span>
                  <span className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c]">
                    {settings.darkMode ? 'Qorong‘i' : 'Yorug‘'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
                  className="w-full py-3 flex items-center justify-between text-sm cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    Ovoz effektlari
                  </span>
                  <span className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c]">
                    {settings.soundEnabled ? 'Yoqilgan' : 'O‘chirilgan'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ showCoords: !settings.showCoords })}
                  className="w-full py-3 flex items-center justify-between text-sm cursor-pointer"
                >
                  <span>Koordinatalarni ko‘rsatish (a-h, 1-8)</span>
                  <span className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c]">
                    {settings.showCoords ? 'Ha' : 'Yo‘q'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ showLegalMoves: !settings.showLegalMoves })}
                  className="w-full py-3 flex items-center justify-between text-sm cursor-pointer"
                >
                  <span>Mumkin yurishlarni belgilash</span>
                  <span className="text-xs font-medium text-[#5e6a63] dark:text-[#98a39c]">
                    {settings.showLegalMoves ? 'Ha' : 'Yo‘q'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
