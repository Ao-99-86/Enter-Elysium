# Claude Code Guide

## Project Snapshot

Entering Elysium is a Next.js 16 solo chess app with a client-side React Three Fiber chess scene and a compact side-panel control surface. Solo games use room APIs under `src/app/api/rooms`, while chess legality, game results, and AI replies are enforced server-side through `chess.js` in `src/lib/rooms/service.ts`.

Solo play is stateless on the server: the browser holds the game (React state plus `localStorage`) and sends it with each move, while the server validates legality and computes AI replies through `chess.js` without persisting anything. There is no database — the app needs no `REDIS_URL` or other backend store. Do not add `NEXT_PUBLIC_*` environment variables unless client code truly needs them.

## Commands

- `npm install`: install dependencies.
- `npm run dev`: start the Next development server.
- `npm run build`: create a production build.
- `npm run typecheck`: run TypeScript checking.
- `npm test`: run the Vitest suite once.
- `npm run test:watch`: run Vitest in watch mode.

## Key Files

- `src/app/page.tsx`: renders `GameShell`.
- `src/components/GameShell.tsx`: composes the chrome and the scene from `useGameShellState`.
- `src/lib/useGameShellState.ts`: client game lifecycle — solo creation, `localStorage` persistence/restore, move submission, animation, and audio/scene state.
- `src/components/ElysiumScene.tsx`: React Three Fiber board, pieces, shaders, animation, camera, and square interaction.
- `src/app/api/rooms/solo/route.ts`: stateless solo game creation.
- `src/app/api/rooms/move/route.ts`: stateless move submission (client supplies the position).
- `src/lib/rooms/service.ts`: solo game creation, game-state shaping, move validation, game-state classification, and AI replies.
- `src/lib/rooms/ai.ts`: deterministic greedy solo AI move choice.
- `src/lib/rooms/types.ts`: shared `GameState` and move types.
- `src/lib/rooms/service.test.ts`: service and AI coverage.

## Implementation Rules

- Keep chess legality and game-result logic in `src/lib/rooms/service.ts`; the client must not be the source of truth for move legality.
- Use `chess.js` APIs for legal moves, FEN, check, checkmate, draw, and promotion behavior.
- Keep solo play stateless: the server rebuilds the position from the client-supplied FEN, validates the move, applies the AI reply, and returns a new `GameState` without persisting anything. The client owns persistence (React state plus `localStorage`).
- Keep API route handlers on `export const runtime = "nodejs"`; they use Node's `crypto` and the app standardizes on the Node runtime.
- Keep solo AI deterministic unless intentionally changing tests and UX.
- Keep browser-only Three.js and Web Audio behavior out of server components. The scene is dynamically imported with `ssr: false`.
- Avoid unrelated refactors. This repo is small; prefer direct, local changes that match the existing style.

## Frontend And Scene Guidance

- Match the existing dense game-tool UI: full-screen scene region, right-side panel, dark glass styling, compact controls, and 7px radii.
- Do not replace chess or Three.js behavior with decorative-only UI. The board must stay playable on pointer and touch devices.
- Use lucide icons when adding controls, consistent with the current UI.
- Keep text compact inside controls and panels. Do not add marketing sections to the first screen.
- When changing scene rendering, verify the canvas still renders on desktop and mobile sizes and that board clicks map to the correct squares for both player perspectives.

## Testing Guidance

- Run `npm run typecheck` after TypeScript, React, scene, or route-handler changes.
- Run `npm test` after room, service, AI, API, or chess behavior changes.
- For visual or interaction changes, run `npm run dev` and verify the page in a browser; solo play needs no backend store.

## Deployment Notes

- Production URL: `https://enter-elysium.vercel.app`.
- GitHub repo: `Ao-99-86/Enter-Elysium`.
- Production branch: `main`.
- The app is stateless and needs no `REDIS_URL` or database; deploys succeed with no backend store configured.

## Collaboration Notes

- There may be existing uncommitted work in the tree. Do not revert changes you did not make.
- Screenshot and browser verification artifacts are ignored by `.gitignore`.
- `gh` authentication works outside the sandbox. If a sandboxed `gh` command reports an invalid token or cannot reach GitHub, rerun it with the appropriate permission/escalation.
