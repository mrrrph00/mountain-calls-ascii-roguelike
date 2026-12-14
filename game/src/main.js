// When the Mountain Calls — an original ASCII roguelike.
// One @ adventurer crosses nine seeded regions on keyboard turns,
// settles the seed's quest, then walks a changed pass back home.

import { buildWorld, changePass, W, H, GATES } from './world.js';
import { enemyTurn, intentFor, walkable, nearestEnemy } from './combat.js';
import { makeRng } from './random.js';
import { render } from './render.js';

const els = Object.fromEntries(
  ['title', 'quest', 'map', 'regions', 'status', 'log', 'banner']
    .map((id) => [id, document.getElementById(id)]));

let state;

export function newRun(seed) {
  const world = buildWorld(seed);
  state = {
    world, region: 0, x: 1, y: Math.floor(H / 2),
    hp: 20, maxHp: 20, turn: 0, stones: 3, potions: 1,
    gear: new Set(), bracing: false, settled: false, over: null,
    rng: makeRng(`return-${seed}`),
    log: [
      `Seed ${seed}: ${world.quest.title}.`,
      world.quest.clue,
      'Gear gates the danger: lantern, rope, ice axe and ward charm lie in the pass.',
      'Every enemy shows its intent — strike, throw, brace or step away.',
    ],
  };
  refreshIntents();
  render(state, els);
  return state;
}

function refreshIntents() {
  const region = state.world.regions[state.region];
  for (const enemy of region.enemies) enemy.intent = intentFor(enemy, state);
}

function say(line) {
  state.log.push(line);
}

function endTurn() {
  state.turn += 1;
  const region = state.world.regions[state.region];
  for (const line of enemyTurn(state, region)) say(line);
  if (state.hp <= 0 && !state.over) {
    state.hp = 0;
    state.over = 'dead';
    say('Death ends the run.');
  }
  refreshIntents();
  render(state, els);
}

function move(dx, dy) {
  if (state.over) return;
  const region = state.world.regions[state.region];
  const nx = state.x + dx;
  const ny = state.y + dy;
  const enemy = region.enemies.find((e) => e.hp > 0 && e.x === nx && e.y === ny);
  if (enemy) {
    const dmg = state.gear.has('sword') ? 5 : 3;
    enemy.hp -= dmg;
    say(`You strike the ${enemy.name} for ${dmg} (${Math.max(enemy.hp, 0)} HP left).`);
    if (enemy.hp <= 0) {
      say(`The ${enemy.name} is driven off.`);
      if (enemy.glyph === 'B') settleQuest();
    }
    endTurn();
    return;
  }
  const cell = region.grid[ny]?.[nx];
  if (cell === undefined || cell === '#') {
    say('Rock. The pass does not go that way.');
    render(state, els);
    return;
  }
  const gate = GATES.find((g) => g.region === state.region && g.glyph === cell);
  if (gate && !state.gear.has(gate.gear)) {
    say(`The ${gate.name} (${cell}) needs the ${gate.gearName} — find it earlier in the pass.`);
    render(state, els);
    return;
  }
  state.x = nx;
  state.y = ny;
  if (cell === '+') {
    if (nx === W - 1 && state.region < 8) {
      state.region += 1;
      state.x = 1;
      say(`You enter region ${state.region + 1}: ${state.world.regions[state.region].name}.`);
    } else if (nx === 0 && state.region > 0) {
      state.region -= 1;
      state.x = W - 2;
      say(`Back into region ${state.region + 1}: ${state.world.regions[state.region].name}` +
        (state.settled ? ' — storm-changed since you passed.' : '.'));
    }
  }
  if (cell === '<' && state.region === 0) {
    if (state.settled) {
      state.over = 'won';
      say('You step off the trailhead. The mountain lets you go.');
      render(state, els);
      return;
    }
    say('The exit home. Not yet — the quest is unsettled.');
  }
  if (cell === '~' && !state.gear.has('rope')) {
    state.hp -= 1;
    say('Meltwater soaks you to the bone: -1 HP. A rope would help.');
  }
  if (cell === '^' && !state.gear.has('axe') && state.rng.chance(0.4)) {
    state.hp -= 1;
    say('You slip on ice: -1 HP. An ice axe would bite here.');
  }
  if (cell === ':') say('Scree shifts underfoot — enemies hear you coming.');
  pickUp();
  checkObjective();
  endTurn();
}

function pickUp() {
  const region = state.world.regions[state.region];
  const index = region.items.findIndex((i) => i.x === state.x && i.y === state.y);
  if (index < 0) return;
  const [item] = region.items.splice(index, 1);
  if (item.gear === 'stones') {
    state.stones += 3;
    say('Picked up throwing stones x3. T throws one — range beats teeth.');
  } else if (item.gear === 'potion') {
    state.potions += 1;
    say('Picked up a pine potion. Q drinks it (+6 HP).');
  } else {
    state.gear.add(item.gear);
    say(`Gear found: ${item.name}! It opens what blocked you.`);
  }
}

function checkObjective() {
  const region = state.world.regions[state.region];
  const objective = region.objective;
  if (!objective || state.settled) return;
  if (state.x !== objective.x || state.y !== objective.y) return;
  const kind = state.world.quest.kind;
  if (kind === 'relic') {
    say('You lift the Sun Relic. Somewhere below, the storm wakes.');
    settleQuest();
  } else if (kind === 'curse') {
    if (state.gear.has('charm')) {
      say('The ward charm hums; you ring the curse bell silent.');
      settleQuest();
    } else {
      say('The curse bell repels you — the ward charm is required.');
    }
  } else {
    say('The beast dens here. Bait its charge onto thin ice (^).');
  }
}

function settleQuest() {
  if (state.settled) return;
  state.settled = true;
  changePass(state.world, state.rng);
  say('QUEST SETTLED. Avalanche and storm rewrite the pass behind you — walk it back changed.');
}

function throwStone() {
  if (state.over) return;
  const region = state.world.regions[state.region];
  const near = nearestEnemy(state, region);
  if (state.stones <= 0) { say('No stones left.'); render(state, els); return; }
  if (!near || near.dist > 5) { say('No enemy in throwing range (5).'); render(state, els); return; }
  state.stones -= 1;
  near.enemy.hp -= 3;
  say(`Stone hits the ${near.enemy.name} for 3 (${Math.max(near.enemy.hp, 0)} HP left) — no teeth involved.`);
  if (near.enemy.hp <= 0) {
    say(`The ${near.enemy.name} is driven off.`);
    if (near.enemy.glyph === 'B') settleQuest();
  }
  endTurn();
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  const dirs = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (dirs[key]) { event.preventDefault(); move(...dirs[key]); }
  else if (key === 't') throwStone();
  else if (key === 'b') { state.bracing = true; say('You brace behind your pack (-2 damage this turn).'); endTurn(); }
  else if (key === 'q') {
    if (state.potions > 0 && state.hp < state.maxHp) {
      state.potions -= 1;
      state.hp = Math.min(state.maxHp, state.hp + 6);
      say('Pine potion: +6 HP.');
    } else say('No potion to drink, or already hale.');
    endTurn();
  }
  else if (key === '.') { say('You wait and watch their intents.'); endTurn(); }
  else if (key === 'r') newRun(String(Math.floor(Math.random() * 90000) + 1000));
});

const params = new URLSearchParams(location.search);
newRun(params.get('seed') || '7');

// Screenshot stages: real mid-encounter states of this same game,
// pinned for the dossier cover and panels (also handy for
// playtesting). Each drops you beside a living enemy with HP spent
// and turns played, so the red danger tiles and the priced choice
// are what the cover actually shows.
function standBeside(glyph) {
  const region = state.world.regions[state.region];
  const foe = region.enemies.find((e) => e.hp > 0 && e.glyph === glyph)
    || region.enemies.find((e) => e.hp > 0);
  if (!foe) return;
  for (const [ox, oy] of [[-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, 1]]) {
    const x = foe.x + ox;
    const y = foe.y + oy;
    if (region.grid[y]?.[x] && region.grid[y][x] !== '#'
        && !region.enemies.some((e) => e.hp > 0 && e.x === x && e.y === y)) {
      state.x = x;
      state.y = y;
      return;
    }
  }
}

window.__stage = (n) => {
  if (n === 1) {
    // Cover: an ordinary encounter at its decision point.
    newRun('7');
    state.gear.add('lantern'); state.gear.add('rope'); state.gear.add('sword');
    state.region = 5;
    state.hp = 14;
    state.turn = 37;
    state.stones = 2;
    standBeside('w');
    say('Scree Fields: the wolf lunged for 2 — you stand on its red ×.');
    say('Strike for 5, throw a stone, brace, or step off the red?');
  } else if (n === 2) {
    newRun('7');
    state.gear.add('lantern');
    state.region = 3;
    state.hp = 17;
    state.turn = 18;
    standBeside('g');
    say('Lantern Hollow: the storm lantern opens the dark (%) ahead.');
    say('The goblin throws if you stay in range — gear and ground decide.');
  } else if (n === 3) {
    newRun('7');
    state.gear.add('lantern'); state.gear.add('rope');
    state.gear.add('axe'); state.gear.add('charm'); state.gear.add('sword');
    state.region = 8;
    state.hp = 11;
    state.turn = 64;
    standBeside('s');
    say('Summit Shrine: every gate behind you, the curse bell (&) ahead.');
    say('The ward charm in your pack is what lets you ring it silent.');
  } else if (n === 4) {
    newRun('7');
    state.gear.add('lantern'); state.gear.add('rope'); state.gear.add('axe');
    state.gear.add('charm'); state.gear.add('sword');
    settleQuest();
    state.region = 4;
    state.hp = 9;
    state.turn = 81;
    standBeside('w');
    say('Quest settled — avalanche rewrote the pass behind you.');
    say('Storm-changed regions and fresh enemies guard the walk home.');
  }
  refreshIntents();
  render(state, els);
  return state;
};
window.__state = () => state;
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) window.__stage(shot);
