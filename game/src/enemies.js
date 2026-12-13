// enemies.js — the pass's inhabitants and their tactical habits. Every
// ordinary encounter is a choice because each kind telegraphs what it
// will do next: wolves lunge in a line, archers aim (cover breaks the
// shot), brutes wind up a charge you can sidestep, wraiths drift
// through rock, and the summit beast guards the objective.
import { REGION_CELLS, RW, RH, isSolid, lineOfSight } from './world.js';

export const KINDS = {
  wolf:   { ch: 'w', name: 'ridge wolf', hp: 6, dmg: 2, xp: 2, speed: 1 },
  archer: { ch: 'a', name: 'thorn archer', hp: 5, dmg: 3, xp: 3, speed: 1 },
  brute:  { ch: 'G', name: 'scree brute', hp: 14, dmg: 5, xp: 5, speed: 1 },
  wraith: { ch: 'W', name: 'mine wraith', hp: 8, dmg: 3, xp: 4, speed: 1 },
  beast:  { ch: 'B', name: 'summit beast', hp: 30, dmg: 6, xp: 12, speed: 1 },
};
const SPAWNS = [
  ['wolf'], ['wolf', 'archer'], ['wolf', 'brute'],
  ['archer', 'wolf'], ['wolf', 'archer', 'brute'], ['wraith', 'wraith', 'archer'],
  ['brute', 'archer'], ['wolf', 'wolf', 'brute'], ['archer', 'brute'],
];

export function spawnEnemies(world, rng) {
  const foes = [];
  let id = 1;
  for (let r = 0; r < 9; r++) {
    const [cx, cy] = REGION_CELLS[r];
    for (const kind of SPAWNS[r]) {
      for (let tries = 0; tries < 200; tries++) {
        const x = cx * RW + rng.int(2, RW - 3);
        const y = cy * RH + rng.int(2, RH - 3);
        const nearStart = r === 0 && Math.abs(x - world.start[0]) + Math.abs(y - world.start[1]) < 7;
        if (nearStart || isSolid(world.tiles, x, y)) continue;
        if (foes.some((f) => f.x === x && f.y === y)) continue;
        foes.push(makeFoe(id++, kind, x, y, r));
        break;
      }
    }
  }
  if (world.questKind === 'beast') {
    foes.push(makeFoe(id++, 'beast', world.objective.x, world.objective.y, 8));
  }
  return foes;
}

export function makeFoe(id, kind, x, y, region) {
  const base = KINDS[kind];
  return {
    id, kind, ch: base.ch, name: base.name, x, y, region,
    hp: base.hp, maxHp: base.hp, dmg: base.dmg, xp: base.xp,
    stun: 0, intent: 'prowling', windup: null,
  };
}

const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Decide and describe the foe's next action. The intent text is shown
// to the player before they commit — that is the tactical choice.
export function planIntent(state, foe) {
  const p = state.player;
  const d = dist(foe, p);
  const los = lineOfSight(state.tiles, foe.x, foe.y, p.x, p.y);
  if (foe.stun > 0) { foe.intent = 'stunned'; foe.windup = null; return; }
  if (foe.windup) { foe.intent = foe.windup.label; return; }
  if (d > 9 || !los && d > 3) { foe.intent = 'prowling'; return; }
  if (foe.kind === 'archer') {
    foe.intent = los && d >= 2 && d <= 7 ? 'AIMING — break line of sight or brace' : 'repositioning for a shot';
  } else if (foe.kind === 'wolf') {
    const aligned = (foe.x === p.x || foe.y === p.y) && d === 2;
    foe.intent = aligned ? 'about to LUNGE in a line — sidestep' : d === 1 ? 'will bite' : 'circling to lunge';
  } else if (foe.kind === 'brute' || foe.kind === 'beast') {
    const aligned = (foe.x === p.x || foe.y === p.y) && d >= 2 && d <= 4;
    foe.intent = aligned ? 'winding up a CHARGE — sidestep the line' : d === 1 ? 'will smash' : 'closing in';
  } else if (foe.kind === 'wraith') {
    foe.intent = state.player.gear.has('bell') ? 'shrinking from your ward bell' : 'drifting through stone toward you';
  }
}

function stepToward(state, foe, tx, ty, throughWalls = false) {
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [foe.x + dx, foe.y + dy])
    .filter(([x, y]) => {
      if (x === state.player.x && y === state.player.y) return false;
      if (state.foes.some((f) => f.hp > 0 && f !== foe && f.x === x && f.y === y)) return false;
      return throughWalls ? (x > 0 && y > 0 && x < 56 && y < 32) : !isSolid(state.tiles, x, y);
    })
    .sort((a, b) => (Math.abs(a[0] - tx) + Math.abs(a[1] - ty)) - (Math.abs(b[0] - tx) + Math.abs(b[1] - ty)));
  if (options.length && Math.abs(options[0][0] - tx) + Math.abs(options[0][1] - ty) < Math.abs(foe.x - tx) + Math.abs(foe.y - ty)) {
    [foe.x, foe.y] = options[0];
    return true;
  }
  return false;
}

// Act one foe. Returns log lines; damage goes through state.hurtPlayer.
export function actFoe(state, foe, rng) {
  const p = state.player;
  const d = dist(foe, p);
  const los = lineOfSight(state.tiles, foe.x, foe.y, p.x, p.y);
  if (foe.stun > 0) { foe.stun--; return [`The ${foe.name} reels, stunned.`]; }
  // Resolve a telegraphed charge/lunge: it hits only if you stayed in line.
  if (foe.windup) {
    const { dx, dy, label } = foe.windup;
    foe.windup = null;
    let x = foe.x, y = foe.y, hit = false;
    for (let i = 0; i < 4; i++) {
      x += dx; y += dy;
      if (isSolid(state.tiles, x, y) && foe.kind !== 'wraith') break;
      if (x === p.x && y === p.y) { hit = true; break; }
      foe.x = x; foe.y = y;
    }
    if (hit) {
      state.hurtPlayer(foe.dmg + 2, foe.name);
      return [`The ${foe.name} ${label} into you!`];
    }
    return [`The ${foe.name} ${label} past you — you sidestepped it.`];
  }
  if (d > 9 || (!los && d > 3)) {
    if (rng.chance(0.4)) stepToward(state, foe, foe.x + rng.int(-1, 1), foe.y + rng.int(-1, 1), foe.kind === 'wraith');
    return [];
  }
  if (foe.kind === 'archer') {
    if (los && d >= 2 && d <= 7) {
      if (state.player.bracing) { state.hurtPlayer(1, foe.name); return [`An arrow thuds into your braced guard.`]; }
      state.hurtPlayer(foe.dmg, foe.name);
      return [`The thorn archer's arrow finds you.`];
    }
    if (d < 3) stepToward(state, foe, foe.x + (foe.x - p.x), foe.y + (foe.y - p.y));
    else stepToward(state, foe, p.x, p.y);
    return [];
  }
  if ((foe.kind === 'wolf' && d === 2 && (foe.x === p.x || foe.y === p.y)) ||
      ((foe.kind === 'brute' || foe.kind === 'beast') && d >= 2 && d <= 4 && (foe.x === p.x || foe.y === p.y) && los)) {
    foe.windup = {
      dx: Math.sign(p.x - foe.x), dy: Math.sign(p.y - foe.y),
      label: foe.kind === 'wolf' ? 'lunges' : 'charges',
    };
    foe.intent = foe.kind === 'wolf' ? 'LUNGING next turn — sidestep!' : 'CHARGING next turn — sidestep!';
    return [`The ${foe.name} ${foe.kind === 'wolf' ? 'crouches to lunge' : 'paws the ground, winding up a charge'}!`];
  }
  if (d === 1) {
    const dmg = state.player.bracing ? Math.max(0, foe.dmg - 3) : foe.dmg;
    state.hurtPlayer(dmg, foe.name);
    return [`The ${foe.name} hits you${state.player.bracing ? ' against your brace' : ''}.`];
  }
  stepToward(state, foe, p.x, p.y, foe.kind === 'wraith');
  return [];
}
