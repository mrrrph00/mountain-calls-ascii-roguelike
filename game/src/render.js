// Rendering: the map reads at a glance — @ is you, letters are
// enemies with their intents listed beside the map, ! is gear.

import { W, H, REGION_NAMES } from './world.js';
import { nearestEnemy } from './combat.js';

const COLORS = {
  '@': '#ffd75e', '#': '#5b6b7f', '.': '#8fa3b8', '+': '#7ee787',
  '<': '#7ee787', '!': '#ffa657', 'o': '#d2a8ff', 'p': '#ff7b72',
  '*': '#ffd75e', '&': '#d2a8ff', 'B': '#ff5555', 'w': '#ff9e64',
  'g': '#a5d6a7', 's': '#79c0ff', 'r': '#c9d1d9', '~': '#388bfd',
  '^': '#a5f3fc', ':': '#b08968', '%': '#d2a8ff', '=': '#ffa657',
};

export function render(state, els) {
  const region = state.world.regions[state.region];
  els.title.textContent = 'WHEN THE MOUNTAIN CALLS';
  els.quest.innerHTML =
    `<b>Quest (seed ${state.world.seed}):</b> ${state.world.quest.title}<br>` +
    `<span class="clue">${state.world.quest.clue}</span><br>` +
    `<span>${state.settled
      ? 'Quest settled — the pass has changed behind you. Return to region 1 and step on &lt;.'
      : state.world.quest.objective}</span>`;

  els.map.innerHTML = mapHtml(state, region);
  els.regions.innerHTML = regionsHtml(state);
  els.status.innerHTML = statusHtml(state, region);
  els.log.innerHTML = state.log.slice(-7).map((line) => `<div>${line}</div>`).join('');
  els.banner.innerHTML = bannerHtml(state);
}

function mapHtml(state, region) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      let glyph = region.grid[y][x];
      const item = region.items.find((i) => i.x === x && i.y === y);
      if (item) glyph = item.glyph;
      if (region.objective && region.objective.x === x && region.objective.y === y
          && !state.settled) glyph = region.objective.glyph;
      const enemy = region.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);
      if (enemy) glyph = enemy.glyph;
      if (state.x === x && state.y === y) glyph = '@';
      const color = COLORS[glyph] || '#c9d1d9';
      row += `<span style="color:${color}">${glyph}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function regionsHtml(state) {
  const cells = REGION_NAMES.map((name, i) => {
    const here = i === state.region;
    const done = state.settled && i > state.region;
    const mark = here ? '@' : done ? 'x' : String(i + 1);
    return `<span class="${here ? 'here' : ''}" title="${name}">[${mark} ${name.split(' ')[0]}]</span>`;
  });
  return `<b>Nine regions:</b> ${cells.join(' ')}` +
    `<br>Now: <b>${state.region + 1}. ${REGION_NAMES[state.region]}</b>` +
    (state.world.regions[state.region].changed ? ' — <span class="warn">storm-changed on the way back</span>' : '');
}

function statusHtml(state, region) {
  const gear = [...state.gear].join(', ') || 'none yet';
  const near = nearestEnemy(state, region);
  const intents = region.enemies
    .filter((e) => e.hp > 0)
    .map((e) => `<div><span style="color:${COLORS[e.glyph]}">${e.glyph}</span> ${e.name} HP ${e.hp}/${e.maxHp} — <i>${e.intent}</i></div>`)
    .join('') || '<div>No enemies here. Breathe.</div>';
  return (
    `<div><b>HP</b> ${state.hp}/${state.maxHp} &nbsp; <b>Turn</b> ${state.turn} &nbsp; ` +
    `<b>Stones</b> ${state.stones} &nbsp; <b>Potions</b> ${state.potions}</div>` +
    `<div><b>Gear:</b> ${gear}</div>` +
    `<div class="tactics"><b>Your move:</b> arrows/WASD step or bump-attack · ` +
    `<b>T</b> throw stone${near ? ` at ${near.enemy.name}` : ''} · <b>B</b> brace (-2 dmg) · ` +
    `<b>Q</b> drink potion · <b>.</b> wait</div>` +
    `<div><b>Enemy intents:</b>${intents}</div>` +
    `<div class="legend">Legend: @ you · # rock · + door · &lt; exit · ! gear · o stones · p potion · ` +
    `~ meltwater · ^ ice · : scree · % dark · = bridge</div>`
  );
}

function bannerHtml(state) {
  if (state.over === 'dead') {
    return `<div class="end dead">☠ DEATH ENDS THE RUN — you fell in ${REGION_NAMES[state.region]} ` +
      `on turn ${state.turn}. The mountain keeps its secret. Press R for a new seed.</div>`;
  }
  if (state.over === 'won') {
    return `<div class="end won">★ THE MOUNTAIN ANSWERED — quest settled and the pass crossed back ` +
      `in ${state.turn} turns with ${state.hp} HP left. Press R for a new seed.</div>`;
  }
  return '';
}
