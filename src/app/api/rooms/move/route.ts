import { handleApiError, ok } from "@/lib/api";
import { RoomError } from "@/lib/rooms/errors";
import { submitMove } from "@/lib/rooms/service";
import type { SubmitMoveInput } from "@/lib/rooms/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = parseBody(await readBody(request));
    const game = submitMove(input);
    return ok(game);
  } catch (error) {
    return handleApiError(error);
  }
}

async function readBody(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    if (!text) {
      return null;
    }
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseBody(body: unknown): SubmitMoveInput {
  if (!body || typeof body !== "object") {
    throw new RoomError(400, "invalid_state", "Missing move payload.");
  }

  const value = body as Record<string, unknown>;
  if (
    typeof value.id !== "string" ||
    typeof value.fen !== "string" ||
    typeof value.from !== "string" ||
    typeof value.to !== "string" ||
    (value.playerColor !== "white" && value.playerColor !== "black") ||
    (value.aiColor !== "white" && value.aiColor !== "black") ||
    !Array.isArray(value.moves)
  ) {
    throw new RoomError(400, "invalid_state", "Malformed move payload.");
  }

  return body as SubmitMoveInput;
}
