import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { BotLevel, Color } from '../types/chess';
import { BOT_LEVELS } from '../types/chess';

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PST: Record<PieceSymbol, number[][]> = {
  p: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 27, 27, 10, 5, 5],
    [0, 0, 0, 24, 24, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  n: [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 12, 16, 16, 12, 0, -30],
    [-30, 5, 16, 22, 22, 16, 5, -30],
    [-30, 0, 16, 22, 22, 16, 0, -30],
    [-30, 5, 12, 16, 16, 12, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50],
  ],
  b: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 8, 12, 12, 8, 0, -10],
    [-10, 6, 8, 12, 12, 8, 6, -10],
    [-10, 0, 12, 12, 12, 12, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 6, 0, 0, 0, 0, 6, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  r: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [6, 12, 12, 12, 12, 12, 12, 6],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 0, 6, 6, 0, 0, 0],
  ],
  q: [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20],
  ],
  k: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 32, 10, 0, 0, 10, 32, 20],
  ],
};

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    // Side to move is checkmated
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    const row = board[r];
    for (let c = 0; c < 8; c++) {
      const piece = row[c];
      if (!piece) continue;
      const base = PIECE_VALUE[piece.type];
      const tableRow = piece.color === 'w' ? r : 7 - r;
      const positional = PST[piece.type][tableRow][c];
      if (piece.color === 'w') {
        score += base + positional;
      } else {
        score -= base + positional;
      }
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA = moveScore(a);
    const scoreB = moveScore(b);
    return scoreB - scoreA;
  });
}

function moveScore(m: Move): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece];
  }
  if (m.promotion) {
    s += PIECE_VALUE[m.promotion];
  }
  if (m.san.includes('+')) s += 45;
  if (m.san.includes('#')) s += 10000;
  if (m.flags.includes('k') || m.flags.includes('q')) s += 35;
  return s;
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizingWhite) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function findBestMove(fen: string, level: BotLevel): Move | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const config = BOT_LEVELS.find((l) => l.id === level) ?? BOT_LEVELS[1];
  const isWhite = chess.turn() === 'w';

  let bestScore = isWhite ? -Infinity : Infinity;
  let candidates: { move: Move; score: number }[] = [];

  for (const move of moves) {
    chess.move(move);
    let score = minimax(chess, config.depth - 1, -Infinity, Infinity, !isWhite);
    chess.undo();

    // Add gentle human-like randomness scaled by difficulty
    if (config.randomness > 0) {
      score += (Math.random() - 0.5) * config.randomness;
    }

    candidates.push({ move, score });
    if (isWhite ? score > bestScore : score < bestScore) {
      bestScore = score;
    }
  }

  candidates.sort((a, b) => (isWhite ? b.score - a.score : a.score - b.score));

  // If checkmate is found, always play it immediately
  const top = candidates[0];
  return top ? top.move : moves[0];
}

export function computeMaterialDiff(chess: Chess): {
  whiteCaptured: PieceSymbol[];
  blackCaptured: PieceSymbol[];
  advantage: number; // positive means white leads
} {
  const initial: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const whiteCount: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const blackCount: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  const matValue: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  const board = chess.board();
  let whiteSum = 0;
  let blackSum = 0;
  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') {
        whiteCount[cell.type]++;
        whiteSum += matValue[cell.type];
      } else {
        blackCount[cell.type]++;
        blackSum += matValue[cell.type];
      }
    }
  }

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const whiteCaptured: PieceSymbol[] = [];
  const blackCaptured: PieceSymbol[] = [];

  for (const p of order) {
    const missingBlack = Math.max(0, initial[p] - blackCount[p]);
    const missingWhite = Math.max(0, initial[p] - whiteCount[p]);
    for (let i = 0; i < missingBlack; i++) whiteCaptured.push(p);
    for (let i = 0; i < missingWhite; i++) blackCaptured.push(p);
  }

  return {
    whiteCaptured,
    blackCaptured,
    advantage: whiteSum - blackSum,
  };
}

export function findKingSquare(chess: Chess, color: Color): string | null {
  const board = chess.board();
  const files = 'abcdefgh';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === 'k' && piece.color === color) {
        return `${files[c]}${8 - r}`;
      }
    }
  }
  return null;
}
