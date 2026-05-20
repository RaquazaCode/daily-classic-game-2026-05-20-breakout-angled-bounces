import fs from 'node:fs';
import path from 'node:path';
import {
  TRANSITION_DELAY_MS,
  advanceTime,
  clearCurrentLevel,
  createGame,
  getDebugSnapshot,
  renderGameToText,
  setAutoplay,
  startGame,
} from '../src/game-core.js';

const root = process.cwd();
const outDir = path.join(root, 'artifacts', 'playwright');
fs.mkdirSync(outDir, { recursive: true });

const game = createGame();
startGame(game);
setAutoplay(game, true);
advanceTime(game, 3200, { launch: true });

const openingState = getDebugSnapshot(game);
if (!['running', 'level_clear', 'victory'].includes(openingState.mode)) {
  throw new Error(`unexpected opening mode: ${openingState.mode}`);
}

clearCurrentLevel(game);
advanceTime(game, TRANSITION_DELAY_MS + 120);
clearCurrentLevel(game);
advanceTime(game, TRANSITION_DELAY_MS + 120);
clearCurrentLevel(game);

const finalState = getDebugSnapshot(game);
if (finalState.mode !== 'victory') {
  throw new Error(`expected scripted victory, received ${finalState.mode}`);
}

const summary = {
  openingMode: openingState.mode,
  openingBricksRemaining: openingState.bricksRemaining,
  openingBounceZone: openingState.lastBounceZoneLabel,
  openingScore: openingState.score,
  finalMode: finalState.mode,
  levelsCleared: finalState.levelsCleared,
  finalScore: finalState.score,
  coordinateSystem: JSON.parse(renderGameToText(game)).coordinateSystem,
};

fs.writeFileSync(path.join(outDir, 'solver-summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.join(outDir, 'solver-final-state.json'), `${JSON.stringify(finalState, null, 2)}\n`, 'utf8');

console.log(JSON.stringify(summary));
