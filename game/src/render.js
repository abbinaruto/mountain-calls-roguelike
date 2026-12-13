// render.js — draws the pass as coloured ASCII and fills the side
// panel: seed, region, quest, clue, gear, enemy intents and the log.
// Everything the brief asks for is readable on screen at a glance.
import { W, H, regionAt, GEAR_INFO } from './world.js';
import { regionLabel, nearbyFoes, outcomeText } from './game.js';

const TILE_CLASS = {
  '#': 'rock', T: 'pine', '.': 'floor', ':': 'scree', '~': 'ice',
  '%': 'thorn', '^': 'peak', '<': 'exit', i: 'clue', '*': 'relic', O: 'shrine',
};
const FOE_CLASS = { wolf: 'wolf', archer: 'archer', brute: 'brute', wraith: 'wraith', beast: 'beast' };

export function render(state, els) {
  const p = state.player;
  const itemAt = new Map(state.items.map((i) => [`${i.x},${i.y}`, i]));
  const foeAt = new Map(state.foes.filter((f) => f.hp > 0).map((f) => [`${f.x},${f.y}`, f]));
  const dark = regionAt(p.x, p.y) === 5 && !p.gear.has('lantern');
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const seen = !dark || Math.abs(x - p.x) + Math.abs(y - p.y) <= 3;
      if (!seen) { html += '<span class="dark"> </span>'; continue; }
      if (x === p.x && y === p.y) { html += '<span class="hero">@</span>'; continue; }
      const foe = foeAt.get(`${x},${y}`);
      if (foe) {
        const danger = foe.windup ? ' danger' : '';
        html += `<span class="foe ${FOE_CLASS[foe.kind]}${danger}" title="${foe.name} HP ${foe.hp}">${foe.ch}</span>`;
        continue;
      }
      const item = itemAt.get(`${x},${y}`);
      if (item) { html += `<span class="item" title="${item.name}">${item.ch}</span>`; continue; }
      const ch = state.tiles[y][x];
      const regionTint = regionAt(x, y) % 2 ? ' alt' : '';
      html += `<span class="${TILE_CLASS[ch] || 'floor'}${regionTint}">${ch}</span>`;
    }
    html += '\n';
  }
  els.map.innerHTML = html;

  const gear = [...p.gear].map((g) => `${GEAR_INFO[g].ch} ${GEAR_INFO[g].name}`).join(' · ') || 'none yet — gear gates the danger ahead';
  const foes = nearbyFoes(state).slice(0, 4);
  els.panel.innerHTML = `
    <h1>WHEN THE MOUNTAIN CALLS</h1>
    <p class="sub">An ASCII roguelike of nine regions · seed <b>${state.seed}</b> · turn ${state.turn}</p>
    <p class="region">${regionLabel(state)}${state.changed ? ' · <span class="changed">PASS CHANGED — storm &amp; avalanche</span>' : ''}</p>
    <p><b>Quest:</b> ${state.quest.title}. ${state.objectiveDone ? 'Done — return to the trailhead (&lt;)!' : state.quest.goal}</p>
    <p><b>Clue:</b> ${state.clueRead ? state.quest.clue : 'Read the clue-stone (i) by the trailhead — it tells the truth.'}</p>
    <p class="stats">HP <b>${Math.max(0, p.hp)}/${p.maxHp}</b> · Level ${p.level} (XP ${p.xp}) · Draughts ${p.potions} (Q) · Stones ${p.stones} (F) · Dash ${p.dashReady ? 'ready (Space)' : 'spent'}</p>
    <p><b>Gear:</b> ${gear}</p>
    <div class="intents"><b>Enemy intents</b> — choose before you move:
      ${foes.length ? foes.map((f) => `<div><span class="foe ${FOE_CLASS[f.kind]}">${f.ch}</span> ${f.name} (HP ${f.hp}): ${f.intent}</div>`).join('') : '<div>No foe in sight. The pass is quiet — for now.</div>'}
    </div>
    <div class="log">${state.log.slice(-7).map((l) => `<div>${l}</div>`).join('')}</div>
    <p class="keys">Move <b>arrows/WASD</b> (bump to fight) · <b>.</b> wait · <b>B</b> brace · <b>F</b> throw stone · <b>Space</b> dash · <b>Q</b> draught · <b>R</b> retry seed · <b>N</b> new seed</p>
    <p class="credits">Original ASCII art drawn in code — no external assets. Death is permanent.</p>`;

  if (state.phase === 'won' || state.phase === 'dead') {
    const out = outcomeText(state);
    els.overlay.innerHTML = `<div class="card"><h2>${out.title}</h2>${out.lines.map((l) => `<p>${l}</p>`).join('')}<p><b>R</b> retry seed ${state.seed} · <b>N</b> new mountain</p></div>`;
    els.overlay.style.display = 'flex';
  } else {
    els.overlay.style.display = 'none';
  }
}
