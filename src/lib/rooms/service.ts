import crypto from "node:crypto";
import { Chess, type Move, type Square } from "chess.js";
import { chooseGreedyAiMove } from "./ai";
import { RoomError } from "./errors";
import type {
  GameResult,
  GameState,
  MoveRecord,
  PlayerColor,
  SubmitMoveInput
} from "./types";
import { chessColorToPlayerColor } from "./types";

const GAME_ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GAME_ID_LENGTH = 6;
const STARTING_FEN = new Chess().fen();

function generateGameId(): string {
  return Array.from({ length: GAME_ID_LENGTH }, () => {
    const index = crypto.randomInt(GAME_ID_ALPHABET.length);
    return GAME_ID_ALPHABET[index];
  }).join("");
}

function classifyGame(chess: Chess): Pick<GameState, "status" | "result" | "winner"> {
  if (!chess.isGameOver()) {
    return { status: "active" };
  }

  if (chess.isCheckmate()) {
    return {
      status: "over",
      result: "checkmate",
      winner: chess.turn() === "w" ? "black" : "white"
    };
  }

  if (chess.isStalemate()) {
    return { status: "over", result: "stalemate" };
  }

  if (chess.isThreefoldRepetition()) {
    return { status: "over", result: "threefold-repetition" };
  }

  if (chess.isInsufficientMaterial()) {
    return { status: "over", result: "insufficient-material" };
  }

  if (chess.isDrawByFiftyMoves()) {
    return { status: "over", result: "fifty-move" };
  }

  return { status: "over", result: "draw" satisfies GameResult };
}

function isPromotionMove(chess: Chess, from: Square, to: Square): boolean {
  return chess
    .moves({ square: from, verbose: true })
    .some((move) => move.to === to && move.isPromotion());
}

function toMoveRecord(move: Move, playedAt: number): MoveRecord {
  return {
    color: chessColorToPlayerColor(move.color),
    from: move.from,
    to: move.to,
    san: move.san,
    lan: move.lan,
    piece: move.piece,
    captured: move.captured,
    promotion: move.promotion,
    fen: move.after,
    playedAt
  };
}

function toGameState(
  id: string,
  chess: Chess,
  playerColor: PlayerColor,
  aiColor: PlayerColor,
  moves: MoveRecord[],
  state: Pick<GameState, "status" | "result" | "winner">
): GameState {
  return {
    id,
    aiColor,
    playerColor,
    fen: chess.fen(),
    turn: chessColorToPlayerColor(chess.turn()),
    status: state.status,
    result: state.result,
    winner: state.winner,
    moves,
    lastMove: moves.at(-1)
  };
}

export type SoloColorChoice = "white" | "black" | "random";

export type CreateSinglePlayerRoomOptions = {
  color?: SoloColorChoice;
};

function resolveSoloColor(choice: SoloColorChoice | undefined): PlayerColor {
  if (choice === "black") {
    return "black";
  }

  if (choice === "random") {
    return crypto.randomInt(2) === 0 ? "white" : "black";
  }

  return "white";
}

export function createSinglePlayerRoom(
  options: CreateSinglePlayerRoomOptions = {}
): { color: PlayerColor; game: GameState } {
  const playerColor = resolveSoloColor(options.color);
  const aiColor: PlayerColor = playerColor === "white" ? "black" : "white";

  const id = generateGameId();
  const chess = new Chess(STARTING_FEN);
  const moves: MoveRecord[] = [];

  // When the player picks black, the AI plays white and must make the opening
  // move so the game arrives in the player's-turn state.
  if (aiColor === "white") {
    const aiMove = chooseGreedyAiMove(chess);
    if (aiMove) {
      const applied = chess.move({
        from: aiMove.from,
        to: aiMove.to,
        ...(aiMove.promotion ? { promotion: aiMove.promotion } : {})
      });
      moves.push(toMoveRecord(applied, Date.now()));
    }
  }

  return {
    color: playerColor,
    game: toGameState(id, chess, playerColor, aiColor, moves, classifyGame(chess))
  };
}

export function submitMove(input: SubmitMoveInput): GameState {
  let chess: Chess;
  try {
    chess = new Chess(input.fen);
  } catch {
    throw new RoomError(400, "invalid_state", "Malformed game state.");
  }

  if (classifyGame(chess).status === "over") {
    throw new RoomError(409, "game_over", "The game is already over.");
  }

  const expectedColor = chessColorToPlayerColor(chess.turn());
  if (input.playerColor !== expectedColor) {
    throw new RoomError(409, "wrong_turn", `It is ${expectedColor}'s turn.`);
  }

  const promotion =
    input.promotion ?? (isPromotionMove(chess, input.from, input.to) ? "q" : undefined);

  let move: Move;
  try {
    move = chess.move({
      from: input.from,
      to: input.to,
      ...(promotion ? { promotion } : {})
    });
  } catch {
    throw new RoomError(400, "illegal_move", "Illegal chess move.");
  }

  const moves: MoveRecord[] = [...input.moves, toMoveRecord(move, Date.now())];
  let gameState = classifyGame(chess);

  // The AI replies in the same request so the client never has to poll.
  if (
    gameState.status === "active" &&
    chessColorToPlayerColor(chess.turn()) === input.aiColor
  ) {
    const aiMove = chooseGreedyAiMove(chess);

    if (aiMove) {
      const applied = chess.move({
        from: aiMove.from,
        to: aiMove.to,
        ...(aiMove.promotion ? { promotion: aiMove.promotion } : {})
      });
      moves.push(toMoveRecord(applied, Date.now()));
      gameState = classifyGame(chess);
    }
  }

  return toGameState(input.id, chess, input.playerColor, input.aiColor, moves, gameState);
}
