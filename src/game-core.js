export function createGame() {
  return {
    mode: 'scaffold',
    message: 'Implementation pending',
  };
}

export function renderGameToText(game = createGame()) {
  return JSON.stringify(game);
}
