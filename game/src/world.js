// world.js — the seeded mountain pass: nine connected regions in a
// snake, one quest per seed (relic, curse or beast), a true clue, and
// gear that gates the danger ahead. Pure data, no DOM.
import { makeRng } from './rng.js';

export const W = 57;
export const H = 33;
export const RW = 19; // region width  (3 across)
export const RH = 11; // region height (3 down)

export const REGION_NAMES = [
  'Trailhead Meadow', 'Pine Shelf', 'Scree Steps',
  'Thorn Hollow', 'Frozen Tarn', 'Old Mine Dark',
  'Ruined Watch', 'Knife Ridge', 'Summit Shrine',
];
// Snake order: region index (0-based) -> grid cell. The pass climbs
// left-to-right, folds back, then climbs to the summit.
export const REGION_CELLS = [
  [0, 2], [1, 2], [2, 2],
  [2, 1], [1, 1], [0, 1],
  [0, 0], [1, 0], [2, 0],
];
const THEMES = [
  { floor: '.', scatter: 'T', density: 0.05 },
  { floor: '.', scatter: 'T', density: 0.13 },
  { floor: ':', scatter: '^', density: 0.12 },
  { floor: '.', scatter: '%', density: 0.14 },
  { floor: '~', scatter: '^', density: 0.07 },
  { floor: '.', scatter: '#', density: 0.15 },
  { floor: ':', scatter: 'T', density: 0.08 },
  { floor: '^', scatter: '#', density: 0.1 },
  { floor: ':', scatter: '^', density: 0.08 },
];
// Gear gates: entering region R (0-based) is dangerous without the gear
// found two regions earlier. The gate hazard is real, not a locked door:
// you may force it and bleed, or detour for the gear and walk through.
export const GATES = {
  3: { gear: 'shears', hazard: '%', label: 'thorn wall', dmg: 3 },
  4: { gear: 'crampons', hazard: '~', label: 'black ice', dmg: 2 },
  5: { gear: 'lantern', hazard: 'dark', label: 'mine dark', dmg: 0 },
  7: { gear: 'rope', hazard: '^', label: 'knife ridge wind', dmg: 3 },
};
export const GEAR_INFO = {
  shears: { ch: '/', name: 'thorn shears', found: 1, blurb: 'cut thorn walls (region 4)' },
  crampons: { ch: ']', name: 'iron crampons', found: 2, blurb: 'grip black ice (region 5)' },
  lantern: { ch: 'L', name: 'storm lantern', found: 3, blurb: 'see in the mine dark (region 6)' },
  rope: { ch: '&', name: 'climbing rope', found: 5, blurb: 'cross the knife ridge (region 8)' },
  bell: { ch: 'b', name: 'ward bell', found: 6, blurb: 'breaks a curse; stuns wraiths' },
  blade: { ch: ')', name: 'summit blade', found: 6, blurb: '+3 damage, bites the beast' },
};

export const QUESTS = {
  relic: {
    title: 'Recover the relic',
    goal: 'Take the Sun Relic (*) from the Summit Shrine (region 9), then return to the trailhead (<).',
    clue: 'The clue-stone is true: the relic sleeps in region 9, and the pass will not let you leave quietly.',
  },
  curse: {
    title: 'Break the curse',
    goal: 'Ring the ward bell (b, region 7) at the cursed shrine (region 9), then return to the trailhead (<).',
    clue: 'The clue-stone is true: only a ward bell breaks the curse, and it hangs in region 7.',
  },
  beast: {
    title: 'Drive out the beast',
    goal: 'Slay the summit beast (B, region 9) — the summit blade (region 7) bites it — then return to the trailhead (<).',
    clue: 'The clue-stone is true: the beast dens in region 9 and fears the summit blade from region 7.',
  },
};

export function regionAt(x, y) {
  const cx = Math.min(2, Math.floor(x / RW));
  const cy = Math.min(2, Math.floor(y / RH));
  return REGION_CELLS.findIndex(([a, b]) => a === cx && b === cy);
}

export function buildWorld(seedText) {
  const rng = makeRng(seedText);
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const r = regionAt(x, y);
      const theme = THEMES[r];
      let ch = theme.floor;
      if (x % RW === 0 || y % RH === 0 || x === W - 1 || y === H - 1) ch = '#';
      else if (rng.chance(theme.density)) ch = theme.scatter;
      row.push(ch);
    }
    tiles.push(row);
  }
  const center = (r) => {
    const [cx, cy] = REGION_CELLS[r];
    return [cx * RW + 9, cy * RH + 5];
  };
  // Carve the pass: an L-path through region centres in snake order,
  // punching a gate gap in each shared border.
  const carve = (x, y, ch = '.') => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) tiles[y][x] = ch; };
  for (let r = 0; r < 9; r++) {
    const [x, y] = center(r);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) carve(x + dx, y + dy, THEMES[r].floor);
    if (r < 8) {
      const [nx, ny] = center(r + 1);
      let cx = x, cy = y;
      while (cx !== nx) { carve(cx, cy); carve(cx, cy + 1); cx += Math.sign(nx - cx); }
      while (cy !== ny) { carve(cx, cy); carve(cx + 1, cy); cy += Math.sign(ny - cy); }
      carve(nx, ny);
    }
  }
  // Gate hazards sit on the path where it enters a gated region.
  const gateTiles = [];
  for (const [rStr, gate] of Object.entries(GATES)) {
    const r = Number(rStr);
    if (gate.hazard === 'dark') continue;
    const [x, y] = center(r);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -1; dx <= 1; dx++) {
      tiles[y + dy][x + dx] = gate.hazard;
      gateTiles.push([x + dx, y + dy]);
    }
    carve(x, y, gate.hazard);
  }
  const start = center(0);
  tiles[start[1]][start[0] - 4] = '<'; // trailhead exit
  tiles[start[1]][start[0] + 3] = 'i'; // clue-stone
  const summit = center(8);
  const objective = { x: summit[0] + 3, y: summit[1], kind: questKind };
  tiles[objective.y][objective.x] = questKind === 'relic' ? '*' : questKind === 'curse' ? 'O' : '.';
  carve(objective.x, objective.y, tiles[objective.y][objective.x]);
  // Items: gear in its region, potions and stones scattered on floors.
  const items = [];
  const freeSpot = (r) => {
    const [cx, cy] = REGION_CELLS[r];
    for (let tries = 0; tries < 200; tries++) {
      const x = cx * RW + rng.int(2, RW - 3);
      const y = cy * RH + rng.int(2, RH - 3);
      if ('.:~'.includes(tiles[y][x]) && !items.some((i) => i.x === x && i.y === y)) return [x, y];
    }
    return center(r);
  };
  for (const [gear, info] of Object.entries(GEAR_INFO)) {
    if (gear === 'bell' && questKind !== 'curse') continue;
    if (gear === 'blade' && questKind !== 'beast') continue;
    const [x, y] = freeSpot(info.found);
    items.push({ x, y, kind: 'gear', gear, ch: info.ch, name: info.name });
  }
  for (let r = 0; r < 9; r++) {
    const [px, py] = freeSpot(r);
    items.push({ x: px, y: py, kind: 'potion', ch: '!', name: 'healing draught' });
    const [sx, sy] = freeSpot(r);
    items.push({ x: sx, y: sy, kind: 'stones', ch: ',', name: 'throwing stones' });
  }
  return { seed: String(seedText), questKind, tiles, items, start, objective, gateTiles, rngState: rng };
}

export const SOLID = new Set(['#', 'T']);
export function isSolid(tiles, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return true;
  return SOLID.has(tiles[y][x]);
}
export function blocksSight(tiles, x, y) {
  const ch = tiles[y]?.[x];
  return ch === '#' || ch === 'T';
}
export function lineOfSight(tiles, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  for (;;) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && blocksSight(tiles, x, y)) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
