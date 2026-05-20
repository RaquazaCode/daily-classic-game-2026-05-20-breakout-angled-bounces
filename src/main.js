import './style.css';
import { createGame, renderGameToText } from './game-core.js';

const game = createGame();
const app = document.querySelector('#app');

app.innerHTML = `
  <main class="shell">
    <section class="card">
      <p class="eyebrow">Daily Classic Game</p>
      <h1>Breakout: Angled Bounces</h1>
      <p class="copy">
        Scaffold committed. The full deterministic brick-breaker will replace this shell on the feature branch.
      </p>
      <pre class="snapshot">${renderGameToText(game)}</pre>
    </section>
  </main>
`;
