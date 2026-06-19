import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { chooseGreedyAiMove } from "./ai";
import { createSinglePlayerRoom, submitMove } from "./service";
import type { PlayerColor } from "./types";

const STARTING_FEN = new Chess().fen();

function opposite(color: PlayerColor): PlayerColor {
  return color === "white" ? "black" : "white";
}

function caughtError(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return null;
}

describe("rooms service", () => {
  it("creates an active solo game against black AI", () => {
    const created = createSinglePlayerRoom();

    expect(created.color).toBe("white");
    expect(created.game.aiColor).toBe("black");
    expect(created.game.status).toBe("active");
    expect(created.game.turn).toBe("white");
    expect(created.game.playerColor).toBe("white");
    expect(created.game.moves).toHaveLength(0);
    expect(created.game.id).toHaveLength(6);
  });

  it("creates a solo game where the player picks black and the AI opens", () => {
    const created = createSinglePlayerRoom({ color: "black" });

    expect(created.color).toBe("black");
    expect(created.game.aiColor).toBe("white");
    expect(created.game.turn).toBe("black");
    expect(created.game.moves).toHaveLength(1);
    expect(created.game.moves[0].color).toBe("white");
  });

  it("rolls a random solo color server-side", () => {
    const created = createSinglePlayerRoom({ color: "random" });

    expect(["white", "black"]).toContain(created.color);
    expect(created.game.aiColor).toBe(opposite(created.color));
  });

  it("defaults to white when no color is supplied", () => {
    const created = createSinglePlayerRoom();

    expect(created.color).toBe("white");
    expect(created.game.aiColor).toBe("black");
    expect(created.game.moves).toHaveLength(0);
  });

  it("plays an AI response after a solo human move", () => {
    const created = createSinglePlayerRoom();
    const game = submitMove({
      id: created.game.id,
      from: "e2",
      to: "e4",
      fen: created.game.fen,
      playerColor: created.game.playerColor,
      aiColor: created.game.aiColor,
      moves: created.game.moves
    });

    expect(game.turn).toBe("white");
    expect(game.moves).toHaveLength(2);
    expect(game.moves[0].color).toBe("white");
    expect(game.moves[1].color).toBe("black");
    expect(game.id).toBe(created.game.id);
  });

  it("chooses a valuable capture for the solo AI", () => {
    const game = submitMove({
      id: "AICAP1",
      from: "e2",
      to: "e3",
      fen: "k7/8/8/4b3/3Q4/8/4P3/7K w - - 0 1",
      playerColor: "white",
      aiColor: "black",
      moves: []
    });

    expect(game.moves).toHaveLength(2);
    expect(game.lastMove).toMatchObject({
      color: "black",
      from: "e5",
      to: "d4",
      captured: "q"
    });
  });

  it("chooses checkmate when the AI has one", () => {
    const chess = new Chess();
    chess.move("f3");
    chess.move("e5");
    chess.move("g4");

    const move = chooseGreedyAiMove(chess);

    expect(move?.san).toBe("Qh4#");
  });

  it("rejects wrong-turn moves", () => {
    const error = caughtError(() =>
      submitMove({
        id: "WRONG1",
        from: "e7",
        to: "e5",
        fen: STARTING_FEN,
        playerColor: "black",
        aiColor: "white",
        moves: []
      })
    );

    expect(error).toMatchObject({ status: 409, code: "wrong_turn" });
  });

  it("rejects illegal moves", () => {
    const error = caughtError(() =>
      submitMove({
        id: "ILLEGAL1",
        from: "e2",
        to: "e5",
        fen: STARTING_FEN,
        playerColor: "white",
        aiColor: "black",
        moves: []
      })
    );

    expect(error).toMatchObject({ status: 400, code: "illegal_move" });
  });

  it("rejects moves once the game is already over", () => {
    const error = caughtError(() =>
      submitMove({
        id: "OVER01",
        from: "e1",
        to: "e2",
        // Fool's mate has already been delivered; white is checkmated.
        fen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
        playerColor: "white",
        aiColor: "black",
        moves: []
      })
    );

    expect(error).toMatchObject({ status: 409, code: "game_over" });
  });

  it("rejects malformed game state", () => {
    const error = caughtError(() =>
      submitMove({
        id: "BAD01",
        from: "e2",
        to: "e4",
        fen: "not-a-fen",
        playerColor: "white",
        aiColor: "black",
        moves: []
      })
    );

    expect(error).toMatchObject({ status: 400, code: "invalid_state" });
  });

  it("detects checkmate from a human move", () => {
    const mate = submitMove({
      id: "MATE01",
      from: "d8",
      to: "h4",
      fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2",
      playerColor: "black",
      aiColor: "white",
      moves: []
    });

    expect(mate.status).toBe("over");
    expect(mate.result).toBe("checkmate");
    expect(mate.winner).toBe("black");
  });

  it("classifies a stalemate the human delivers", () => {
    const game = submitMove({
      id: "STALE1",
      from: "h6",
      to: "b6",
      fen: "k7/8/K6Q/8/8/8/8/8 w - - 0 1",
      playerColor: "white",
      aiColor: "black",
      moves: []
    });

    expect(game.status).toBe("over");
    expect(game.result).toBe("stalemate");
    expect(game.moves).toHaveLength(1);
  });

  it("classifies a draw by insufficient material", () => {
    // White bishop captures the last black knight, leaving K+B vs K.
    const game = submitMove({
      id: "DRAW01",
      from: "c3",
      to: "a5",
      fen: "7k/8/8/n7/8/2B5/8/7K w - - 0 1",
      playerColor: "white",
      aiColor: "black",
      moves: []
    });

    expect(game.status).toBe("over");
    expect(game.result).toBe("insufficient-material");
  });

  it("defaults promotion to queen", () => {
    const game = submitMove({
      id: "PROMO1",
      from: "a7",
      to: "a8",
      fen: "8/P7/8/8/8/8/8/k6K w - - 0 1",
      playerColor: "white",
      aiColor: "black",
      moves: []
    });

    expect(game.moves[0].promotion).toBe("q");
    expect(game.moves[0].san).toContain("=Q");
  });
});
