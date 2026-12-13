// game.js — run state and turn rules: keyboard turns, bump combat,
// brace / stone / dash / draught choices, gear-gated hazards, XP and
// levels, permadeath, and the pass changing behind you on the return.
import { buildWorld, regionAt, REGION_NAMES, QUESTS, GEAR_INFO, GATES, isSolid, lineOfSight } from './world.js';
import { spawnEnemies, makeFoe, planIntent, actFoe } from './enemies.js';
import { makeRng } from './rng.js';

export function newRun(seedText) {
  const world = buildWorld(seedText);
  const rng = makeRng(seedText + ':run');
  const state = {
    seed: world.seed,
    questKind: world.questKind,
    quest: QUESTS[world.questKind],
    tiles: world.tiles,
    items: world.items,
    objective: world.objective,
    foes: spawnEnemies(world, rng),
    rng,
    turn: 0,
    phase: 'climb', // climb -> return (pass changed) -> won | dead
    changed: false,
    clueRead: false,
    objectiveDone: false,
    log: [
      `Seed ${world.seed}. Quest: ${QUESTS[world.questKind].title}.`,
      'Read the clue-stone (i), gather gear, climb nine regions to the summit.',
    ],
    player: {
      x: world.start[0], y: world.start[1],
      hp: 24, maxHp: 24, xp: 0, level: 1,
      potions: 1, stones: 3, gear: new Set(),
      bracing: false, dashReady: true, kills: 0,
    },
    hurtPlayer(dmg, source) {
      if (dmg <= 0) { this.log.push(`Your brace turns the ${source}'s blow aside.`); return; }
      this.player.hp -= dmg;
      this.log.push(`You take ${dmg} damage from the ${source}. (HP ${Math.max(0, this.player.hp)}/${this.player.maxHp})`);
      if (this.player.hp <= 0 && this.phase !== 'dead') {
        this.phase = 'dead';
        this.log.push(`Death ends the run on turn ${this.turn}. The mountain keeps you.`);
      }
    },
  };
  refreshIntents(state);
  return state;
}

export function playerRegion(state) {
  return regionAt(state.player.x, state.player.y);
}
export function regionLabel(state) {
  const r = playerRegion(state);
  return `Region ${r + 1}/9 — ${REGION_NAMES[r]}`;
}
function refreshIntents(state) {
  for (const foe of state.foes) if (foe.hp > 0) planIntent(state, foe);
}
export function nearbyFoes(state) {
  const p = state.player;
  return state.foes
    .filter((f) => f.hp > 0 && Math.abs(f.x - p.x) + Math.abs(f.y - p.y) <= 9 &&
      lineOfSight(state.tiles, f.x, f.y, p.x, p.y))
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)));
}

function gainXp(state, xp) {
  const p = state.player;
  p.xp += xp;
  const need = p.level * 6;
  if (p.xp >= need) {
    p.xp -= need;
    p.level++;
    p.maxHp += 4;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    state.log.push(`Level ${p.level}! Max HP ${p.maxHp}, wounds knit (+8 HP).`);
  }
}

function attack(state, foe) {
  const p = state.player;
  let dmg = 3 + p.level + state.rng.int(0, 2);
  if (state.tiles[p.y][p.x] === '^') dmg += 2; // high ground
  if (p.gear.has('blade')) dmg += foe.kind === 'beast' ? 6 : 3;
  foe.hp -= dmg;
  state.log.push(`You strike the ${foe.name} for ${dmg}.${state.tiles[p.y][p.x] === '^' ? ' High ground!' : ''}`);
  if (foe.hp <= 0) {
    p.kills++;
    state.log.push(`The ${foe.name} falls. (+${foe.xp} XP)`);
    gainXp(state, foe.xp);
    if (foe.kind === 'beast') completeObjective(state, 'The summit beast is driven out!');
  }
}

// The pass changes behind you: avalanche, storm and pursuit.
function changePass(state) {
  state.changed = true;
  state.phase = 'return';
  const rng = state.rng;
  let buried = 0;
  for (let y = 1; y < 32 && buried < 90; y++) {
    for (let x = 1; x < 56 && buried < 90; x++) {
      const ch = state.tiles[y][x];
      if ((ch === '.' || ch === ':') && rng.chance(0.055) &&
          Math.abs(x - state.player.x) + Math.abs(y - state.player.y) > 6) {
        state.tiles[y][x] = '#';
        buried++;
      }
    }
  }
  // Storm wolves den in regions you already crossed.
  let id = Math.max(...state.foes.map((f) => f.id)) + 1;
  for (const r of [1, 3, 5, 7]) {
    const foe = makeFoe(id++, r === 5 ? 'wraith' : 'wolf', 0, 0, r);
    const spots = [];
    for (let y = 1; y < 32; y++) for (let x = 1; x < 56; x++) {
      if (regionAt(x, y) === r && !isSolid(state.tiles, x, y)) spots.push([x, y]);
    }
    const [x, y] = spots[rng.int(0, spots.length - 1)];
    foe.x = x; foe.y = y;
    state.foes.push(foe);
  }
  state.log.push('THE PASS CHANGES: an avalanche buries old paths, a storm rises, and fresh predators den behind you. Return to the trailhead (<)!');
}

function completeObjective(state, line) {
  if (state.objectiveDone) return;
  state.objectiveDone = true;
  state.log.push(line);
  changePass(state);
}

function tileEffects(state) {
  const p = state.player;
  const ch = state.tiles[p.y][p.x];
  const r = playerRegion(state);
  const gate = GATES[r];
  if (ch === '%' && !p.gear.has('shears')) state.hurtPlayer(3, 'thorn wall');
  else if (ch === '%') state.log.push('Your shears cut a way through the thorns.');
  if (ch === '~' && !p.gear.has('crampons') && state.rng.chance(0.6)) {
    state.hurtPlayer(2, 'black ice');
    state.log.push('You slip on black ice — crampons would grip here.');
  }
  if (ch === '^' && r === 7 && !p.gear.has('rope') && state.rng.chance(0.5)) {
    state.hurtPlayer(3, 'ridge wind');
    state.log.push('Ridge wind tears at you — a rope would anchor you.');
  }
  if (gate && gate.hazard === 'dark' && !p.gear.has('lantern')) {
    state.log.push('Mine dark: you can barely see. A storm lantern (region 4) would light this.');
  }
  // Pickups.
  const idx = state.items.findIndex((i) => i.x === p.x && i.y === p.y);
  if (idx >= 0) {
    const item = state.items.splice(idx, 1)[0];
    if (item.kind === 'gear') {
      p.gear.add(item.gear);
      state.log.push(`Gear found: ${item.name} — ${GEAR_INFO[item.gear].blurb}.`);
    } else if (item.kind === 'potion') {
      p.potions++;
      state.log.push('Picked up a healing draught (Q to drink).');
    } else {
      p.stones += 3;
      state.log.push('Picked up throwing stones (F to throw: stuns and distracts).');
    }
  }
  if (ch === 'i' && !state.clueRead) {
    state.clueRead = true;
    state.log.push(state.quest.clue);
  }
  // Objective tiles.
  if (p.x === state.objective.x && p.y === state.objective.y) {
    if (state.questKind === 'relic') {
      state.tiles[p.y][p.x] = '.';
      completeObjective(state, 'You take the Sun Relic! Now get it down the mountain.');
    } else if (state.questKind === 'curse') {
      if (p.gear.has('bell')) {
        state.tiles[p.y][p.x] = '.';
        completeObjective(state, 'You ring the ward bell — the curse breaks like ice on the tarn!');
      } else {
        state.log.push('The cursed shrine hums. Only a ward bell (region 7) can break it.');
      }
    }
  }
  if (ch === '<') {
    if (state.objectiveDone) {
      state.phase = 'won';
      state.log.push(`You reach the trailhead alive on turn ${state.turn}. Quest complete: ${state.quest.title}.`);
    } else {
      state.log.push('The trailhead. Leaving now abandons the quest — climb on.');
    }
  }
}

// One keyboard turn. action: {type:'move',dx,dy} | wait | brace |
// stone | potion | dash (arms a two-tile move).
export function takeTurn(state, action) {
  if (state.phase === 'dead' || state.phase === 'won') return state;
  const p = state.player;
  const wasBracing = p.bracing;
  p.bracing = false;
  if (action.type === 'dash') {
    if (!p.dashReady) { state.log.push('Dash is spent — it returns after a quiet turn.'); return state; }
    state.dashArmed = true;
    state.log.push('You coil to dash: your next move covers two tiles.');
    return state; // arming a dash is free; the move spends the turn
  }
  state.turn++;
  if (action.type === 'move') {
    const steps = state.dashArmed ? 2 : 1;
    state.dashArmed = false;
    if (steps === 2) p.dashReady = false;
    for (let s = 0; s < steps; s++) {
      const nx = p.x + action.dx, ny = p.y + action.dy;
      const foe = state.foes.find((f) => f.hp > 0 && f.x === nx && f.y === ny);
      if (foe) { attack(state, foe); break; }
      if (isSolid(state.tiles, nx, ny)) {
        state.log.push(state.tiles[ny]?.[nx] === 'T' ? 'Pines block you — and break archer sight-lines.' : 'Rock blocks you.');
        break;
      }
      p.x = nx; p.y = ny;
      tileEffects(state);
      if (state.phase === 'dead' || state.phase === 'won') break;
    }
  } else if (action.type === 'wait') {
    p.dashReady = true;
    state.log.push('You wait, watching their intents.');
  } else if (action.type === 'brace') {
    p.bracing = true;
    state.log.push('You brace: arrows and blows land soft this turn.');
  } else if (action.type === 'potion') {
    if (p.potions > 0 && p.hp < p.maxHp) {
      p.potions--;
      const heal = Math.min(10, p.maxHp - p.hp);
      p.hp += heal;
      state.log.push(`You drink a draught (+${heal} HP).`);
    } else state.log.push(p.potions ? 'Already at full health.' : 'No draughts left.');
  } else if (action.type === 'stone') {
    const targets = nearbyFoes(state);
    if (p.stones > 0 && targets.length) {
      p.stones--;
      const foe = targets[0];
      foe.stun = 2;
      foe.windup = null;
      state.log.push(`Your stone cracks the ${foe.name}'s skull — stunned for 2 turns!`);
    } else state.log.push(p.stones ? 'No foe in sight to stone.' : 'No stones left.');
  }
  if (state.phase !== 'dead' && state.phase !== 'won') {
    for (const foe of state.foes) {
      if (foe.hp > 0) state.log.push(...actFoe(state, foe, state.rng));
      if (state.phase === 'dead') break;
    }
  }
  if (wasBracing) p.bracing = false;
  state.log = state.log.slice(-40);
  refreshIntents(state);
  return state;
}

export function outcomeText(state) {
  const p = state.player;
  const questLine = state.objectiveDone ? `${state.quest.title} — done` : `${state.quest.title} — unfinished`;
  return {
    title: state.phase === 'won' ? 'THE MOUNTAIN LETS YOU GO' : state.phase === 'dead' ? 'THE MOUNTAIN KEEPS YOU' : '',
    lines: [
      `Seed ${state.seed} · ${questLine}`,
      `Turns ${state.turn} · Level ${p.level} · Foes felled ${p.kills}`,
      `Gear carried: ${[...p.gear].map((g) => GEAR_INFO[g].name).join(', ') || 'none'}`,
      state.phase === 'won'
        ? 'You crossed nine regions, settled the quest, and came back through a changed pass.'
        : 'Death is permanent. Press R to retry this seed, N for a new mountain.',
    ],
  };
}
