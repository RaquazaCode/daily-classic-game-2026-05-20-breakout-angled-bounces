# daily-classic-game-2026-05-20-breakout-angled-bounces

<div align="center">
  Deterministic Breakout rebuilt as a three-drill banking challenge: carve the opener, sweep the side rails, and finish a prism wall by driving the ball through seven fixed rebound lanes on the paddle.
</div>

<div align="center">
  <img src="assets/gifs/clip-01-opening-bank.gif" alt="Opening Bank clip" width="220" />
  <img src="assets/gifs/clip-02-rail-sweep.gif" alt="Rail Sweep clip" width="220" />
  <img src="assets/gifs/clip-03-prism-finale.gif" alt="Prism Finale clip" width="220" />
</div>

## Quick Start
1. `pnpm install`
2. `pnpm dev`
3. Open the local URL and press `Enter` or click `Start Run`.
4. Press `A` or toggle `Assist` if you want the deterministic autopilot to demonstrate the banking lines.

## How To Play
1. Press `Enter` or click `Start Run`, then press `Space` or tap `Serve` to launch the ball.
2. Use `Left` and `Right` or the touch buttons to slide the paddle under the ball.
3. Aim for the outer paddle lanes when you want steeper rail shots, or the middle lanes when you want flatter recovery angles.
4. Press `P` to pause, `R` to restart the full run, `Shift+R` to return to the title card, and `F` to toggle fullscreen.

## Rules
1. The run flows through three formations in order: `Opening Bank`, `Rail Sweep`, and `Prism Finale`.
2. The paddle is segmented into seven rebound zones, and each zone maps to a fixed return angle.
3. Dropping the ball costs a life and resets the current drill to a fresh serve; the run ends when all three lives are gone.
4. Clearing a drill banks its clear bonus and time bonus, then automatically loads the next formation.

## Scoring
1. Every brick is worth `100` base points plus a combo bonus based on uninterrupted brick streaks.
2. If the previous paddle rebound came from one of the steep bank zones, the next brick hit adds an `Angle Bonus` worth `35` points.
3. Each cleared drill adds a drill-specific clear bonus, a time bonus, and a combo bonus for your best streak in that formation.

## Twist
The selected twist is `Angled bounces`: instead of treating the paddle like a generic flat bumper, the whole run is built around seven visible rebound lanes that quantize the outgoing angle and turn each return shot into a deliberate bank-shot decision.

## Verification
1. `pnpm test`
2. `pnpm build`
3. `pnpm preview -- --host 127.0.0.1 --port 4173`
4. `pnpm capture`
5. `window.advanceTime(ms)` and `window.render_game_to_text()` are exposed for deterministic scripted verification.
6. Capture artifacts include the paused-state proof JSON plus three GIF clips covering the opener, the side-rail sweep, and the finale overlay.

## Project Layout
- `src/`: gameplay and browser hooks
- `tests/`: deterministic game-state checks
- `scripts/`: build, serve, self-check, and capture helpers
- `docs/plans/`: implementation notes and capture payloads
- `artifacts/playwright/`: screenshots, state dumps, and solver summaries
- `assets/`: generated media and supporting notes

## GIF Captures
- `Opening Bank`: `assets/gifs/clip-01-opening-bank.gif`
- `Rail Sweep`: `assets/gifs/clip-02-rail-sweep.gif`
- `Prism Finale`: `assets/gifs/clip-03-prism-finale.gif`
