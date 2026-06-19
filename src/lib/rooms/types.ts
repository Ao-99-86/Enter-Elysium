import type { Color, PieceSymbol, Square } from "chess.js";

export type PlayerColor = "white" | "black";
export type RoomStatus = "active" | "over";
export type GameResult =
  | "checkmate"
  | "stalemate"
  | "threefold-repetition"
  | "insufficient-material"
  | "fifty-move"
  | "draw";

export type MoveRecord = {
  color: PlayerColor;
  from: Square;
  to: Square;
  san: string;
  lan: string;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fen: string;
  playedAt: number;
};

// The full client-held game state and the wire shape returned by the room APIs.
// Solo games are single-client, so the client persists this in localStorage and
// sends { id, fen, playerColor, aiColor, moves } back with each move. The server
// stays authoritative for move legality and result classification but keeps no
// state of its own — `id` is a client-owned identifier used only for deterministic
// scene effects and animation keys.
export type GameState = {
  id: string;
  aiColor: PlayerColor;
  playerColor: PlayerColor;
  fen: string;
  turn: PlayerColor;
  status: RoomStatus;
  result?: GameResult;
  winner?: PlayerColor;
  moves: MoveRecord[];
  lastMove?: MoveRecord;
};

export type SubmitMoveInput = {
  id: string;
  from: Square;
  to: Square;
  promotion?: Extract<PieceSymbol, "q" | "r" | "b" | "n">;
  fen: string;
  playerColor: PlayerColor;
  aiColor: PlayerColor;
  moves: MoveRecord[];
};

export function chessColorToPlayerColor(color: Color): PlayerColor {
  return color === "w" ? "white" : "black";
}

export function playerColorToChessColor(color: PlayerColor): Color {
  return color === "white" ? "w" : "b";
}
