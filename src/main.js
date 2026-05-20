import {
  BOUNCE_ZONES,
  DEFAULT_SEED,
  FIELD_HEIGHT,
  FIELD_WIDTH,
  FIXED_STEP_MS,
  LEVELS,
  advanceTime,
  clearCurrentLevel,
  createGame,
  getDebugSnapshot,
  hardResetToIdle,
  renderGameToText,
  restartRun,
  setAutoplay,
  startGame,
} from './game-core.js';

const query = new URLSearchParams(window.location.search);
const manualClock = query.get('manual_clock') === '1';
const autoStart = query.get('autostart') === '1' || query.get('scripted_demo') === '1';
const autoplayParam = query.get('autoplay') === '1';
const bootLevel = Math.min(
  Math.max((Number.parseInt(query.get('start_level') || '1', 10) || 1) - 1, 0),
  LEVELS.length - 1
);
const seed = Number.parseInt(query.get('seed') || String(DEFAULT_SEED), 10) || DEFAULT_SEED;

const game = createGame({ seed, startLevelIndex: bootLevel });
if (autoplayParam) {
  setAutoplay(game, true);
}
if (autoStart) {
  startGame(game, { levelIndex: bootLevel });
}

const app = document.querySelector('#app');
app.innerHTML = `
  <main class="page-shell">
    <section class="intro-panel">
      <div class="title-stack">
        <p class="eyebrow">Daily Classic Game</p>
        <h1>Breakout: Angled Bounces</h1>
        <p class="copy">
          Three brick drills, one paddle, and rebound zones that turn every return shot into a deliberate banking puzzle.
          Push the ball into the sharp outer lanes to harvest angle bonuses and carve side-rail openings.
        </p>
      </div>

      <div class="stat-grid">
        <article class="stat-card"><span>Score</span><strong id="score">0</strong></article>
        <article class="stat-card"><span>Lives</span><strong id="lives">3</strong></article>
        <article class="stat-card"><span>Drill</span><strong id="levelLabel">Opening Bank</strong></article>
        <article class="stat-card"><span>Bricks Left</span><strong id="bricksLeft">0</strong></article>
        <article class="stat-card"><span>Bounce Zone</span><strong id="bounceZone">Center Lift</strong></article>
        <article class="stat-card"><span>Clock</span><strong id="clock">00:00.0</strong></article>
      </div>

      <div class="button-row">
        <button id="startBtn" class="primary">Start Run</button>
        <button id="pauseBtn">Pause</button>
        <button id="resetBtn">Restart</button>
        <button id="assistBtn">Assist: Off</button>
        <button id="fullscreenBtn">Fullscreen</button>
      </div>

      <div class="meter-grid">
        <article class="meter-card">
          <span>Angle Bonus</span>
          <strong id="angleBonus">0</strong>
        </article>
        <article class="meter-card">
          <span>Last Burst</span>
          <strong id="scoreBurst">0</strong>
        </article>
        <article class="meter-card">
          <span>Best Combo</span>
          <strong id="comboBest">0</strong>
        </article>
      </div>

      <div class="level-row" id="levelRow"></div>
      <div class="zone-strip" id="zoneStrip"></div>
    </section>

    <section class="arena-panel">
      <header class="arena-header">
        <div>
          <p class="eyebrow">Live State</p>
          <h2 id="modeHeading">Press Start to begin</h2>
        </div>
        <p class="mode-copy" id="modeCopy">
          Use Left and Right to steer the paddle. Press Space to serve, P to pause, R to restart, A for assist, and F for fullscreen.
        </p>
      </header>

      <div class="canvas-frame">
        <canvas id="gameCanvas" width="960" height="640" aria-label="Breakout playfield"></canvas>
      </div>

      <div class="touch-row">
        <button class="touch-btn" id="leftTouch">Slide Left</button>
        <button class="touch-btn" id="launchTouch">Serve</button>
        <button class="touch-btn" id="rightTouch">Slide Right</button>
      </div>

      <footer class="legend-row">
        <span>Outer paddle zones send steep rail shots.</span>
        <span>Assist mode aims bank shots automatically for scripted verification.</span>
        <span>Shift+R returns to the idle title card.</span>
      </footer>
    </section>
  </main>
`;

const refs = {
  angleBonus: document.querySelector('#angleBonus'),
  assistBtn: document.querySelector('#assistBtn'),
  bounceZone: document.querySelector('#bounceZone'),
  bricksLeft: document.querySelector('#bricksLeft'),
  clock: document.querySelector('#clock'),
  comboBest: document.querySelector('#comboBest'),
  fullscreenBtn: document.querySelector('#fullscreenBtn'),
  levelLabel: document.querySelector('#levelLabel'),
  levelRow: document.querySelector('#levelRow'),
  leftTouch: document.querySelector('#leftTouch'),
  launchTouch: document.querySelector('#launchTouch'),
  lives: document.querySelector('#lives'),
  modeCopy: document.querySelector('#modeCopy'),
  modeHeading: document.querySelector('#modeHeading'),
  pauseBtn: document.querySelector('#pauseBtn'),
  resetBtn: document.querySelector('#resetBtn'),
  rightTouch: document.querySelector('#rightTouch'),
  score: document.querySelector('#score'),
  scoreBurst: document.querySelector('#scoreBurst'),
  startBtn: document.querySelector('#startBtn'),
  zoneStrip: document.querySelector('#zoneStrip'),
};

const canvas = document.querySelector('#gameCanvas');
const ctx = canvas.getContext('2d');

const controls = { left: false, right: false };
let queuedLaunch = false;
let queuedPause = false;
let queuedReset = false;
let queuedStart = false;
let lastFrameAt = performance.now();
let accumulator = 0;
let trail = [];

function formatClock(ms) {
  const tenths = Math.floor(ms / 100);
  const mins = Math.floor(tenths / 600).toString().padStart(2, '0');
  const secs = Math.floor((tenths % 600) / 10).toString().padStart(2, '0');
  return `${mins}:${secs}.${tenths % 10}`;
}

function queueLaunchOrStart() {
  if (game.mode === 'idle' || game.mode === 'lost' || game.mode === 'victory') {
    queuedStart = true;
  } else {
    queuedLaunch = true;
  }
}

function consumeInput() {
  const input = {
    left: controls.left,
    right: controls.right,
    launch: queuedLaunch,
    pause: queuedPause,
    reset: queuedReset,
    start: queuedStart,
  };

  queuedLaunch = false;
  queuedPause = false;
  queuedReset = false;
  queuedStart = false;
  return input;
}

function syncTrail() {
  if (game.mode === 'running' && game.ball.launched) {
    trail.push({ x: game.ball.x, y: game.ball.y });
    if (trail.length > 14) {
      trail.shift();
    }
    return;
  }

  trail = [];
}

function drawRoundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  gradient.addColorStop(0, '#0d2443');
  gradient.addColorStop(0.55, '#0d3656');
  gradient.addColorStop(1, '#161b2b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let row = 0; row < 18; row += 1) {
    const y = 42 + row * 34;
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(FIELD_WIDTH - 24, y - 12);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(255, 190, 99, 0.14)';
  ctx.fillRect(36, 32, FIELD_WIDTH - 72, 94);
}

function drawBricks() {
  game.bricks.forEach((brick) => {
    const hue = (brick.colorIndex * 24 + game.levelIndex * 42) % 360;
    const gradient = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + brick.height);
    gradient.addColorStop(0, `hsl(${hue} 92% 68%)`);
    gradient.addColorStop(1, `hsl(${(hue + 24) % 360} 82% 50%)`);
    ctx.fillStyle = gradient;
    drawRoundedRect(brick.x, brick.y, brick.width, brick.height, 8);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.25;
    drawRoundedRect(brick.x + 0.5, brick.y + 0.5, brick.width - 1, brick.height - 1, 7);
    ctx.stroke();
  });
}

function drawPaddle() {
  const zoneWidth = game.paddle.width / BOUNCE_ZONES.length;
  BOUNCE_ZONES.forEach((zone, index) => {
    const x = game.paddle.x + zoneWidth * index;
    ctx.fillStyle = zone.color;
    drawRoundedRect(x, game.paddle.y, zoneWidth + (index === BOUNCE_ZONES.length - 1 ? 0 : 1), game.paddle.height, 8);
    ctx.fill();
  });

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.2;
  drawRoundedRect(game.paddle.x + 0.5, game.paddle.y + 0.5, game.paddle.width - 1, game.paddle.height - 1, 8);
  ctx.stroke();
}

function drawBall() {
  trail.forEach((point, index) => {
    const alpha = (index + 1) / trail.length;
    ctx.beginPath();
    ctx.arc(point.x, point.y, game.ball.radius * (0.4 + alpha * 0.4), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 244, 221, ${alpha * 0.14})`;
    ctx.fill();
  });

  ctx.beginPath();
  ctx.arc(game.ball.x, game.ball.y, game.ball.radius, 0, Math.PI * 2);
  const orb = ctx.createRadialGradient(game.ball.x - 3, game.ball.y - 4, 2, game.ball.x, game.ball.y, 14);
  orb.addColorStop(0, '#ffffff');
  orb.addColorStop(1, '#ffe57a');
  ctx.fillStyle = orb;
  ctx.fill();
}

function drawLaunchGuide() {
  if (game.mode !== 'ready') {
    return;
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.setLineDash([10, 12]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(game.ball.x, game.ball.y);
  ctx.lineTo(game.ball.x + (game.levelIndex % 2 === 0 ? 120 : -120), game.ball.y - 190);
  ctx.stroke();
  ctx.restore();
}

function drawCanvasHud() {
  ctx.fillStyle = 'rgba(7, 12, 26, 0.74)';
  drawRoundedRect(28, FIELD_HEIGHT - 126, 286, 86, 20);
  ctx.fill();

  ctx.fillStyle = '#f5efe4';
  ctx.font = '700 22px "Avenir Next Condensed", "Trebuchet MS", sans-serif';
  ctx.fillText(currentLevelLabel(), 46, FIELD_HEIGHT - 84);
  ctx.font = '500 18px "Avenir Next Condensed", "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(245, 239, 228, 0.82)';
  ctx.fillText(`Zone: ${game.lastBounceZoneLabel}`, 46, FIELD_HEIGHT - 56);
  ctx.fillText(`Burst: ${game.lastScoreBurst}  |  Assist: ${game.autoplay ? 'On' : 'Off'}`, 46, FIELD_HEIGHT - 30);
}

function drawOverlay() {
  if (!['idle', 'paused', 'lost', 'victory', 'level_clear'].includes(game.mode)) {
    return;
  }

  ctx.fillStyle = 'rgba(6, 10, 18, 0.56)';
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);

  ctx.fillStyle = 'rgba(255, 249, 239, 0.92)';
  drawRoundedRect(FIELD_WIDTH / 2 - 210, FIELD_HEIGHT / 2 - 88, 420, 176, 28);
  ctx.fill();

  ctx.fillStyle = '#182238';
  ctx.textAlign = 'center';
  ctx.font = '700 34px "Avenir Next Condensed", "Trebuchet MS", sans-serif';
  const heading =
    game.mode === 'victory'
      ? 'Prism Run Cleared'
      : game.mode === 'lost'
        ? 'Ball Lost'
        : game.mode === 'paused'
          ? 'Paused'
          : game.mode === 'level_clear'
            ? 'Drill Complete'
            : 'Ready to Serve';
  ctx.fillText(heading, FIELD_WIDTH / 2, FIELD_HEIGHT / 2 - 18);

  ctx.font = '500 19px "Avenir Next Condensed", "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(24, 34, 56, 0.84)';
  const suffix = game.mode === 'level_clear' ? ` Next drill in ${(game.transitionMsRemaining / 1000).toFixed(1)}s.` : '';
  ctx.fillText(`${game.message}${suffix}`, FIELD_WIDTH / 2, FIELD_HEIGHT / 2 + 24);
  ctx.fillText('Outer lanes award extra angle-bonus points on the next brick hit.', FIELD_WIDTH / 2, FIELD_HEIGHT / 2 + 56);
  ctx.textAlign = 'start';
}

function currentLevelLabel() {
  const level = LEVELS[game.levelIndex];
  return level ? level.label : 'Angle Drill';
}

function renderCanvas() {
  drawBackground();
  drawBricks();
  drawPaddle();
  drawBall();
  drawLaunchGuide();
  drawCanvasHud();
  drawOverlay();
}

function renderLevelRow() {
  refs.levelRow.innerHTML = '';
  LEVELS.forEach((level, index) => {
    const chip = document.createElement('div');
    const stateClass =
      index < game.levelsCleared ? 'done' : index === game.levelIndex ? 'active' : 'waiting';
    chip.className = `level-chip ${stateClass}`;
    chip.innerHTML = `<strong>${level.label}</strong><span>${level.clearBonus} clear bonus</span>`;
    refs.levelRow.append(chip);
  });
}

function renderZoneStrip() {
  refs.zoneStrip.innerHTML = '';
  BOUNCE_ZONES.forEach((zone, index) => {
    const chip = document.createElement('div');
    chip.className = `zone-chip ${index === game.lastBounceZoneIndex ? 'active' : ''}`;
    chip.style.setProperty('--zone-color', zone.color);
    chip.innerHTML = `<strong>${zone.label}</strong><span>${zone.angle === 0 ? 'center lift' : `${zone.angle}deg`}</span>`;
    refs.zoneStrip.append(chip);
  });
}

function updateHud() {
  refs.score.textContent = String(game.score);
  refs.lives.textContent = String(game.lives);
  refs.levelLabel.textContent = currentLevelLabel();
  refs.bricksLeft.textContent = String(game.bricks.length);
  refs.bounceZone.textContent = game.lastBounceZoneLabel;
  refs.clock.textContent = formatClock(game.totalElapsedMs);
  refs.angleBonus.textContent = String(game.lastAngleBonus);
  refs.scoreBurst.textContent = String(game.lastScoreBurst);
  refs.comboBest.textContent = String(game.maxCombo);
  refs.modeHeading.textContent = game.message;
  refs.pauseBtn.textContent = game.mode === 'paused' ? 'Resume' : 'Pause';
  refs.assistBtn.textContent = `Assist: ${game.autoplay ? 'On' : 'Off'}`;
  refs.startBtn.textContent =
    game.mode === 'idle'
      ? 'Start Run'
      : game.mode === 'victory' || game.mode === 'lost'
        ? 'Run Again'
        : 'Serve / Start';

  refs.modeCopy.textContent =
    game.mode === 'victory'
      ? 'All three rebound drills are cleared. Restart to replay the run or switch Assist off to play manually.'
      : game.mode === 'level_clear'
        ? 'The next formation loads automatically, preserving score, lives, and the angled-bounce scoring economy.'
        : game.mode === 'paused'
          ? 'Manual clock advances are frozen while paused. Resume to continue the current drill.'
          : game.autoplay
            ? 'Assist mode predicts the landing point and chooses a rebound lane that aims at the topmost viable brick target.'
            : 'Use Left and Right to steer the paddle. Outer zones send steeper rail shots and award angle bonuses on the next brick break.';
}

function render() {
  syncTrail();
  updateHud();
  renderLevelRow();
  renderZoneStrip();
  renderCanvas();
}

function tick(ms) {
  advanceTime(game, ms, consumeInput());
  render();
}

function animationFrame(now) {
  accumulator += now - lastFrameAt;
  lastFrameAt = now;

  while (accumulator >= FIXED_STEP_MS) {
    tick(FIXED_STEP_MS);
    accumulator -= FIXED_STEP_MS;
  }

  window.requestAnimationFrame(animationFrame);
}

function bindHold(button, key) {
  const enable = (event) => {
    controls[key] = true;
    event.preventDefault();
  };

  const disable = (event) => {
    controls[key] = false;
    event.preventDefault();
  };

  button.addEventListener('pointerdown', enable);
  button.addEventListener('pointerup', disable);
  button.addEventListener('pointerleave', disable);
  button.addEventListener('pointercancel', disable);
}

bindHold(refs.leftTouch, 'left');
bindHold(refs.rightTouch, 'right');

refs.launchTouch.addEventListener('click', () => {
  queueLaunchOrStart();
  render();
});

refs.startBtn.addEventListener('click', () => {
  queueLaunchOrStart();
  render();
});

refs.pauseBtn.addEventListener('click', () => {
  queuedPause = true;
  render();
});

refs.resetBtn.addEventListener('click', () => {
  queuedReset = true;
  render();
});

refs.assistBtn.addEventListener('click', () => {
  setAutoplay(game, !game.autoplay);
  render();
});

refs.fullscreenBtn.addEventListener('click', async () => {
  if (!document.fullscreenElement) {
    await canvas.requestFullscreen?.();
  } else {
    await document.exitFullscreen?.();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.code === 'ArrowLeft') {
    controls.left = true;
    event.preventDefault();
  }
  if (event.code === 'ArrowRight') {
    controls.right = true;
    event.preventDefault();
  }
  if (event.code === 'Space') {
    queueLaunchOrStart();
    event.preventDefault();
  }
  if (event.code === 'Enter') {
    queueLaunchOrStart();
    event.preventDefault();
  }
  if (event.code === 'KeyP') {
    queuedPause = true;
  }
  if (event.code === 'KeyR' && event.shiftKey) {
    hardResetToIdle(game);
    render();
  } else if (event.code === 'KeyR') {
    queuedReset = true;
  }
  if (event.code === 'KeyA') {
    setAutoplay(game, !game.autoplay);
    render();
  }
  if (event.code === 'KeyF') {
    if (!document.fullscreenElement) {
      canvas.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }
});

document.addEventListener('keyup', (event) => {
  if (event.code === 'ArrowLeft') {
    controls.left = false;
    event.preventDefault();
  }
  if (event.code === 'ArrowRight') {
    controls.right = false;
    event.preventDefault();
  }
});

window.render_game_to_text = () => renderGameToText(game);
window.advanceTime = (ms) => {
  tick(ms);
};

window.__dailyClassicGame = {
  clearCurrentLevel: () => {
    clearCurrentLevel(game);
    render();
  },
  getDebugSnapshot: () => getDebugSnapshot(game),
  getSnapshotText: () => renderGameToText(game),
  hardResetToIdle: () => {
    hardResetToIdle(game);
    render();
  },
  restartRun: () => {
    restartRun(game);
    render();
  },
  setAutoplay: (enabled) => {
    setAutoplay(game, enabled);
    render();
  },
  startRun: (levelIndex = bootLevel) => {
    startGame(game, { levelIndex });
    render();
  },
};

render();
if (!manualClock) {
  window.requestAnimationFrame(animationFrame);
}
