import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELD_WIDTH,
  LEVELS,
  TRANSITION_DELAY_MS,
  advanceTime,
  clearCurrentLevel,
  createGame,
  launchBall,
  renderGameToText,
  setAutoplay,
  startGame,
  stepGame,
  togglePause,
} from '../src/game-core.js';

test('startGame loads the opening drill in ready mode', () => {
  const game = createGame();
  startGame(game);

  assert.equal(game.mode, 'ready');
  assert.equal(game.levelIndex, 0);
  assert.equal(game.bricks.length, 26);
  assert.equal(game.lives, 3);
});

test('paddle bounce applies a hard-left angled rebound', () => {
  const game = createGame();
  startGame(game);
  launchBall(game);

  game.ball.x = game.paddle.x + 8;
  game.ball.y = game.paddle.y - game.ball.radius + 1;
  game.ball.vx = 0;
  game.ball.vy = 220;

  stepGame(game, {}, 1 / 60);

  assert.equal(game.lastBounceZoneLabel, 'Hard Left');
  assert.ok(game.ball.vx < -200);
  assert.ok(game.ball.vy < 0);
});

test('scripted clear walks levels forward into victory', () => {
  const game = createGame();
  startGame(game);

  clearCurrentLevel(game);
  assert.equal(game.mode, 'level_clear');
  advanceTime(game, TRANSITION_DELAY_MS + 120);
  assert.equal(game.levelIndex, 1);
  assert.equal(game.mode, 'ready');

  clearCurrentLevel(game);
  advanceTime(game, TRANSITION_DELAY_MS + 120);
  assert.equal(game.levelIndex, 2);

  clearCurrentLevel(game);
  assert.equal(game.mode, 'victory');
  assert.equal(game.levelsCleared, LEVELS.length);
});

test('autoplay can launch and keep the ball within the field', () => {
  const game = createGame();
  startGame(game);
  setAutoplay(game, true);

  advanceTime(game, 2400);

  assert.equal(game.mode === 'running' || game.mode === 'level_clear' || game.mode === 'victory', true);
  assert.equal(game.ball.x >= 0 && game.ball.x <= FIELD_WIDTH, true);
});

test('pause toggles and renderGameToText exposes key fields', () => {
  const game = createGame();
  startGame(game);
  togglePause(game);
  assert.equal(game.mode, 'paused');
  togglePause(game);
  assert.equal(game.mode, 'ready');

  const snapshot = JSON.parse(renderGameToText(game));
  assert.match(snapshot.coordinateSystem, /top-left/);
  assert.equal(snapshot.level.label, LEVELS[0].label);
});
