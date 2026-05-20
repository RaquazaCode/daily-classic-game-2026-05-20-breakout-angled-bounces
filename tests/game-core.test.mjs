import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, renderGameToText } from '../src/game-core.js';

test('scaffold game renders placeholder state', () => {
  const game = createGame();
  assert.equal(game.mode, 'scaffold');
  assert.match(renderGameToText(game), /Implementation pending/);
});
