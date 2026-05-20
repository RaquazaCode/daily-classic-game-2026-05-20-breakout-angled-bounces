# Design Notes

- Selected game: `Breakout`
- Selected twist: `Angled bounces`
- Intent: build a deterministic brick-breaker where paddle contact zones matter enough to create deliberate bank shots instead of generic ricochets.
- Structure: three compact drills (`Opening Bank`, `Rail Sweep`, `Prism Finale`) let the automation capture distinct moments without bloating the MVP surface.
- Core mechanic: the paddle is split into seven visible rebound lanes, each with a fixed outgoing angle and color, so the player can read and intentionally use steep versus shallow returns.
- Verification strategy: `Assist` mode predicts landing points, picks a bank lane for the next return, and combines with `window.advanceTime(ms)` / `window.render_game_to_text()` for deterministic self-check and Playwright capture.
- Visual direction: warm editorial panels wrapped around a deep navy playfield so the banking colors stay readable while the app still feels brighter than a generic dark retro clone.
