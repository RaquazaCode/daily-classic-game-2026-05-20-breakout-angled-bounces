export const DEFAULT_SEED = 20260520;
export const FIELD_WIDTH = 960;
export const FIELD_HEIGHT = 640;
export const FIXED_STEP_MS = 1000 / 60;
export const TRANSITION_DELAY_MS = 1400;

const FIELD_PADDING = 28;
const BRICK_COLS = 10;
const BRICK_HEIGHT = 26;
const BRICK_GAP = 10;
const BRICK_TOP = 92;
const PADDLE_WIDTH = 188;
const PADDLE_HEIGHT = 20;
const PADDLE_Y = FIELD_HEIGHT - 56;
const PADDLE_SPEED = 540;
const BALL_RADIUS = 9;
const BASE_BALL_SPEED = 400;
const SPEED_GAIN_PER_BOUNCE = 18;
const MAX_BALL_SPEED = 560;
const INITIAL_LIVES = 3;
const BASE_BRICK_POINTS = 100;
const BANK_SHOT_BONUS = 35;
const MAX_COMBO_BONUS = 96;

export const BOUNCE_ZONES = [
  { label: 'Hard Left', angle: -70, color: '#ff7860' },
  { label: 'Bank Left', angle: -50, color: '#ffae57' },
  { label: 'Glide Left', angle: -28, color: '#ffe47a' },
  { label: 'Center Lift', angle: 0, color: '#f6f2e7' },
  { label: 'Glide Right', angle: 28, color: '#c5f073' },
  { label: 'Bank Right', angle: 50, color: '#63d9b6' },
  { label: 'Hard Right', angle: 70, color: '#5bc0ff' },
];

export const LEVELS = [
  {
    id: 'opening-bank',
    label: 'Opening Bank',
    clearBonus: 620,
    layout: [
      '..####....',
      '.######...',
      '##.##.##..',
      '.######...',
      '..####....',
      '..........',
    ],
  },
  {
    id: 'rail-sweep',
    label: 'Rail Sweep',
    clearBonus: 840,
    layout: [
      '##......##',
      '.##....##.',
      '..######..',
      '...####...',
      '..##..##..',
      '.#......#.',
    ],
  },
  {
    id: 'prism-finale',
    label: 'Prism Finale',
    clearBonus: 1120,
    layout: [
      '...####...',
      '..######..',
      '.##.##.##.',
      '##..##..##',
      '.##....##.',
      '..#....#..',
    ],
  },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function createPaddle() {
  return {
    x: (FIELD_WIDTH - PADDLE_WIDTH) / 2,
    y: PADDLE_Y,
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
  };
}

function createBall() {
  return {
    x: FIELD_WIDTH / 2,
    y: PADDLE_Y - BALL_RADIUS - 2,
    vx: 0,
    vy: 0,
    radius: BALL_RADIUS,
    speed: BASE_BALL_SPEED,
    launched: false,
  };
}

function brickWidth() {
  const usableWidth = FIELD_WIDTH - FIELD_PADDING * 2;
  return (usableWidth - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;
}

function buildBricks(levelIndex) {
  const level = LEVELS[levelIndex];
  const width = brickWidth();
  const left = FIELD_PADDING;
  const bricks = [];

  level.layout.forEach((rowText, row) => {
    [...rowText].forEach((token, col) => {
      if (token !== '#') {
        return;
      }

      const x = left + col * (width + BRICK_GAP);
      const y = BRICK_TOP + row * (BRICK_HEIGHT + BRICK_GAP);
      bricks.push({
        id: `${level.id}-${row}-${col}`,
        row,
        col,
        x,
        y,
        width,
        height: BRICK_HEIGHT,
        colorIndex: row,
      });
    });
  });

  return bricks;
}

function ballAngleFromVelocity(ball) {
  return Math.round((Math.atan2(ball.vx, -ball.vy) * 180) / Math.PI);
}

function baseBallSpeedForLevel(levelIndex) {
  return BASE_BALL_SPEED + levelIndex * 28;
}

function updateBestScore(game) {
  game.bestScore = Math.max(game.bestScore, game.score);
}

function levelPrompt(levelIndex) {
  return `${LEVELS[levelIndex].label}: press Space to serve.`;
}

function attachBallToPaddle(game, directionBias = 1) {
  game.ball.x = game.paddle.x + game.paddle.width / 2;
  game.ball.y = game.paddle.y - game.ball.radius - 2;
  game.ball.vx = directionBias * 80;
  game.ball.vy = -baseBallSpeedForLevel(game.levelIndex);
  game.ball.speed = baseBallSpeedForLevel(game.levelIndex);
  game.ball.launched = false;
}

function setBallVelocityFromAngle(ball, angleDegrees, speed) {
  const radians = toRadians(angleDegrees);
  ball.speed = speed;
  ball.vx = Math.sin(radians) * speed;
  ball.vy = -Math.cos(radians) * speed;
}

function currentLevel(game) {
  return LEVELS[game.levelIndex];
}

function levelBrickCount(levelIndex) {
  return LEVELS[levelIndex].layout
    .flatMap((row) => [...row])
    .filter((token) => token === '#').length;
}

function resetPerLevelState(game, levelIndex) {
  game.levelIndex = levelIndex;
  game.bricks = buildBricks(levelIndex);
  game.initialBrickCount = game.bricks.length;
  game.levelElapsedMs = 0;
  game.combo = 0;
  game.maxCombo = Math.max(game.maxCombo, game.combo);
  game.lastScoreBurst = 0;
  game.lastAngleBonus = 0;
  game.lastBounceZoneIndex = 3;
  game.lastBounceZoneLabel = BOUNCE_ZONES[3].label;
  game.lastBounceAngle = 0;
  game.pendingAutoLaunchMs = game.autoplay ? 420 : 0;
  game.transitionMsRemaining = 0;
  game.aiPlan = null;
  game.message = levelPrompt(levelIndex);
  attachBallToPaddle(game, levelIndex % 2 === 0 ? 1 : -1);
}

export function createGame({ seed = DEFAULT_SEED, startLevelIndex = 0 } = {}) {
  const game = {
    seed,
    startLevelIndex: clamp(startLevelIndex, 0, LEVELS.length - 1),
    mode: 'idle',
    pausedFromMode: null,
    score: 0,
    bestScore: 0,
    lives: INITIAL_LIVES,
    totalElapsedMs: 0,
    levelElapsedMs: 0,
    levelsCleared: 0,
    combo: 0,
    maxCombo: 0,
    lastScoreBurst: 0,
    lastAngleBonus: 0,
    lastBounceZoneIndex: 3,
    lastBounceZoneLabel: BOUNCE_ZONES[3].label,
    lastBounceAngle: 0,
    lastCenterBias: 1,
    message: 'Press Enter or Start to begin.',
    autoplay: false,
    pendingAutoLaunchMs: 0,
    transitionMsRemaining: 0,
    aiPlan: null,
    paddle: createPaddle(),
    ball: createBall(),
    bricks: [],
    initialBrickCount: 0,
    levelIndex: clamp(startLevelIndex, 0, LEVELS.length - 1),
  };

  resetPerLevelState(game, game.startLevelIndex);
  game.mode = 'idle';
  game.message = 'Press Enter or Start to begin.';
  return game;
}

export function startGame(game, { levelIndex = game.startLevelIndex } = {}) {
  game.score = 0;
  game.lives = INITIAL_LIVES;
  game.totalElapsedMs = 0;
  game.levelsCleared = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.lastCenterBias = 1;
  game.pausedFromMode = null;
  resetPerLevelState(game, clamp(levelIndex, 0, LEVELS.length - 1));
  game.mode = 'ready';
  game.message = levelPrompt(game.levelIndex);
  return game;
}

export function restartRun(game) {
  const bestScore = game.bestScore;
  startGame(game, { levelIndex: game.startLevelIndex });
  game.bestScore = Math.max(bestScore, game.bestScore);
  return game;
}

export function hardResetToIdle(game) {
  const bestScore = game.bestScore;
  resetPerLevelState(game, game.startLevelIndex);
  game.mode = 'idle';
  game.score = 0;
  game.lives = INITIAL_LIVES;
  game.totalElapsedMs = 0;
  game.levelsCleared = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.bestScore = bestScore;
  game.pausedFromMode = null;
  game.message = 'Press Enter or Start to begin.';
  return game;
}

export function togglePause(game) {
  if (game.mode === 'running' || game.mode === 'ready') {
    game.pausedFromMode = game.mode;
    game.mode = 'paused';
    game.message = 'Paused';
    return true;
  }

  if (game.mode === 'paused') {
    game.mode = game.pausedFromMode ?? 'running';
    game.pausedFromMode = null;
    game.message = game.mode === 'ready' ? levelPrompt(game.levelIndex) : `Running ${currentLevel(game).label}.`;
    return true;
  }

  return false;
}

export function setAutoplay(game, enabled) {
  game.autoplay = Boolean(enabled);
  game.pendingAutoLaunchMs = game.autoplay && game.mode === 'ready' ? 280 : game.pendingAutoLaunchMs;
  return game.autoplay;
}

export function launchBall(game) {
  if (game.mode !== 'ready' || game.ball.launched) {
    return false;
  }

  const launchAngle = game.levelIndex % 2 === 0 ? 16 : -16;
  setBallVelocityFromAngle(game.ball, launchAngle, baseBallSpeedForLevel(game.levelIndex));
  game.ball.launched = true;
  game.mode = 'running';
  game.pendingAutoLaunchMs = 0;
  game.message = `Running ${currentLevel(game).label}.`;
  return true;
}

function normalizeInput(input) {
  return {
    left: Boolean(input?.left),
    right: Boolean(input?.right),
    launch: Boolean(input?.launch),
    pause: Boolean(input?.pause),
    reset: Boolean(input?.reset),
    start: Boolean(input?.start),
  };
}

function movePaddleTo(game, targetX, dt) {
  const nextTarget = clamp(targetX, 0, FIELD_WIDTH - game.paddle.width);
  const delta = nextTarget - game.paddle.x;
  const maxTravel = PADDLE_SPEED * dt;

  if (Math.abs(delta) <= maxTravel) {
    game.paddle.x = nextTarget;
  } else {
    game.paddle.x += Math.sign(delta) * maxTravel;
  }

  game.paddle.x = clamp(game.paddle.x, 0, FIELD_WIDTH - game.paddle.width);
  if (!game.ball.launched) {
    attachBallToPaddle(game, game.levelIndex % 2 === 0 ? 1 : -1);
  }
}

function movePaddleWithInput(game, direction, dt) {
  movePaddleTo(game, game.paddle.x + direction * PADDLE_SPEED * dt, dt);
}

function zoneContactOffset(zoneIndex) {
  return ((zoneIndex + 0.5) / BOUNCE_ZONES.length) * PADDLE_WIDTH;
}

function reflectToRange(value, min, max) {
  const span = max - min;
  if (span <= 0) {
    return min;
  }

  const doubled = span * 2;
  let offset = (value - min) % doubled;
  if (offset < 0) {
    offset += doubled;
  }
  if (offset > span) {
    offset = doubled - offset;
  }
  return min + offset;
}

function predictLandingX(ball, paddleY) {
  if (ball.vy <= 0) {
    return clamp(ball.x, ball.radius, FIELD_WIDTH - ball.radius);
  }

  const timeUntilPaddle = (paddleY - ball.y) / ball.vy;
  const rawX = ball.x + ball.vx * Math.max(0, timeUntilPaddle);
  return reflectToRange(rawX, ball.radius, FIELD_WIDTH - ball.radius);
}

function nearestZoneIndex(angle) {
  let bestIndex = 0;
  let bestError = Number.POSITIVE_INFINITY;

  BOUNCE_ZONES.forEach((zone, index) => {
    const error = Math.abs(zone.angle - angle);
    if (error < bestError) {
      bestError = error;
      bestIndex = index;
    }
  });

  return bestIndex;
}

function chooseAutoplayPlan(game, landingX) {
  const topCandidates = [...game.bricks]
    .sort((left, right) => {
      if (left.y !== right.y) {
        return left.y - right.y;
      }
      const leftDistance = Math.abs(left.x + left.width / 2 - FIELD_WIDTH / 2);
      const rightDistance = Math.abs(right.x + right.width / 2 - FIELD_WIDTH / 2);
      return rightDistance - leftDistance;
    })
    .slice(0, 8);

  if (topCandidates.length === 0) {
    return {
      targetX: FIELD_WIDTH / 2 - game.paddle.width / 2,
      zoneIndex: 3,
      targetBrickId: null,
    };
  }

  let bestPlan = null;

  for (const brick of topCandidates) {
    const brickCenterX = brick.x + brick.width / 2;
    const brickCenterY = brick.y + brick.height / 2;
    const desiredAngle = (Math.atan2(brickCenterX - landingX, game.paddle.y - brickCenterY) * 180) / Math.PI;
    const zoneIndex = nearestZoneIndex(desiredAngle);
    const zoneAngle = BOUNCE_ZONES[zoneIndex].angle;
    const angleError = Math.abs(zoneAngle - desiredAngle);
    const outerBias = Math.abs(zoneAngle) * -0.06;
    const verticalBias = brickCenterY * 0.015;
    const score = angleError + verticalBias + outerBias;

    if (!bestPlan || score < bestPlan.score) {
      bestPlan = {
        score,
        zoneIndex,
        targetX: landingX - zoneContactOffset(zoneIndex),
        targetBrickId: brick.id,
      };
    }
  }

  return bestPlan;
}

function computeAutoplayTarget(game) {
  if (!game.ball.launched) {
    const firstBrick = game.bricks[0];
    if (firstBrick) {
      return clamp(firstBrick.x + firstBrick.width / 2 - game.paddle.width / 2, 0, FIELD_WIDTH - game.paddle.width);
    }
    return (FIELD_WIDTH - game.paddle.width) / 2;
  }

  if (game.ball.vy <= 0) {
    return clamp(game.ball.x - game.paddle.width / 2, 0, FIELD_WIDTH - game.paddle.width);
  }

  const landingX = predictLandingX(game.ball, game.paddle.y - game.ball.radius);
  const plan = chooseAutoplayPlan(game, landingX);
  game.aiPlan = {
    landingX: Math.round(landingX),
    zoneIndex: plan.zoneIndex,
    targetBrickId: plan.targetBrickId,
  };
  return clamp(plan.targetX, 0, FIELD_WIDTH - game.paddle.width);
}

function circleRectIntersects(ball, rect) {
  const closestX = clamp(ball.x, rect.x, rect.x + rect.width);
  const closestY = clamp(ball.y, rect.y, rect.y + rect.height);
  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  return dx * dx + dy * dy <= ball.radius * ball.radius;
}

function resolvePaddleBounce(game) {
  const ball = game.ball;
  if (ball.vy <= 0 || !circleRectIntersects(ball, game.paddle)) {
    return false;
  }

  const zoneWidth = game.paddle.width / BOUNCE_ZONES.length;
  const zoneIndex = clamp(Math.floor((ball.x - game.paddle.x) / zoneWidth), 0, BOUNCE_ZONES.length - 1);
  const zone = BOUNCE_ZONES[zoneIndex];

  let angle = zone.angle;
  if (angle === 0) {
    angle = game.lastCenterBias * 12;
    game.lastCenterBias *= -1;
  }

  const nextSpeed = clamp(Math.max(ball.speed + SPEED_GAIN_PER_BOUNCE, baseBallSpeedForLevel(game.levelIndex)), baseBallSpeedForLevel(game.levelIndex), MAX_BALL_SPEED);
  setBallVelocityFromAngle(ball, angle, nextSpeed);
  ball.y = game.paddle.y - ball.radius - 1;

  game.lastBounceZoneIndex = zoneIndex;
  game.lastBounceZoneLabel = zone.label;
  game.lastBounceAngle = angle;
  game.combo = 0;
  game.message = `${zone.label} rebound armed.`;
  return true;
}

function triggerLevelClear(game, reason = 'play') {
  const level = currentLevel(game);
  const timeBonus = Math.max(0, 360 - Math.floor(game.levelElapsedMs / 100));
  const comboBonus = game.maxCombo * 18;
  game.score += level.clearBonus + timeBonus + comboBonus;
  game.levelsCleared = Math.max(game.levelsCleared, game.levelIndex + 1);
  updateBestScore(game);

  if (game.levelIndex >= LEVELS.length - 1) {
    game.mode = 'victory';
    game.message = 'All angle drills cleared. Press R to run it back.';
    return;
  }

  game.mode = 'level_clear';
  game.transitionMsRemaining = TRANSITION_DELAY_MS;
  game.message = `${level.label} cleared. Next drill loading.`;
}

function scoreBrickHit(game) {
  const bankEligible = Math.abs(game.lastBounceAngle) >= 50;
  const comboBonus = Math.min(game.combo * 12, MAX_COMBO_BONUS);
  const angleBonus = bankEligible ? BANK_SHOT_BONUS : 0;
  const points = BASE_BRICK_POINTS + comboBonus + angleBonus;

  game.score += points;
  game.combo += 1;
  game.maxCombo = Math.max(game.maxCombo, game.combo);
  game.lastScoreBurst = points;
  game.lastAngleBonus = angleBonus;
  updateBestScore(game);
}

function resolveBrickHit(game, index) {
  scoreBrickHit(game);
  game.bricks.splice(index, 1);

  if (game.bricks.length === 0) {
    triggerLevelClear(game);
  }
}

function resolveBrickCollision(game, previousX, previousY) {
  const ball = game.ball;

  for (let index = 0; index < game.bricks.length; index += 1) {
    const brick = game.bricks[index];
    if (!circleRectIntersects(ball, brick)) {
      continue;
    }

    const previousBottom = previousY + ball.radius;
    const previousTop = previousY - ball.radius;
    const previousRight = previousX + ball.radius;
    const previousLeft = previousX - ball.radius;

    const cameFromTop = previousBottom <= brick.y;
    const cameFromBottom = previousTop >= brick.y + brick.height;
    const cameFromLeft = previousRight <= brick.x;
    const cameFromRight = previousLeft >= brick.x + brick.width;

    if (cameFromTop || cameFromBottom) {
      ball.vy *= -1;
    } else if (cameFromLeft || cameFromRight) {
      ball.vx *= -1;
    } else {
      const overlapX = Math.min(Math.abs(ball.x - brick.x), Math.abs(ball.x - (brick.x + brick.width)));
      const overlapY = Math.min(Math.abs(ball.y - brick.y), Math.abs(ball.y - (brick.y + brick.height)));
      if (overlapX < overlapY) {
        ball.vx *= -1;
      } else {
        ball.vy *= -1;
      }
    }

    resolveBrickHit(game, index);
    return true;
  }

  return false;
}

function handleBallLoss(game) {
  game.lives -= 1;
  game.combo = 0;
  game.maxCombo = Math.max(game.maxCombo, game.combo);

  if (game.lives <= 0) {
    game.mode = 'lost';
    game.message = 'Last ball dropped. Press R to restart.';
    return;
  }

  game.mode = 'ready';
  attachBallToPaddle(game, game.levelIndex % 2 === 0 ? 1 : -1);
  game.pendingAutoLaunchMs = game.autoplay ? 380 : 0;
  game.message = `Life lost. ${levelPrompt(game.levelIndex)}`;
}

function stepRunningState(game, dt) {
  const ball = game.ball;
  const previousX = ball.x;
  const previousY = ball.y;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.x <= ball.radius) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x >= FIELD_WIDTH - ball.radius) {
    ball.x = FIELD_WIDTH - ball.radius;
    ball.vx = -Math.abs(ball.vx);
  }

  if (ball.y <= ball.radius) {
    ball.y = ball.radius;
    ball.vy = Math.abs(ball.vy);
  }

  resolvePaddleBounce(game);

  if (game.mode !== 'running') {
    return;
  }

  resolveBrickCollision(game, previousX, previousY);

  if (game.mode !== 'running') {
    return;
  }

  if (ball.y - ball.radius > FIELD_HEIGHT) {
    handleBallLoss(game);
  }
}

function advanceTransition(game, dt) {
  if (game.mode !== 'level_clear') {
    return;
  }

  game.transitionMsRemaining = Math.max(0, game.transitionMsRemaining - dt * 1000);
  if (game.transitionMsRemaining > 0) {
    return;
  }

  resetPerLevelState(game, game.levelIndex + 1);
  game.mode = 'ready';
  game.message = levelPrompt(game.levelIndex);
}

export function clearCurrentLevel(game) {
  if (!['ready', 'running', 'paused', 'level_clear'].includes(game.mode) || game.bricks.length === 0) {
    return false;
  }

  game.score += game.bricks.length * 25;
  updateBestScore(game);
  game.bricks.length = 0;
  triggerLevelClear(game, 'debug-clear');
  return true;
}

export function stepGame(game, input = {}, dt = 1 / 60) {
  const controls = normalizeInput(input);

  if (controls.reset) {
    restartRun(game);
    return game;
  }

  if (controls.pause) {
    togglePause(game);
    return game;
  }

  if ((controls.start || controls.launch) && ['idle', 'lost', 'victory'].includes(game.mode)) {
    startGame(game, { levelIndex: game.startLevelIndex });
    if (game.autoplay) {
      game.pendingAutoLaunchMs = 220;
    }
    return game;
  }

  if (game.mode === 'paused') {
    return game;
  }

  if (game.mode === 'level_clear') {
    game.totalElapsedMs += dt * 1000;
    advanceTransition(game, dt);
    return game;
  }

  if (game.mode === 'idle' || game.mode === 'lost' || game.mode === 'victory') {
    return game;
  }

  if (game.autoplay) {
    movePaddleTo(game, computeAutoplayTarget(game), dt);
  } else {
    const direction = (controls.left ? -1 : 0) + (controls.right ? 1 : 0);
    movePaddleWithInput(game, direction, dt);
  }

  if (game.mode === 'ready') {
    if (controls.launch || controls.start) {
      launchBall(game);
      return game;
    }

    if (game.autoplay) {
      game.pendingAutoLaunchMs = Math.max(0, game.pendingAutoLaunchMs - dt * 1000);
      if (game.pendingAutoLaunchMs === 0) {
        launchBall(game);
      }
    }
    return game;
  }

  if (game.mode === 'running') {
    game.totalElapsedMs += dt * 1000;
    game.levelElapsedMs += dt * 1000;
    stepRunningState(game, dt);
  }

  return game;
}

export function advanceTime(game, ms, input = {}) {
  const controls = normalizeInput(input);
  const followUpInput = { ...controls, launch: false, pause: false, reset: false, start: false };
  const steps = Math.max(1, Math.round(ms / FIXED_STEP_MS));

  for (let index = 0; index < steps; index += 1) {
    stepGame(game, index === 0 ? controls : followUpInput, FIXED_STEP_MS / 1000);
  }

  return game;
}

export function getDebugSnapshot(game) {
  return {
    mode: game.mode,
    levelIndex: game.levelIndex,
    levelLabel: currentLevel(game).label,
    score: game.score,
    bestScore: game.bestScore,
    lives: game.lives,
    totalElapsedMs: Math.round(game.totalElapsedMs),
    levelElapsedMs: Math.round(game.levelElapsedMs),
    levelsCleared: game.levelsCleared,
    combo: game.combo,
    maxCombo: game.maxCombo,
    lastBounceZoneIndex: game.lastBounceZoneIndex,
    lastBounceZoneLabel: game.lastBounceZoneLabel,
    lastBounceAngle: game.lastBounceAngle,
    lastScoreBurst: game.lastScoreBurst,
    lastAngleBonus: game.lastAngleBonus,
    autoplay: game.autoplay,
    transitionMsRemaining: Math.round(game.transitionMsRemaining),
    aiPlan: game.aiPlan,
    paddle: { ...game.paddle },
    ball: {
      x: Number(game.ball.x.toFixed(2)),
      y: Number(game.ball.y.toFixed(2)),
      vx: Number(game.ball.vx.toFixed(2)),
      vy: Number(game.ball.vy.toFixed(2)),
      speed: Number(game.ball.speed.toFixed(2)),
      radius: game.ball.radius,
      launched: game.ball.launched,
    },
    bricksRemaining: game.bricks.length,
    bricks: game.bricks.map((brick) => ({
      id: brick.id,
      row: brick.row,
      col: brick.col,
      x: Number(brick.x.toFixed(2)),
      y: Number(brick.y.toFixed(2)),
      width: Number(brick.width.toFixed(2)),
      height: brick.height,
    })),
  };
}

export function renderGameToText(game) {
  const debug = getDebugSnapshot(game);
  const previewBricks = debug.bricks.slice(0, 6).map(({ id, row, col, x, y }) => ({ id, row, col, x, y }));

  return JSON.stringify({
    coordinateSystem: 'origin=(0,0) top-left, x increases rightward, y increases downward',
    mode: debug.mode,
    level: {
      index: debug.levelIndex + 1,
      label: debug.levelLabel,
      cleared: debug.levelsCleared,
      total: LEVELS.length,
      remainingBricks: debug.bricksRemaining,
      totalBricks: levelBrickCount(debug.levelIndex),
    },
    score: debug.score,
    bestScore: debug.bestScore,
    lives: debug.lives,
    combo: debug.combo,
    lastBounce: {
      zone: debug.lastBounceZoneLabel,
      angleDegrees: debug.lastBounceAngle,
      angleBonus: debug.lastAngleBonus,
    },
    autoplay: debug.autoplay,
    clockMs: debug.totalElapsedMs,
    paddle: {
      x: Number(debug.paddle.x.toFixed(2)),
      y: debug.paddle.y,
      width: debug.paddle.width,
    },
    ball: {
      x: debug.ball.x,
      y: debug.ball.y,
      vx: debug.ball.vx,
      vy: debug.ball.vy,
      launched: debug.ball.launched,
    },
    previewBricks,
  });
}
