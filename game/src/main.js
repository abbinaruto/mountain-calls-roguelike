// main.js — boots a run from the seed in the URL (?seed=…), wires
// keyboard turns to the rules, and re-renders after every decision.
import { newRun, takeTurn } from './game.js';
import { render } from './render.js';
import { bindInput } from './input.js';
import { applyShot } from './shots.js';

const els = {
  map: document.getElementById('map'),
  panel: document.getElementById('panel'),
  overlay: document.getElementById('overlay'),
  status: document.getElementById('status'),
};
const params = new URLSearchParams(location.search);
let seed = params.get('seed') || 'mountain-1';
let state = newRun(seed);
if (params.get('shot')) applyShot(state, params.get('shot'));

function draw() {
  render(state, els);
  els.status.textContent = state.log[state.log.length - 1] || '';
  window.__MOUNTAIN = state; // for screenshot/play-test drivers
}
bindInput(
  (action) => { takeTurn(state, action); draw(); },
  (fresh) => {
    if (fresh) seed = 'mountain-' + Math.floor(Math.random() * 100000);
    state = newRun(seed);
    draw();
  },
);
draw();
