// The mountain pass: nine connected regions in a 3x3 chain, one
// seeded quest at the far end, and gear that gates the danger.

import { makeRng } from './random.js';

export const W = 30;
export const H = 15;

export const REGION_NAMES = [
  'Trailhead Pines', 'Meltwater Ford', 'Goat Ledge',
  'Lantern Hollow', 'Wind Saddle', 'Scree Fields',
  'Frozen Stair', 'Echo Chasm', 'Summit Shrine',
];

// Each gate sits on the path into a later region; its gear is found
// two regions earlier, so the pass teaches before it tests.
export const GATES = [
  { region: 3, glyph: '%', name: 'dark hollow', gear: 'lantern', gearName: 'storm lantern' },
  { region: 5, glyph: '=', name: 'rope bridge', gear: 'rope', gearName: 'climbing rope' },
  { region: 6, glyph: '^', name: 'ice wall', gear: 'axe', gearName: 'ice axe' },
  { region: 7, glyph: '~', name: 'chasm crossing', gear: 'rope', gearName: 'climbing rope' },
];

export const QUESTS = [
  {
    kind: 'relic',
    title: 'Recover the Sun Relic',
    clue: 'True clue: the relic sleeps where meltwater sings, in the Summit Shrine (region 9), behind every gate.',
    objective: 'Take the Sun Relic (*) in region 9, then return to the trailhead exit (<) in region 1.',
    glyph: '*',
  },
  {
    kind: 'curse',
    title: 'Break the Hollow Curse',
    clue: 'True clue: the curse bell hangs in the Summit Shrine (region 9); only the ward charm lets you ring it silent.',
    objective: 'Ring the curse bell (&) in region 9 with the ward charm, then return to the trailhead exit (<).',
    glyph: '&',
  },
  {
    kind: 'beast',
    title: 'Drive Out the Pass Beast',
    clue: 'True clue: the beast dens in the Summit Shrine (region 9) and charges in straight lines; bait it onto thin ice.',
    objective: 'Defeat the Pass Beast (B) in region 9, then return to the trailhead exit (<).',
    glyph: 'B',
  },
];

const ENEMY_KINDS = [
  { glyph: 'w', name: 'pass wolf', hp: 6, dmg: 2, intent: 'lunges at you' },
  { glyph: 'g', name: 'scree goblin', hp: 5, dmg: 2, intent: 'throws a stone' },
  { glyph: 's', name: 'ice sprite', hp: 4, dmg: 3, intent: 'freezes the ground' },
  { glyph: 'r', name: 'ridge raven', hp: 3, dmg: 1, intent: 'dives for your pack' },
];

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const quest = QUESTS[Math.abs(Number(seed) || 0) % QUESTS.length];
  const regions = REGION_NAMES.map((name, index) =>
    buildRegion(rng, name, index, quest));
  return { seed: String(seed), quest, regions };
}

function buildRegion(rng, name, index, quest) {
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      row.push(edge ? '#' : rng.chance(0.10) ? '#' : '.');
    }
    grid.push(row);
  }
  // Carve a guaranteed winding path from west door to east door so
  // every region is always crossable, gates aside.
  let y = Math.floor(H / 2);
  for (let x = 1; x < W - 1; x++) {
    grid[y][x] = '.';
    if (rng.chance(0.45)) y = Math.max(1, Math.min(H - 2, y + rng.int(-1, 1)));
    grid[y][x] = '.';
  }
  grid[Math.floor(H / 2)][0] = index === 0 ? '<' : '+';
  grid[Math.floor(H / 2)][W - 1] = index === 8 ? '#' : '+';
  // Hazards the gear and tactics answer: thin ice, meltwater, scree.
  scatter(rng, grid, index >= 6 ? '^' : '~', index === 0 ? 0 : 5);
  scatter(rng, grid, ':', 4);

  const gate = GATES.find((g) => g.region === index);
  if (gate) {
    const gx = W - 4;
    for (let gy = 1; gy < H - 1; gy++) grid[gy][gx] = '#';
    grid[Math.floor(H / 2)][gx] = gate.glyph;
  }

  const items = [];
  const gearHere = GATES.filter((g) => g.region - 2 === index);
  for (const g of gearHere) {
    if (!items.some((i) => i.gear === g.gear)) {
      items.push(place(rng, grid, { glyph: '!', gear: g.gear, name: g.gearName }));
    }
  }
  if (index === 2) items.push(place(rng, grid, { glyph: '!', gear: 'charm', name: 'ward charm' }));
  if (index === 1 || index === 4) items.push(place(rng, grid, { glyph: '!', gear: 'sword', name: 'trail sword (+2 dmg)' }));
  if (index % 2 === 0) items.push(place(rng, grid, { glyph: 'o', gear: 'stones', name: 'throwing stones x3' }));
  items.push(place(rng, grid, { glyph: 'p', gear: 'potion', name: 'pine potion (heal 6)' }));

  const enemies = [];
  const count = index === 0 ? 1 : Math.min(2 + Math.floor(index / 2), 5);
  for (let i = 0; i < count; i++) {
    const kind = ENEMY_KINDS[rng.int(0, Math.min(index, ENEMY_KINDS.length - 1))];
    const spot = freeSpot(rng, grid);
    enemies.push({ ...kind, x: spot.x, y: spot.y, maxHp: kind.hp, intent: kind.intent });
  }

  let objective = null;
  if (index === 8) {
    objective = { x: W - 3, y: Math.floor(H / 2), glyph: quest.glyph };
    grid[objective.y][objective.x] = '.';
    if (quest.kind === 'beast') {
      enemies.push({
        glyph: 'B', name: 'Pass Beast', hp: 18, maxHp: 18, dmg: 4,
        intent: 'charges in a straight line', x: W - 5, y: Math.floor(H / 2),
      });
    }
  }
  return { name, index, grid, items, enemies, gate, objective, changed: false };
}

function scatter(rng, grid, glyph, count) {
  for (let i = 0; i < count; i++) {
    const spot = freeSpot(rng, grid);
    if (spot) grid[spot.y][spot.x] = glyph;
  }
}

function freeSpot(rng, grid) {
  for (let tries = 0; tries < 80; tries++) {
    const x = rng.int(2, W - 3);
    const y = rng.int(1, H - 2);
    if (grid[y][x] === '.') return { x, y };
  }
  return { x: 2, y: 2 };
}

function place(rng, grid, item) {
  const spot = freeSpot(rng, grid);
  return { ...item, x: spot.x, y: spot.y };
}

// The pass changes behind you: once the quest is settled, storm and
// avalanche rewrite every region for the walk back.
export function changePass(world, rng) {
  for (const region of world.regions) {
    region.changed = true;
    scatter(rng, region.grid, ':', 6);
    scatter(rng, region.grid, region.index >= 5 ? '^' : '~', 4);
    if (region.index > 0 && region.index < 8) {
      const kind = ENEMY_KINDS[rng.int(0, ENEMY_KINDS.length - 1)];
      const spot = freeSpot(rng, region.grid);
      region.enemies.push({ ...kind, x: spot.x, y: spot.y, maxHp: kind.hp });
    }
  }
}
