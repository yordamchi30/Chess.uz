import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb, RotateCcw } from 'lucide-react';
import type { BoardTheme, ChessLesson, HintMove, LastMove, LessonCategory, PieceType } from '../types/chess';
import { CHESS_LESSONS, LESSON_CATEGORIES } from '../data/lessons';
import { ChessBoard } from './ChessBoard';
import { playChessSound } from '../utils/sounds';
import { triggerHaptic } from '../utils/telegram';

interface LessonsViewProps {
  theme: BoardTheme;
  showCoords: boolean;
  showLegalMoves: boolean;
  soundEnabled: boolean;
  completedLessonIds: string[];
  onCompleteLesson: (lessonId: string) => void;
}

export const LessonsView: React.FC<LessonsViewProps> = ({
  theme,
  showCoords,
  showLegalMoves,
  soundEnabled,
  completedLessonIds,
  onCompleteLesson,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<LessonCategory | 'Hammasi'>('Hammasi');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  const [fen, setFen] = useState<string>('');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [waitingReply, setWaitingReply] = useState<boolean>(false);
  const replyTimerRef = useRef<number | null>(null);

  const completedSet = useMemo(() => new Set(completedLessonIds), [completedLessonIds]);

  const filteredLessons = useMemo(() => {
    if (selectedCategory === 'Hammasi') return CHESS_LESSONS;
    return CHESS_LESSONS.filter((l) => l.category === selectedCategory);
  }, [selectedCategory]);

  const activeLesson: ChessLesson | null = useMemo(
    () => CHESS_LESSONS.find((l) => l.id === activeLessonId) ?? null,
    [activeLessonId]
  );

  const startLesson = (lesson: ChessLesson) => {
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setActiveLessonId(lesson.id);
    setFen(lesson.fen);
    setStepIndex(0);
    setLastMove(null);
    setShowHint(false);
    setStatus('playing');
    setWaitingReply(false);
  };

  useEffect(() => {
    return () => {
      if (replyTimerRef.current) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  const hintMove: HintMove | null = useMemo(() => {
    if (!showHint || !activeLesson || status === 'solved') return null;
    const expected = activeLesson.moves[stepIndex];
    if (!expected) return null;
    return { from: expected.slice(0, 2), to: expected.slice(2, 4) };
  }, [showHint, activeLesson, stepIndex, status]);

  const handleMove = (from: string, to: string, promotion?: PieceType) => {
    if (!activeLesson || status === 'solved' || waitingReply) return;

    const expectedUci = activeLesson.moves[stepIndex];
    if (!expectedUci) return;

    const attemptUci = `${from}${to}${promotion ?? ''}`;
    const matches =
      attemptUci === expectedUci ||
      (!promotion && expectedUci.length === 4 && `${from}${to}` === expectedUci);

    if (!matches) {
      setStatus('wrong');
      playChessSound('error', soundEnabled);
      triggerHaptic('error');
      return;
    }

    const chess = new Chess(fen);
    const moved = chess.move({ from, to, promotion: promotion ?? (expectedUci.length > 4 ? (expectedUci[4] as PieceType) : undefined) });
    if (!moved) return;

    setFen(chess.fen());
    setLastMove({ from, to });
    setShowHint(false);

    if (moved.san.includes('#') || moved.san.includes('+')) {
      playChessSound('check', soundEnabled);
    } else if (moved.flags.includes('k') || moved.flags.includes('q')) {
      playChessSound('castle', soundEnabled);
    } else if (moved.captured) {
      playChessSound('capture', soundEnabled);
    } else {
      playChessSound('move', soundEnabled);
    }
    triggerHaptic('light');

    const nextIdx = stepIndex + 1;
    if (nextIdx >= activeLesson.moves.length) {
      setStatus('solved');
      onCompleteLesson(activeLesson.id);
      playChessSound('win', soundEnabled);
      triggerHaptic('success');
      return;
    }

    // Play automated opponent reply after a short pause
    setStatus('playing');
    setStepIndex(nextIdx);
    setWaitingReply(true);
    const replyUci = activeLesson.moves[nextIdx];

    replyTimerRef.current = window.setTimeout(() => {
      const replyChess = new Chess(chess.fen());
      const rFrom = replyUci.slice(0, 2);
      const rTo = replyUci.slice(2, 4);
      const rPromo = replyUci.length > 4 ? (replyUci[4] as PieceType) : undefined;
      const replyMove = replyChess.move({ from: rFrom, to: rTo, promotion: rPromo });

      if (replyMove) {
        setFen(replyChess.fen());
        setLastMove({ from: rFrom, to: rTo });
        playChessSound(replyMove.captured ? 'capture' : 'move', soundEnabled);
      }

      const afterReplyIdx = nextIdx + 1;
      setWaitingReply(false);
      if (afterReplyIdx >= activeLesson.moves.length) {
        setStatus('solved');
        onCompleteLesson(activeLesson.id);
        playChessSound('win', soundEnabled);
        triggerHaptic('success');
      } else {
        setStepIndex(afterReplyIdx);
      }
    }, 520);
  };

  const progressPercent = Math.round((completedSet.size / CHESS_LESSONS.length) * 100);

  if (activeLesson) {
    const activeIndex = CHESS_LESSONS.findIndex((l) => l.id === activeLesson.id);
    const prevLesson = activeIndex > 0 ? CHESS_LESSONS[activeIndex - 1] : null;
    const nextLesson = activeIndex < CHESS_LESSONS.length - 1 ? CHESS_LESSONS[activeIndex + 1] : null;
    const totalPlayerSteps = Math.ceil(activeLesson.moves.length / 2);
    const currentPlayerStep = Math.min(totalPlayerSteps, Math.floor(stepIndex / 2) + 1);

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        <div className="flex items-center justify-between gap-4 mb-5">
          <button
            type="button"
            onClick={() => setActiveLessonId(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4a5650] dark:text-[#b2bcb6] hover:text-[#17201b] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Barcha darslar
          </button>

          <div className="text-xs text-[#5e6a63] dark:text-[#98a39c] font-mono-tabular whitespace-nowrap shrink-0">
            Dars {activeLesson.order} / {CHESS_LESSONS.length}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,520px)_1fr] gap-6 lg:gap-8 items-start">
          {/* Board */}
          <div className="w-full max-w-[520px] mx-auto lg:mx-0">
            <ChessBoard
              fen={fen}
              orientation={activeLesson.playerColor}
              theme={theme}
              showCoords={showCoords}
              showLegalMoves={showLegalMoves}
              interactive={status !== 'solved' && !waitingReply}
              allowedColor={activeLesson.playerColor}
              lastMove={lastMove}
              hintMove={hintMove}
              highlightSquares={status === 'playing' && stepIndex === 0 ? activeLesson.highlightSquares : undefined}
              onMove={handleMove}
            />
          </div>

          {/* Instruction Panel */}
          <div className="flex flex-col gap-5 bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#5e6a63] dark:text-[#98a39c] mb-2">
                <span>{activeLesson.category}</span>
                <span aria-hidden="true">·</span>
                <span>{activeLesson.difficulty}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{activeLesson.durationMin} daqiqa</span>
                {completedSet.has(activeLesson.id) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#4c7c34] dark:text-[#86c164] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Bajarilgan
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#17201b] dark:text-[#f0f2ee] leading-tight">
                {String(activeLesson.order).padStart(2, '0')}. {activeLesson.title}
              </h1>
            </div>

            <p className="text-[15px] leading-relaxed text-[#39453e] dark:text-[#cfd5d0]">
              {activeLesson.instruction}
            </p>

            {totalPlayerSteps > 1 && status !== 'solved' && (
              <div className="text-xs text-[#5e6a63] dark:text-[#98a39c] font-mono-tabular">
                Bosqich: {currentPlayerStep} / {totalPlayerSteps}
                {waitingReply && ' · Raqib javob bermoqda...'}
              </div>
            )}

            {/* Dynamic Feedback */}
            {status === 'wrong' && (
              <div className="rounded-lg bg-[#fef2f2] dark:bg-[#2b1a1a] border border-[#f5c2c2] dark:border-[#5a2b2b] px-4 py-3 text-sm text-[#991b1b] dark:text-[#fca5a5]">
                Bu yurish maqsadga olib kelmaydi. Yana bir bor urinib ko‘ring yoki maslahatdan foydalaning.
              </div>
            )}

            {status === 'solved' && (
              <div className="rounded-lg bg-[#eef6e8] dark:bg-[#1c2b1b] border border-[#bdd9ad] dark:border-[#345430] px-4 py-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#2d5a1c] dark:text-[#9bd478] mb-1">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Dars muvaffaqiyatli bajarildi
                </div>
                <p className="text-sm text-[#315025] dark:text-[#c7e4b4] leading-relaxed">
                  {activeLesson.successNote}
                </p>
              </div>
            )}

            {showHint && status !== 'solved' && (
              <div className="rounded-lg bg-[#fdf8eb] dark:bg-[#2a2417] border border-[#ead49a] dark:border-[#5a4a24] px-4 py-3 text-sm text-[#6b4f12] dark:text-[#f3d485]">
                Maslahat: {activeLesson.hint}
              </div>
            )}

            {/* Controls */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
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
                onClick={() => startLesson(activeLesson)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] text-[#28332d] dark:text-[#dfe5e0] hover:bg-[#f2f4f2] dark:hover:bg-[#232c28] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Qayta boshlash
              </button>

              {status === 'solved' && nextLesson && (
                <button
                  type="button"
                  onClick={() => startLesson(nextLesson)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#d99b26] text-[#141917] hover:bg-[#c88d1f] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Keyingi dars
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Prev / Next lesson navigation */}
            <div className="flex items-center justify-between gap-4 pt-4 mt-1 border-t border-[#e5e9e6] dark:border-[#26302b] text-xs">
              {prevLesson ? (
                <button
                  type="button"
                  onClick={() => startLesson(prevLesson)}
                  className="inline-flex items-center gap-1.5 text-[#54615a] dark:text-[#9da8a1] hover:text-[#17201b] dark:hover:text-white transition-colors cursor-pointer truncate"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{prevLesson.order}. {prevLesson.title}</span>
                </button>
              ) : (
                <span />
              )}

              {nextLesson ? (
                <button
                  type="button"
                  onClick={() => startLesson(nextLesson)}
                  className="inline-flex items-center gap-1.5 text-[#54615a] dark:text-[#9da8a1] hover:text-[#17201b] dark:hover:text-white transition-colors cursor-pointer truncate"
                >
                  <span className="truncate">{nextLesson.order}. {nextLesson.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              ) : (
                <span />
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Header & Progress */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#dde2de] dark:border-[#252e2a]">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#17201b] dark:text-[#f0f2ee]">
            Shaxmat darslari
          </h1>
          <p className="mt-2 text-[15px] text-[#526058] dark:text-[#a2ada6] leading-relaxed">
            Boshlang‘ich yurishlardan tortib, maxsus qoidalar, taktik zarbalar va klassik matlargacha {CHESS_LESSONS.length} ta amaliy dars.
          </p>
        </div>

        <div className="min-w-[220px]">
          <div className="flex items-center justify-between text-xs text-[#4a5650] dark:text-[#b2bcb6] mb-1.5">
            <span>O‘zlashtirish</span>
            <span className="font-mono-tabular font-medium">
              {completedSet.size} / {CHESS_LESSONS.length} ({progressPercent}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#e3e7e4] dark:bg-[#242e2a] overflow-hidden">
            <div
              className="h-full bg-[#729452] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Category Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto py-5 no-scrollbar">
        {(['Hammasi', ...LESSON_CATEGORIES] as const).map((cat) => {
          const isActive = selectedCategory === cat;
          const count =
            cat === 'Hammasi'
              ? CHESS_LESSONS.length
              : CHESS_LESSONS.filter((l) => l.category === cat).length;

          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#17201b] text-white dark:bg-[#eceee9] dark:text-[#121715]'
                  : 'text-[#4d5952] dark:text-[#a5b0a9] hover:bg-[#e8ece9] dark:hover:bg-[#1f2824]'
              }`}
            >
              {cat} <span className="opacity-70 font-mono-tabular">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Lesson Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredLessons.map((lesson) => {
          const isDone = completedSet.has(lesson.id);
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => startLesson(lesson)}
              className="group text-left flex flex-col justify-between gap-4 p-5 rounded-xl bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#29322e] hover:border-[#729452] dark:hover:border-[#729452] transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#5e6a63] dark:text-[#98a39c] mb-2">
                  <span className="truncate">
                    {lesson.category} · {lesson.difficulty}
                  </span>
                  {isDone ? (
                    <span className="inline-flex items-center gap-1 text-[#4c7c34] dark:text-[#86c164] font-medium shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Tayyor
                    </span>
                  ) : (
                    <span className="font-mono-tabular shrink-0">
                      {lesson.durationMin} daq
                    </span>
                  )}
                </div>

                <h2 className="text-[17px] font-semibold text-[#17201b] dark:text-[#eceee9] group-hover:text-[#4e6d32] dark:group-hover:text-[#9ec976] transition-colors leading-snug">
                  {String(lesson.order).padStart(2, '0')}. {lesson.title}
                </h2>
                <p className="mt-1.5 text-sm text-[#57635c] dark:text-[#9faaa3] leading-relaxed">
                  {lesson.summary}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#edf0ed] dark:border-[#242c28] text-xs font-medium text-[#2c3831] dark:text-[#cbd3cd]">
                <span>{isDone ? 'Qayta mashq qilish' : 'Darsni boshlash'}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
