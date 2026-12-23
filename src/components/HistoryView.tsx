import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Check, Trash2 } from 'lucide-react';
import type { BoardTheme, SavedGame } from '../types/chess';
import { ChessBoard } from './ChessBoard';

interface HistoryViewProps {
  games: SavedGame[];
  theme: BoardTheme;
  showCoords: boolean;
  onClearHistory: () => void;
}

type ResultFilter = 'all' | 'win' | 'loss' | 'draw';

export const HistoryView: React.FC<HistoryViewProps> = ({
  games,
  theme,
  showCoords,
  onClearHistory,
}) => {
  const [filter, setFilter] = useState<ResultFilter>('all');
  const [replayGame, setReplayGame] = useState<SavedGame | null>(null);
  const [replayPly, setReplayPly] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return games;
    return games.filter((g) => g.result === filter);
  }, [games, filter]);

  const replayState = useMemo(() => {
    if (!replayGame) return null;
    const chess = new Chess();
    let lastMove: { from: string; to: string } | null = null;
    for (let i = 0; i < replayPly && i < replayGame.sanMoves.length; i++) {
      try {
        const m = chess.move(replayGame.sanMoves[i]);
        if (m) lastMove = { from: m.from, to: m.to };
      } catch {
        break;
      }
    }
    return { fen: chess.fen(), lastMove };
  }, [replayGame, replayPly]);

  const copyPgn = (game: SavedGame) => {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(game.pgn)
      .then(() => {
        setCopiedId(game.id);
        window.setTimeout(() => setCopiedId(null), 1800);
      })
      .catch(() => {});
  };

  if (replayGame && replayState) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <button
          type="button"
          onClick={() => setReplayGame(null)}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4a5650] dark:text-[#b2bcb6] hover:text-[#17201b] dark:hover:text-white mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Tarixga qaytish
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,500px)_1fr] gap-6 items-start">
          <div className="w-full max-w-[500px] mx-auto lg:mx-0">
            <ChessBoard
              fen={replayState.fen}
              orientation={replayGame.playerColor}
              theme={theme}
              showCoords={showCoords}
              showLegalMoves={false}
              interactive={false}
              lastMove={replayState.lastMove}
              onMove={() => {}}
            />
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => setReplayPly(0)}
                disabled={replayPly === 0}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] disabled:opacity-40 cursor-pointer"
              >
                Boshi
              </button>
              <button
                type="button"
                onClick={() => setReplayPly((p) => Math.max(0, p - 1))}
                disabled={replayPly === 0}
                className="p-2 rounded-lg border border-[#d0d6d2] dark:border-[#34403a] disabled:opacity-40 cursor-pointer"
                aria-label="Oldingi yurish"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-mono-tabular text-[#4a5650] dark:text-[#b2bcb6]">
                {replayPly} / {replayGame.sanMoves.length}
              </span>
              <button
                type="button"
                onClick={() => setReplayPly((p) => Math.min(replayGame.sanMoves.length, p + 1))}
                disabled={replayPly >= replayGame.sanMoves.length}
                className="p-2 rounded-lg border border-[#d0d6d2] dark:border-[#34403a] disabled:opacity-40 cursor-pointer"
                aria-label="Keyingi yurish"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setReplayPly(replayGame.sanMoves.length)}
                disabled={replayPly >= replayGame.sanMoves.length}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] disabled:opacity-40 cursor-pointer"
              >
                Oxiri
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-5">
            <div className="text-xs text-[#5e6a63] dark:text-[#98a39c] mb-1">
              {replayGame.date} · {replayGame.timeControlLabel}
            </div>
            <h2 className="text-xl font-semibold text-[#17201b] dark:text-[#f0f2ee]">
              {replayGame.opponentName} — {replayGame.resultText}
            </h2>
            <p className="text-sm text-[#4f5c55] dark:text-[#a6b1aa] mt-1">
              {replayGame.reason}
              {replayGame.opening ? ` · ${replayGame.opening}` : ''}
            </p>

            <div className="mt-4 max-h-64 overflow-y-auto move-scroll border-t border-[#e7ebe8] dark:border-[#252e2a] pt-3">
              <div className="grid grid-cols-[2.2rem_1fr_1fr] gap-y-1 text-sm font-mono-tabular">
                {Array.from({ length: Math.ceil(replayGame.sanMoves.length / 2) }).map((_, pairIdx) => {
                  const wIdx = pairIdx * 2;
                  const bIdx = pairIdx * 2 + 1;
                  return (
                    <React.Fragment key={pairIdx}>
                      <span className="text-[#78847d] dark:text-[#7e8b83]">{pairIdx + 1}.</span>
                      <button
                        type="button"
                        onClick={() => setReplayPly(wIdx + 1)}
                        className={`text-left px-1.5 py-0.5 rounded cursor-pointer ${
                          replayPly === wIdx + 1
                            ? 'bg-[#d99b26]/25 font-semibold text-[#17201b] dark:text-white'
                            : 'hover:bg-[#f1f4f1] dark:hover:bg-[#232c28]'
                        }`}
                      >
                        {replayGame.sanMoves[wIdx]}
                      </button>
                      {replayGame.sanMoves[bIdx] ? (
                        <button
                          type="button"
                          onClick={() => setReplayPly(bIdx + 1)}
                          className={`text-left px-1.5 py-0.5 rounded cursor-pointer ${
                            replayPly === bIdx + 1
                              ? 'bg-[#d99b26]/25 font-semibold text-[#17201b] dark:text-white'
                              : 'hover:bg-[#f1f4f1] dark:hover:bg-[#232c28]'
                          }`}
                        >
                          {replayGame.sanMoves[bIdx]}
                        </button>
                      ) : (
                        <span />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => copyPgn(replayGame)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] hover:bg-[#f2f4f2] dark:hover:bg-[#232c28] cursor-pointer"
            >
              {copiedId === replayGame.id ? <Check className="w-4 h-4 text-[#4c7c34]" /> : <Copy className="w-4 h-4" />}
              {copiedId === replayGame.id ? 'PGN nusxalandi' : 'PGN nusxalash'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#dde2de] dark:border-[#252e2a]">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#17201b] dark:text-[#f0f2ee]">
            Partiyalar tarixi
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#526058] dark:text-[#a2ada6]">
            Saqlangan o‘yinlarni ko‘rib chiqing va yurishma-yurish tahlil qiling.
          </p>
        </div>

        {games.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] text-[#5d6962] dark:text-[#a4afa8] hover:text-[#b91c1c] hover:border-[#e5a3a3] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Tarixni tozalash
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 py-5 overflow-x-auto">
        {(
          [
            { id: 'all', label: 'Hammasi' },
            { id: 'win', label: 'G‘alaba' },
            { id: 'loss', label: 'Mag‘lubiyat' },
            { id: 'draw', label: 'Durang' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              filter === item.id
                ? 'bg-[#17201b] text-white dark:bg-[#eceee9] dark:text-[#121715]'
                : 'text-[#4d5952] dark:text-[#a5b0a9] hover:bg-[#e8ece9] dark:hover:bg-[#1f2824]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl p-10 text-center">
          <p className="text-base font-medium text-[#17201b] dark:text-[#eceee9]">
            Hozircha saqlangan partiyalar yo‘q
          </p>
          <p className="mt-1.5 text-sm text-[#5b6760] dark:text-[#98a39c]">
            O‘yin bo‘limida botga yoki do‘stingizga qarshi partiya yakunlaganingizda bu yerda saqlanadi.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#19201d] border border-[#dce1dd] dark:border-[#2a332f] rounded-xl divide-y divide-[#eaeeeb] dark:divide-[#242d29] overflow-hidden">
          {filtered.map((game) => (
            <div
              key={game.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#f8f9f7] dark:hover:bg-[#1e2622] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5e6a63] dark:text-[#98a39c]">
                  <span>{game.date}</span>
                  <span aria-hidden="true">·</span>
                  <span>{game.timeControlLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{game.movesCount} yurish</span>
                  {game.opening && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{game.opening}</span>
                    </>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2.5">
                  <span className="text-base font-semibold text-[#17201b] dark:text-[#eceee9]">
                    {game.opponentName}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      game.result === 'win'
                        ? 'text-[#3c7324] dark:text-[#86c164]'
                        : game.result === 'loss'
                          ? 'text-[#b91c1c] dark:text-[#f87171]'
                          : 'text-[#6a766f] dark:text-[#9da8a1]'
                    }`}
                  >
                    {game.resultText}
                    {game.ratingDelta !== null &&
                      ` (${game.ratingDelta >= 0 ? '+' : ''}${game.ratingDelta})`}
                  </span>
                </div>
                <div className="text-xs text-[#5e6a63] dark:text-[#98a39c] mt-0.5">{game.reason}</div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyPgn(game)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#d0d6d2] dark:border-[#34403a] hover:bg-[#eff2ef] dark:hover:bg-[#25302b] cursor-pointer whitespace-nowrap"
                >
                  {copiedId === game.id ? 'Nusxalandi' : 'PGN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplayGame(game);
                    setReplayPly(game.sanMoves.length);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#17201b] text-white dark:bg-[#eceee9] dark:text-[#121715] hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  Ko‘rish
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
