// shots.js — deterministic screenshot scenes (?shot=encounter|quest|
// return|end). Each scene arranges a real run state — same world gen,
// same foes, same intents — so the screenshots show the game itself:
// a tactical encounter, the quest and clue, the changed return pass,
// and the run's outcome.
import { makeFoe, planIntent } from './enemies.js';
import { regionAt } from './world.js';

function clearAround(state, x, y, r = 4) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const tx = x + dx, ty = y + dy;
    if (tx > 0 && ty > 0 && tx < 56 && ty < 32 && state.tiles[ty][tx] !== '#') {
      if (!['<', 'i', '*', 'O'].includes(state.tiles[ty][tx])) state.tiles[ty][tx] = '.';
    }
  }
  state.foes = state.foes.filter((f) => Math.abs(f.x - x) + Math.abs(f.y - y) > r + 2);
  state.items = state.items.filter((i) => Math.abs(i.x - x) + Math.abs(i.y - y) > 2);
}

export function applyShot(state, shot) {
  const p = state.player;
  if (shot === 'quest') {
    p.x += 3; // stand on the clue-stone
    state.clueRead = true;
    state.turn = 3;
    state.log = [
      `Seed ${state.seed}. Quest: ${state.quest.title}.`,
      state.quest.clue,
      'Nine regions climb to the summit. Gear found early opens danger later.',
    ];
  } else if (shot === 'encounter') {
    // A pine-shelf ambush: archer aiming, wolf set to lunge, brute
    // winding up — brace, sidestep, stone or dash? That is the choice.
    p.x = 28; p.y = 27;
    clearAround(state, p.x, p.y, 6);
    state.tiles[p.y - 1][p.x + 2] = 'T';
    state.tiles[p.y + 1][p.x + 2] = 'T';
    state.tiles[p.y][p.x - 3] = '^';
    let id = 900;
    const wolf = makeFoe(id++, 'wolf', p.x + 2, p.y, 1);
    const archer = makeFoe(id++, 'archer', p.x + 6, p.y - 1, 1);
    const brute = makeFoe(id++, 'brute', p.x - 4, p.y, 1);
    brute.windup = { dx: 1, dy: 0, label: 'charges' };
    state.foes.push(wolf, archer, brute);
    p.gear.add('shears');
    p.hp = 19; p.level = 2; p.xp = 4; p.stones = 4; p.potions = 2;
    state.clueRead = true;
    state.turn = 41;
    state.log = [
      'The scree brute paws the ground, winding up a charge!',
      'A wolf crouches to lunge; a thorn archer is aiming.',
      'Sidestep the lines, brace the arrow, stone the wolf — or dash for high ground (^).',
    ];
  } else if (shot === 'return') {
    // Objective settled; the pass has changed behind you.
    p.x = 28; p.y = 16;
    clearAround(state, p.x, p.y, 5);
    state.objectiveDone = true;
    state.changed = true;
    state.phase = 'return';
    state.clueRead = true;
    for (const g of ['shears', 'crampons', 'lantern']) p.gear.add(g);
    p.hp = 14; p.level = 4; p.kills = 7;
    state.turn = 132;
    let buried = 0;
    for (let y = 1; y < 32 && buried < 110; y++) for (let x = 1; x < 56 && buried < 110; x++) {
      if ((state.tiles[y][x] === '.' || state.tiles[y][x] === ':') &&
          Math.abs(x - p.x) + Math.abs(y - p.y) > 5 && (x * 7 + y * 13) % 9 === 0) {
        state.tiles[y][x] = '#';
        buried++;
      }
    }
    let id = 950;
    state.foes.push(makeFoe(id++, 'wolf', p.x - 4, p.y + 1, regionAt(p.x, p.y)));
    state.foes.push(makeFoe(id++, 'wraith', p.x + 4, p.y - 2, regionAt(p.x, p.y)));
    state.log = [
      'Quest settled — but THE PASS CHANGES: avalanche, storm, fresh predators behind you.',
      'Old paths are buried. Fight or slip back to the trailhead (<).',
    ];
  } else if (shot === 'end') {
    state.objectiveDone = true;
    state.changed = true;
    state.phase = 'won';
    state.clueRead = true;
    for (const g of ['shears', 'crampons', 'lantern', 'rope']) p.gear.add(g);
    p.level = 5; p.kills = 11; p.hp = 9;
    state.turn = 187;
    state.log = ['You reach the trailhead alive. Quest complete.'];
  }
  for (const foe of state.foes) if (foe.hp > 0) planIntent(state, foe);
  // Keep telegraphed windups visible after intent refresh.
  for (const foe of state.foes) if (foe.windup) foe.intent = 'CHARGING next turn — sidestep!';
  return state;
}
