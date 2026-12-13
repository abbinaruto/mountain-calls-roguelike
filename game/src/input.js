// input.js — keyboard turns only. Every key is one decision; enemy
// intents are shown before you commit, so the choice is yours.
const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};

export function bindInput(onAction, onRestart) {
  window.addEventListener('keydown', (ev) => {
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (MOVES[key]) {
      ev.preventDefault();
      const [dx, dy] = MOVES[key];
      onAction({ type: 'move', dx, dy });
    } else if (key === '.' || key === '5') onAction({ type: 'wait' });
    else if (key === 'b') onAction({ type: 'brace' });
    else if (key === 'f') onAction({ type: 'stone' });
    else if (key === 'q') onAction({ type: 'potion' });
    else if (key === ' ') { ev.preventDefault(); onAction({ type: 'dash' }); }
    else if (key === 'r') onRestart(false);
    else if (key === 'n') onRestart(true);
  });
}
