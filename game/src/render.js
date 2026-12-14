// Rendering: the map reads at a glance — @ is you, letters are
// enemies with their intents listed beside the map, ! is gear.

import { W, H, REGION_NAMES } from './world.js';
import { nearestEnemy, dangerTiles } from './combat.js';

// High-contrast palette: bright glyphs on near-black, with solid
// background blocks for the three things a glance must catch —
// you (gold), enemies (dark red) and telegraphed danger (red ×).
const COLORS = {
  '@': '#111111', '#': '#7d8ea3', '.': '#54677c', '+': '#3dff7a',
  '<': '#3dff7a', '!': '#ffb02e', 'o': '#e3b3ff', 'p': '#ff6b81',
  '*': '#ffe93d', '&': '#e3b3ff', 'B': '#ffffff', 'w': '#ff8c42',
  'g': '#69f0ae', 's': '#4dd8ff', 'r': '#f5f5f5', '~': '#35a7ff',
  '^': '#bffcff', ':': '#d9a05b', '%': '#e3b3ff', '=': '#ffb02e',
  '×': '#ff2e4d',
};
const BACKGROUNDS = {
  '@': '#ffd75e', '!': '#4a2f00', '*': '#4a4200', '&': '#3a1454',
  'B': '#8f1020', 'w': '#571f00', 'g': '#0d3d24', 's': '#06394d',
  'r': '#3d3d3d', '~': '#06283d', '^': '#0b3540', '%': '#2a0f45',
  '=': '#4a2f00', '+': '#063d1a', '<': '#063d1a',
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
  els.log.innerHTML = state.log.slice(-5).map((line) => `<div>${line}</div>`).join('');
  els.banner.innerHTML = bannerHtml(state);
}

function mapHtml(state, region) {
  const danger = dangerTiles(state, region);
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
      const isPlayer = state.x === x && state.y === y;
      if (isPlayer) glyph = '@';
      const threatened = danger.has(`${x},${y}`);
      // Bare floor inside a telegraph becomes a red ×; anything
      // standing on a threatened tile keeps its glyph on red.
      if (threatened && glyph === '.') glyph = '×';
      const color = COLORS[glyph] || '#f5f5f5';
      let bg = BACKGROUNDS[glyph];
      if (threatened && !isPlayer && !enemy) bg = '#5c0a18';
      if (threatened && isPlayer) bg = '#ff2e4d';
      const weight = '@!*&B×'.includes(glyph) || enemy ? ';font-weight:bold' : '';
      row += `<span style="color:${color}${bg ? `;background:${bg}` : ''}${weight}">${glyph}</span>`;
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
  const danger = dangerTiles(state, region);
  const myDanger = danger.get(`${state.x},${state.y}`);
  const filled = Math.max(0, Math.round((state.hp / state.maxHp) * 10));
  const hpBar = '█'.repeat(filled) + '░'.repeat(10 - filled);
  const intents = region.enemies
    .filter((e) => e.hp > 0)
    .map((e) => `<div><span style="color:${COLORS[e.glyph]};background:${BACKGROUNDS[e.glyph] || 'transparent'};font-weight:bold"> ${e.glyph} </span> ${e.name} HP ${e.hp}/${e.maxHp} — <i>${e.intent}</i></div>`)
    .join('') || '<div>No enemies here. Breathe.</div>';
  return (
    `<div><b>HP</b> <span class="hpbar">${hpBar}</span> ${state.hp}/${state.maxHp} &nbsp; <b>Turn</b> ${state.turn} &nbsp; ` +
    `<b>Stones</b> ${state.stones} &nbsp; <b>Potions</b> ${state.potions}</div>` +
    `<div><b>Gear:</b> ${gear}</div>` +
    choiceHtml(state, near, myDanger) +
    `<div><b>Enemy intents</b> (red <span class="danger-x">×</span> = hit if you end your turn there):${intents}</div>` +
    `<div class="legend">Legend: @ you · <span class="danger-x">× danger</span> · # rock · + door · &lt; exit · ! gear · o stones · p potion · ` +
    `~ meltwater · ^ ice · : scree · % dark · = bridge</div>`
  );
}

// The ordinary-encounter choice, priced out loud: each option names
// what it deals, what it costs and what it risks this exact turn.
function choiceHtml(state, near, myDanger) {
  if (state.over) return '';
  if (!near) {
    return `<div class="choice"><b>Your move:</b> cross to the green + door · ` +
      `gear (!) opens the gate ahead · Q potion · . wait</div>`;
  }
  const foe = near.enemy;
  const strike = state.gear.has('sword') ? 5 : 3;
  const options = [];
  if (near.dist === 1) {
    options.push(`<b>Strike</b> ${foe.glyph} for ${strike}${foe.hp <= strike ? ' — kills it, no reply' : `, take ${foe.dmg} back`}`);
  } else {
    options.push(`<b>Close in</b> on ${foe.glyph} (${near.dist} tiles) to strike for ${strike}`);
  }
  if (state.stones > 0 && near.dist <= 5) {
    options.push(`<b>T</b> throw stone: 3 dmg from safety, ${state.stones} left`);
  }
  if (myDanger !== undefined) {
    options.push(`<b>B</b> brace: this tile takes ${Math.max(0, myDanger - 2)} instead of ${myDanger}`);
    options.push(`<b>Step off the red ×</b>: dodge entirely, give up ground`);
  } else {
    options.push(`<b>B</b> brace (-2 dmg) if you must hold this tile`);
  }
  if (state.potions > 0 && state.hp <= state.maxHp - 6) {
    options.push(`<b>Q</b> potion +6 HP, but the turn still passes`);
  }
  const warn = myDanger !== undefined
    ? `<span class="danger-x">⚠ You stand on a red × — ending here costs ${myDanger} HP.</span><br>`
    : '';
  return `<div class="choice">${warn}<b>The choice:</b> ${options.join(' · ')}</div>`;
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
