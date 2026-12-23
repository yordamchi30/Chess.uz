import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardTheme, Color, HintMove, LastMove, PieceType } from '../types/chess';
import { findKingSquare } from '../utils/engine';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  fen: string;
  orientation: Color;
  theme: BoardTheme;
  showCoords: boolean;
  showLegalMoves: boolean;
  interactive: boolean;
  allowedColor?: Color | 'both';
  lastMove?: LastMove | null;
  hintMove?: HintMove | null;
  highlightSquares?: string[];
  onMove: (from: string, to: string, promotion?: PieceType) => boolean | void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  theme,
  showCoords,
  showLegalMoves,
  interactive,
  allowedColor = 'both',
  lastMove = null,
  hintMove = null,
  highlightSquares = [],
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: Color } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const board = useMemo(() => chess.board(), [chess]);
  const turn = chess.turn() as Color;
  const checkSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    return findKingSquare(chess, turn);
  }, [chess, turn]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !interactive) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured || m.flags.includes('e')));
      }
    } catch {
      // Ignore invalid square
    }
    return map;
  }, [chess, selectedSquare, interactive]);

  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();

  const highlightSet = useMemo(() => new Set(highlightSquares), [highlightSquares]);

  const canSelectColor = (pieceColor: Color): boolean => {
    if (!interactive) return false;
    if (pieceColor !== turn) return false;
    if (allowedColor !== 'both' && pieceColor !== allowedColor) return false;
    return true;
  };

  const attemptMove = (from: string, to: string) => {
    const piece = chess.get(from as Square);
    if (!piece) {
      setSelectedSquare(null);
      return;
    }

    const moves = chess.moves({ square: from as Square, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) {
      // Maybe selecting another friendly piece
      const targetPiece = chess.get(to as Square);
      if (targetPiece && canSelectColor(targetPiece.color as Color)) {
        setSelectedSquare(to);
      } else {
        setSelectedSquare(null);
      }
      return;
    }

    if (matching.some((m) => Boolean(m.promotion))) {
      setPendingPromotion({ from, to, color: piece.color as Color });
      return;
    }

    setSelectedSquare(null);
    onMove(from, to);
  };

  const handleSquareClick = (sq: string) => {
    if (!interactive || pendingPromotion) return;

    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare && legalTargets.has(sq)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq as Square);
    if (piece && canSelectColor(piece.color as Color)) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePromotionSelect = (type: PieceType) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    setSelectedSquare(null);
    onMove(from, to, type);
  };

  const promotionPieces: { type: PieceType; label: string }[] = [
    { type: 'q', label: 'Farzin' },
    { type: 'r', label: 'Rux' },
    { type: 'b', label: 'Fil' },
    { type: 'n', label: 'Ot' },
  ];

  // Calculate SVG hint arrow coordinates in 0..800 board viewBox
  const arrowCoords = useMemo(() => {
    if (!hintMove) return null;
    const toCoord = (sq: string) => {
      const f = sq[0];
      const r = sq[1];
      const col = displayFiles.indexOf(f);
      const row = displayRanks.indexOf(r);
      if (col < 0 || row < 0) return null;
      return { x: col * 100 + 50, y: row * 100 + 50 };
    };
    const start = toCoord(hintMove.from);
    const end = toCoord(hintMove.to);
    if (!start || !end) return null;
    return { start, end };
  }, [hintMove, displayFiles, displayRanks]);

  return (
    <div
      className="relative w-full aspect-square select-none rounded-xl overflow-hidden shadow-md"
      style={{ border: `2px solid ${theme.border}` }}
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rowIdx) =>
          displayFiles.map((file, colIdx) => {
            const sq = `${file}${rank}`;
            const boardRow = 8 - Number(rank);
            const boardCol = FILES.indexOf(file);
            const piece = board[boardRow]?.[boardCol] ?? null;

            const isLight = (boardRow + boardCol) % 2 === 0;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isSelected = selectedSquare === sq;
            const isCheck = checkSquare === sq;
            const isLegal = legalTargets.has(sq);
            const isCapture = legalTargets.get(sq) === true;
            const isHintSq = hintMove && (hintMove.from === sq || hintMove.to === sq);
            const isLessonTarget = !hintMove && highlightSet.has(sq);

            const bgColor = isLast
              ? isLight
                ? theme.lastLight
                : theme.lastDark
              : isLight
                ? theme.light
                : theme.dark;

            const coordColor = isLight ? theme.coordLight : theme.coordDark;

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'oq' : 'qora'} ${piece.type}` : ''}`}
                className="relative flex items-center justify-center w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d99b26] cursor-pointer"
                style={{ backgroundColor: bgColor }}
              >
                {isSelected && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: 'rgba(217, 155, 38, 0.42)' }}
                  />
                )}

                {isHintSq && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      boxShadow: 'inset 0 0 0 3px rgba(217, 155, 38, 0.92)',
                      backgroundColor: 'rgba(217, 155, 38, 0.2)',
                    }}
                  />
                )}

                {isLessonTarget && !isSelected && !isLast && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      boxShadow: 'inset 0 0 0 2px rgba(217, 155, 38, 0.55)',
                    }}
                  />
                )}

                {isCheck && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(220,38,38,0.88) 0%, rgba(220,38,38,0.48) 52%, rgba(220,38,38,0) 80%)',
                    }}
                  />
                )}

                {piece && (
                  <ChessPiece
                    type={piece.type as PieceType}
                    color={piece.color as Color}
                    className="relative z-10 w-[86%] h-[86%] transition-transform duration-150"
                  />
                )}

                {showLegalMoves && isLegal && !isCapture && (
                  <span
                    className="absolute z-20 w-[26%] h-[26%] rounded-full pointer-events-none"
                    style={{ backgroundColor: 'rgba(20, 25, 23, 0.26)' }}
                  />
                )}

                {showLegalMoves && isLegal && isCapture && (
                  <span
                    className="absolute z-20 inset-[6%] rounded-full pointer-events-none"
                    style={{ border: '4px solid rgba(20, 25, 23, 0.28)' }}
                  />
                )}

                {showCoords && colIdx === 0 && (
                  <span
                    className="absolute top-[3px] left-[4px] text-[10px] sm:text-[11px] font-semibold leading-none pointer-events-none z-10 font-mono-tabular"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}

                {showCoords && rowIdx === 7 && (
                  <span
                    className="absolute bottom-[2px] right-[4px] text-[10px] sm:text-[11px] font-semibold leading-none pointer-events-none z-10 font-mono-tabular"
                    style={{ color: coordColor }}
                  >
                    {file}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Hint arrow overlay */}
      {arrowCoords && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-30"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="chess-hint-arrow"
              markerWidth="4"
              markerHeight="4"
              refX="2.5"
              refY="2"
              orient="auto"
            >
              <path d="M0,0 L4,2 L0,4 Z" fill="#d99b26" />
            </marker>
          </defs>
          <line
            x1={arrowCoords.start.x}
            y1={arrowCoords.start.y}
            x2={arrowCoords.end.x}
            y2={arrowCoords.end.y}
            stroke="#d99b26"
            strokeWidth="16"
            strokeLinecap="round"
            strokeOpacity="0.88"
            markerEnd="url(#chess-hint-arrow)"
          />
        </svg>
      )}

      {/* Promotion Picker Overlay */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-40 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Piyoda aylantirish"
        >
          <div className="bg-white dark:bg-[#1b221f] border border-[#d6dbd7] dark:border-[#2c3631] rounded-xl p-4 shadow-xl animate-modal-in">
            <p className="text-sm font-semibold text-[#17201b] dark:text-[#eceee9] text-center mb-3">
              Figurani tanlang
            </p>
            <div className="grid grid-cols-4 gap-2">
              {promotionPieces.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handlePromotionSelect(item.type)}
                  className="flex flex-col items-center gap-1 p-2 rounded-lg bg-[#f0f2ef] dark:bg-[#232c28] hover:bg-[#e3e7e1] dark:hover:bg-[#2c3832] transition-colors cursor-pointer"
                >
                  <ChessPiece type={item.type} color={pendingPromotion.color} className="w-11 h-11" />
                  <span className="text-xs font-medium text-[#3c4640] dark:text-[#cdd4cf]">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full py-1.5 text-xs font-medium text-[#5c6861] dark:text-[#98a39c] hover:text-[#17201b] dark:hover:text-white transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
