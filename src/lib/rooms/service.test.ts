import { beforeEach, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { chooseGreedyAiMove } from "./ai";
import { createMemoryRoomStore, resetMemoryRoomStore } from "./memory-store";
import { createSinglePlayerRoom, getRoom, submitMove } from "./service";
import type { PlayerColor, Room, RoomStore } from "./types";

let store: RoomStore;

beforeEach(() => {
  resetMemoryRoomStore();
  store = createMemoryRoomStore();
});

async function seedRoom(
  room: Partial<Room> &
    Pick<Room, "id" | "aiColor" | "playerColor" | "playerToken">
): Promise<Room> {
  const now = Date.now();
  const seeded: Room = {
    fen: new Chess().fen(),
    pgn: "",
    status: "active",
    moves: [],
    createdAt: now,
    updatedAt: now,
    version: 1,
    ...room
  };

  await store.setRoom(seeded);
  return seeded;
}

function opposite(color: PlayerColor): PlayerColor {
  return color === "white" ? "black" : "white";
}

describe("rooms service", () => {
  it("creates an active solo room against black AI", async () => {
    const created = await createSinglePlayerRoom(store);

    expect(created.color).toBe("white");
    expect(created.room.aiColor).toBe("black");
    expect(created.room.status).toBe("active");
    expect(created.room.turn).toBe("white");
    expect(created.room.playerColor).toBe("white");
  });

  it("creates a solo room where the player picks black and the AI opens", async () => {
    const created = await createSinglePlayerRoom(store, { color: "black" });

    expect(created.color).toBe("black");
    expect(created.room.aiColor).toBe("white");
    expect(created.room.turn).toBe("black");
    expect(created.room.moves).toHaveLength(1);
    expect(created.room.moves[0].color).toBe("white");
  });

  it("rolls a random solo color server-side", async () => {
    const created = await createSinglePlayerRoom(store, { color: "random" });

    expect(["white", "black"]).toContain(created.color);
    expect(created.room.aiColor).toBe(opposite(created.color));
  });

  it("defaults to white when no color is supplied", async () => {
    const created = await createSinglePlayerRoom(store);

    expect(created.color).toBe("white");
    expect(created.room.aiColor).toBe("black");
    expect(created.room.moves).toHaveLength(0);
  });

  it("returns player color when reconnecting with a token", async () => {
    const created = await createSinglePlayerRoom(store, { color: "black" });
    const room = await getRoom(store, created.roomId, created.playerToken);

    expect(room.playerColor).toBe("black");
  });

  it("does not expose player color without a matching token", async () => {
    const created = await createSinglePlayerRoom(store);
    const room = await getRoom(store, created.roomId, "wrong-token");

    expect(room.playerColor).toBeUndefined();
  });

  it("rejects moves without the solo player token", async () => {
    const created = await createSinglePlayerRoom(store);

    await expect(
      submitMove(store, created.roomId, {
        from: "e2",
        to: "e4",
        playerToken: "wrong-token"
      })
    ).rejects.toMatchObject({ status: 403, code: "invalid_player" });
  });

  it("plays an AI response after a solo human move", async () => {
    const created = await createSinglePlayerRoom(store);
    const room = await submitMove(store, created.roomId, {
      from: "e2",
      to: "e4",
      playerToken: created.playerToken
    });

    expect(room.turn).toBe("white");
    expect(room.moves).toHaveLength(2);
    expect(room.moves[0].color).toBe("white");
    expect(room.moves[1].color).toBe("black");
  });

  it("chooses a valuable capture for the solo AI", async () => {
    await seedRoom({
      id: "AICAP1",
      aiColor: "black",
      playerColor: "white",
      playerToken: "white-token",
      fen: "k7/8/8/4b3/3Q4/8/4P3/7K w - - 0 1"
    });

    const room = await submitMove(store, "AICAP1", {
      from: "e2",
      to: "e3",
      playerToken: "white-token"
    });

    expect(room.moves).toHaveLength(2);
    expect(room.lastMove).toMatchObject({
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

  it("rejects wrong-turn moves", async () => {
    await seedRoom({
      id: "WRONG1",
      aiColor: "white",
      playerColor: "black",
      playerToken: "black-token"
    });

    await expect(
      submitMove(store, "WRONG1", {
        from: "e7",
        to: "e5",
        playerToken: "black-token"
      })
    ).rejects.toMatchObject({ status: 409, code: "wrong_turn" });
  });

  it("rejects illegal moves", async () => {
    const created = await createSinglePlayerRoom(store);

    await expect(
      submitMove(store, created.roomId, {
        from: "e2",
        to: "e5",
        playerToken: created.playerToken
      })
    ).rejects.toMatchObject({ status: 400, code: "illegal_move" });
  });

  it("detects checkmate", async () => {
    await seedRoom({
      id: "MATE01",
      aiColor: "white",
      playerColor: "black",
      playerToken: "black-token",
      fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2"
    });

    const mate = await submitMove(store, "MATE01", {
      from: "d8",
      to: "h4",
      playerToken: "black-token"
    });

    expect(mate.status).toBe("over");
    expect(mate.result).toBe("checkmate");
    expect(mate.winner).toBe("black");
  });

  it("defaults promotion to queen", async () => {
    await seedRoom({
      id: "PROMO1",
      aiColor: "black",
      playerColor: "white",
      playerToken: "white-token",
      fen: "8/P7/8/8/8/8/8/k6K w - - 0 1"
    });

    const room = await submitMove(store, "PROMO1", {
      from: "a7",
      to: "a8",
      playerToken: "white-token"
    });

    expect(room.moves[0].promotion).toBe("q");
    expect(room.moves[0].san).toContain("=Q");
  });

  it("reports missing rooms", async () => {
    await expect(getRoom(store, "MISSING")).rejects.toMatchObject({
      status: 404,
      code: "room_not_found"
    });
  });
});
