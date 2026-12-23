import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowRight, CheckCircle2, Lightbulb, RotateCcw } from 'lucide-react';
import type { BoardTheme, HintMove, LastMove, PieceType, TacticalPuzzle } from '../types/chess';
import { TACTICAL_PUZZLES } from '../data/puzzles';
import { ChessBoard } from './ChessBoard';
import { playChessSound } from '../utils/sounds';
import { triggerHaptic } from '../utils/telegram';

interface PuzzlesViewProps {
  theme: BoardTheme;
  showCoords: boolean;
  showLegalMoves: boolean;
  soundEnabled: boolean;
  solvedPuzzleIds: string[];
  onSolvePuzzle: (puzzleId: string) => void;
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({
  theme,
  showCoords,
  showLegalMoves,
  soundEnabled,
  solvedPuzzleIds,
  onSolvePuzzle,
}) => {
  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const puzzle: TacticalPuzzle = TACTICAL_PUZZLES[puzzleIndex] ?? TACTICAL_PUZZLES[0];

  const [fen, setFen] = useState(puzzle.fen);
  const [stepIndex, setStepIndex] = useState(0);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [waitingReply, setWaitingReply] = useState(false);
  const timerRef = useRef<number | null>(null);

  const solvedSet = useMemo(() => new Set(solvedPuzzleIds), [solvedPuzzleIds]);

  const loadPuzzle = (index: number) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const target = TACTICAL_PUZZLES[index];
    if (!target) return;
    setPuzzleIndex(index);
    setFen(target.fen);
    setStepIndex(0);
    setLastMove(null);
    setShowHint(false);
    setStatus('playing');
    setWaitingReply(false);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const hintMove: HintMove | null = useMemo(() => {
    if (!showHint || status === 'solved') return null;
    const uci = puzzle.moves[stepIndex];
    if (!uci) return null;
    return { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  }, [showHint, puzzle, stepIndex, status]);

  const handleMove = (from: string, to: string, promotion?: PieceType) => {
    if (status === 'solved' || waitingReply) return;
    const expected = puzzle.moves[stepIndex];
    if (!expected) return;

    const attempt = `${from}${to}${promotion ?? ''}`;
    const isCorrect =
      attempt === expected || (!promotion && expected.length === 4 && `${from}${to}` === expected);

    if (!isCorrect) {
      setStatus('wrong');
      playChessSound('error', soundEnabled);
      triggerHaptic('error');
      return;
    }

    const chess = new Chess(fen);
    const move = chess.move({
      from,
      to,
      promotion: promotion ?? (expected.length > 4 ? (expected[4] as PieceType) : undefined),
    });
    if (!move) return;

    setFen(chess.fen());
    setLastMove({ from, to });
    setShowHint(false);
    playChessSound(move.san.includes('#') || move.san.includes('+') ? 'check' : move.captured ? 'capture' : 'move', soundEnabled);
    triggerHaptic('light');

    const nextIdx = stepIndex + 1;
    if (nextIdx >= puzzle.moves.length) {
      setStatus('solved');
      onSolvePuzzle(puzzle.id);
      playChessSound('win', soundEnabled);
      triggerHaptic('success');
      return;
    }

    setStatus('playing');
    setStepIndex(nextIdx);
    setWaitingReply(true);
    const replyUci = puzzle.moves[nextIdx];

    timerRef.current = window.setTimeout(() => {
      const replyChess = new Chess(chess.fen());
      const rf = replyUci.slice(0, 2);
      const rt = replyUci.slice(2, 4);
      const rp = replyUci.length > 4 ? (replyUci[4] as PieceType) : undefined;
      const reply = replyChess.move({ from: rf, to: rt, promotion: rp });
      if (reply) {
        setFen(replyChess.fen());
        setLastMove({ from: rf, to: rt });
        playChessSound(reply.captured ? 'capture' : 'move', soundEnabled);
      }
      setWaitingReply(false);
      const after = nextIdx + 1;
      if (after >= puzzle.moves.length) {
        setStatus('solved');
        onSolvePuzzle(puzzle.id);
        playChessSound('win', soundEnabled);
        triggerHaptic('success');
      } else {
        setStepIndex(after);
      }
    }, 520);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#dde2de] dark:border-[#252e2a] mb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#17201b] dark:text-[#f0f2ee]">
            Taktik masalalar
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#526058] dark:text-[#a2ada6]">
            Eng kuchli yurishni topib, taktik fikrlashni charxlang.
          </p>
        </div>
        <div className="text-sm text-[#4a5650] dark:text-[#b2bcb6] font-mono-tabular">
          Yechilgan: {solvedSet.size} / {TACTICAL_PUZZLES.length}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,520px)_1fr] gap-6 lg:gap-8 items-start">
        <div className="w-full max-w-[520px] mx-auto lg:mx-0">
          <ChessBoard
            fen={fen}
            orientation={puzzle.playerColor}
            theme={theme}
            showCoords={showCoords}
            showLegalMoves={showLegalMoves}
            interactive={status !== 'solved' && !waitingReply}
            allowedColor={puzzle.playerColor}
            lastMove={lastMove}
            hintMove={hintMove}
            onMove={handleMove}
          />
        </div>

        <div className="flex flex-col gap-5">
          {/* Active Puzzle Card */}
          <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-5 sm:p-6">
            <div className="flex items-center gap-2 text-xs text-[#5e6a63] dark:text-[#98a39c] mb-2">
              <span>{puzzle.theme}</span>
              <span aria-hidden="true">·</span>
              <span>{puzzle.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">Reyting {puzzle.rating}</span>
            </div>

            <h2 className="text-xl font-semibold text-[#17201b] dark:text-[#f0f2ee]">
              {puzzle.title}
            </h2>
            <p className="mt-1.5 text-sm text-[#4e5b54] dark:text-[#b2bcb6]">
              Navbat: <strong>{puzzle.playerColor === 'w' ? 'Oqlar' : 'Qoralar'}</strong> yuradi.
              {waitingReply ? ' Raqib javobi kutilmoqda...' : ''}
            </p>

            {status === 'wrong' && (
              <div className="mt-4 rounded-lg bg-[#fef2f2] dark:bg-[#2b1a1a] border border-[#f5c2c2] dark:border-[#5a2b2b] px-4 py-3 text-sm text-[#991b1b] dark:text-[#fca5a5]">
                Noto‘g‘ri yurish. Boshqa variantni sinab ko‘ring.
              </div>
            )}

            {status === 'solved' && (
              <div className="mt-4 rounded-lg bg-[#eef6e8] dark:bg-[#1c2b1b] border border-[#bdd9ad] dark:border-[#345430] px-4 py-3 text-sm text-[#2d5a1c] dark:text-[#9bd478] flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Topshiriq to‘g‘ri yechildi!
              </div>
            )}

            {showHint && status !== 'solved' && (
              <div className="mt-4 rounded-lg bg-[#fdf8eb] dark:bg-[#2a2417] border border-[#ead49a] dark:border-[#5a4a24] px-4 py-3 text-sm text-[#6b4f12] dark:text-[#f3d485]">
                {puzzle.hint}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 mt-5">
              {status !== 'solved' && (
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] text-[#28332d] dark:text-[#dfe5e0] hover:bg-[#f2f4f2] dark:hover:bg-[#232c28] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Lightbulb className="w-4 h-4 text-[#d99b26]" />
                  Maslahat
                </button>
              )}

              <button
                type="button"
                onClick={() => loadPuzzle(puzzleIndex)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] text-[#28332d] dark:text-[#dfe5e0] hover:bg-[#f2f4f2] dark:hover:bg-[#232c28] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Qayta
              </button>

              {status === 'solved' && puzzleIndex < TACTICAL_PUZZLES.length - 1 && (
                <button
                  type="button"
                  onClick={() => loadPuzzle(puzzleIndex + 1)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#d99b26] text-[#141917] hover:bg-[#c88d1f] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Keyingi masala
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Puzzle Selector List */}
          <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl divide-y divide-[#eaeeeb] dark:divide-[#242d29] overflow-hidden">
            {TACTICAL_PUZZLES.map((item, idx) => {
              const isSelected = idx === puzzleIndex;
              const isSolved = solvedSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => loadPuzzle(idx)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#f1f4f1] dark:bg-[#222b27]'
                      : 'hover:bg-[#f7f8f6] dark:hover:bg-[#1e2622]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#17201b] dark:text-[#eceee9] truncate">
                      {idx + 1}. {item.title}
                    </div>
                    <div className="text-xs text-[#5e6a63] dark:text-[#98a39c] truncate">
                      {item.theme} · {item.difficulty} · {item.rating}
                    </div>
                  </div>
                  {isSolved && (
                    <CheckCircle2 className="w-4 h-4 text-[#4c7c34] dark:text-[#86c164] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
