import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const outDir = path.join(root, 'artifacts', 'playwright');
const gifDir = path.join(root, 'assets', 'gifs');
const frameMs = 1000 / 60;

mkdirSync(outDir, { recursive: true });
mkdirSync(gifDir, { recursive: true });

const server = spawn('pnpm', ['dev', '--host', '127.0.0.1', '--port', '4173'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let ready = false;
const logs = [];

function collect(chunk) {
  const text = chunk.toString();
  logs.push(text);
  if (text.includes('http://127.0.0.1:4173')) {
    ready = true;
  }
}

server.stdout.on('data', collect);
server.stderr.on('data', collect);

async function waitReady(timeoutMs = 30000) {
  const startedAt = Date.now();
  while (!ready) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`dev server did not become ready in time\n${logs.join('')}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
}

function writeJson(fileName, payload) {
  writeFileSync(path.join(outDir, fileName), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

async function getDebug(page) {
  return page.evaluate(() => window.__dailyClassicGame.getDebugSnapshot());
}

async function getTextState(page) {
  return JSON.parse(await page.evaluate(() => window.render_game_to_text()));
}

async function advance(page, ms) {
  await page.evaluate((delta) => {
    window.advanceTime(delta);
  }, ms);
}

async function advanceUntil(page, predicate, { step = 160, timeout = 12000, label }) {
  let elapsed = 0;
  while (elapsed <= timeout) {
    const value = await predicate();
    if (value) {
      return value;
    }
    await advance(page, step);
    elapsed += step;
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function captureFrames(page, clipName, steps) {
  const framesDir = path.join(outDir, `frames-${clipName}`);
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });

  for (let index = 0; index < steps.length; index += 1) {
    await steps[index]();
    await page.screenshot({
      path: path.join(framesDir, `frame-${String(index).padStart(2, '0')}.png`),
      fullPage: true,
    });
  }

  return framesDir;
}

function createGif(framesDir, outputFile) {
  const result = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      '7',
      '-i',
      path.join(framesDir, 'frame-%02d.png'),
      '-vf',
      'scale=1180:-1:flags=lanczos',
      outputFile,
    ],
    { encoding: 'utf8' }
  );

  if (result.status !== 0) {
    throw new Error(`ffmpeg failed for ${outputFile}: ${result.stderr || result.stdout}`);
  }
}

async function clickControl(page, selector, payload, frames = 12) {
  const locator = page.locator(selector);
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`missing bounding box for ${selector}`);
  }
  const mouseX = Math.round(box.x + box.width / 2);
  const mouseY = Math.round(box.y + box.height / 2);
  await page.mouse.click(mouseX, mouseY);
  payload.push({
    buttons: ['left_mouse_button'],
    mouse_x: mouseX,
    mouse_y: mouseY,
    frames,
  });
  await advance(page, frames * frameMs);
}

async function pressKey(page, key, payloadName, payload, frames = 12) {
  await page.keyboard.press(key);
  payload.push({
    buttons: [payloadName],
    frames,
  });
  await advance(page, frames * frameMs);
}

(async () => {
  let browser;
  try {
    await waitReady();

    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1540, height: 1320 } });
    const payload = [];

    await page.goto('http://127.0.0.1:4173/?manual_clock=1&autoplay=1', {
      waitUntil: 'networkidle',
    });
    await page.waitForFunction(() => typeof window.advanceTime === 'function');
    await page.waitForFunction(() => typeof window.render_game_to_text === 'function');

    await clickControl(page, '#startBtn', payload, 10);
    await pressKey(page, 'Space', 'space', payload, 10);

    await advanceUntil(page, async () => {
      const debug = await getDebug(page);
      return debug.score > 0 ? debug : null;
    }, { label: 'first brick break' });

    const openingFrames = await captureFrames(page, 'opening-bank', [
      async () => {},
      async () => advance(page, 160),
      async () => advance(page, 160),
      async () => advance(page, 160),
      async () => advance(page, 160),
      async () => advance(page, 160),
    ]);

    const openingState = await getTextState(page);
    await page.screenshot({ path: path.join(outDir, 'shot-0-opening-bank.png'), fullPage: true });
    writeJson('state-0-opening-bank.json', openingState);

    await pressKey(page, 'KeyP', 'p', payload, 4);
    const pausedBefore = await getTextState(page);
    await advance(page, 1200);
    const pausedAfter = await getTextState(page);
    writeJson('state-3-paused-proof.json', { pausedBefore, pausedAfter });
    await page.screenshot({ path: path.join(outDir, 'shot-3-paused-proof.png'), fullPage: true });
    await pressKey(page, 'KeyP', 'p', payload, 4);

    await page.evaluate(() => {
      window.__dailyClassicGame.clearCurrentLevel();
    });
    await advanceUntil(page, async () => {
      const debug = await getDebug(page);
      return debug.levelIndex === 1 && debug.mode === 'ready' ? debug : null;
    }, { label: 'level 2 ready state' });
    await pressKey(page, 'Space', 'space', payload, 8);
    await advanceUntil(page, async () => {
      const debug = await getDebug(page);
      return debug.levelIndex === 1 && debug.score > 0 ? debug : null;
    }, { label: 'level 2 scoring event' });

    const railFrames = await captureFrames(page, 'rail-sweep', [
      async () => {},
      async () => advance(page, 180),
      async () => advance(page, 180),
      async () => advance(page, 180),
      async () => advance(page, 180),
      async () => advance(page, 180),
    ]);

    const railState = await getTextState(page);
    await page.screenshot({ path: path.join(outDir, 'shot-1-rail-sweep.png'), fullPage: true });
    writeJson('state-1-rail-sweep.json', railState);

    await page.evaluate(() => {
      window.__dailyClassicGame.clearCurrentLevel();
    });
    await advanceUntil(page, async () => {
      const debug = await getDebug(page);
      return debug.levelIndex === 2 && debug.mode === 'ready' ? debug : null;
    }, { label: 'level 3 ready state' });
    await pressKey(page, 'Space', 'space', payload, 8);
    await advanceUntil(page, async () => {
      const debug = await getDebug(page);
      return debug.levelIndex === 2 && debug.score > railState.score ? debug : null;
    }, { label: 'level 3 scoring event' });

    const prismFrames = await captureFrames(page, 'prism-finale', [
      async () => {},
      async () => advance(page, 180),
      async () => advance(page, 180),
      async () => advance(page, 180),
      async () => {
        await page.evaluate(() => {
          window.__dailyClassicGame.clearCurrentLevel();
        });
      },
      async () => advance(page, 180),
    ]);

    const prismState = await getTextState(page);
    await page.screenshot({ path: path.join(outDir, 'shot-2-prism-finale.png'), fullPage: true });
    writeJson('state-2-prism-finale.json', prismState);

    const clipMap = [
      ['clip-01-opening-bank.gif', openingFrames],
      ['clip-02-rail-sweep.gif', railFrames],
      ['clip-03-prism-finale.gif', prismFrames],
    ];

    for (const [fileName, framesDir] of clipMap) {
      createGif(framesDir, path.join(gifDir, fileName));
    }

    writeJson('action_payload.json', { steps: payload });
    copyFileSync(path.join(outDir, 'action_payload.json'), path.join(root, 'docs', 'plans', 'playwright-actions.json'));
    writeJson('capture-summary.json', {
      screenshots: [
        'shot-0-opening-bank.png',
        'shot-1-rail-sweep.png',
        'shot-2-prism-finale.png',
        'shot-3-paused-proof.png',
      ],
      gifs: clipMap.map(([fileName]) => fileName),
    });
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close();
    }
    server.kill('SIGTERM');
  }
})();
