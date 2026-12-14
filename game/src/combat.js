// Ordinary encounters are the game: every enemy telegraphs its
// intent, so each turn is a choice — strike, throw, brace, use gear
// or step away — and the choice changes how the fight ends.

export function enemyTurn(state, region) {
  const log = [];
  for (const enemy of region.enemies) {
    if (enemy.hp <= 0) continue;
    const dx = Math.sign(state.x - enemy.x);
    const dy = Math.sign(state.y - enemy.y);
    const dist = Math.abs(state.x - enemy.x) + Math.abs(state.y - enemy.y);
    const braced = state.bracing;
    const hit = (dmg, what) => {
      const dealt = braced ? Math.max(0, dmg - 2) : dmg;
      state.hp -= dealt;
      log.push(`${enemy.name} ${what}: -${dealt} HP${braced ? ' (braced)' : ''}.`);
    };
    if (enemy.glyph === 'B' && (dx === 0 || dy === 0) && dist <= 5 && dist > 1) {
      // The beast charges in a straight line; sidestepping baits it
      // onto hazards, which is how a small adventurer beats it.
      let nx = enemy.x;
      let ny = enemy.y;
      while (Math.abs(state.x - nx) + Math.abs(state.y - ny) > 1) {
        nx += dx;
        ny += dy;
        if (region.grid[ny][nx] === '#') break;
      }
      enemy.x = nx;
      enemy.y = ny;
      if (region.grid[ny][nx] === '^' || region.grid[ny][nx] === '~') {
        enemy.hp -= 5;
        log.push(`The beast crashes onto thin ice: -5 HP (${enemy.hp} left).`);
      } else {
        hit(enemy.dmg, 'charges into you');
      }
    } else if (dist === 1) {
      hit(enemy.dmg, enemy.intent);
      if (enemy.glyph === 'r' && state.stones > 0 && !braced) {
        state.stones -= 1;
        log.push('The raven steals a throwing stone!');
      }
    } else if (enemy.glyph === 'g' && dist <= 4) {
      hit(1, 'throws a stone');
    } else if (enemy.glyph === 's' && dist <= 3) {
      region.grid[state.y][state.x] = '^';
      log.push('The sprite freezes the ground under you: next step may slip.');
    } else {
      const stepX = enemy.x + dx;
      const stepY = enemy.y + dy;
      if (walkable(region, stepX, stepY) && !occupied(region, stepX, stepY)) {
        enemy.x = stepX;
      } else if (walkable(region, enemy.x, stepY) && !occupied(region, enemy.x, stepY)) {
        enemy.y = stepY;
      }
    }
    enemy.intent = intentFor(enemy, state);
  }
  state.bracing = false;
  return log;
}

export function intentFor(enemy, state) {
  const dist = Math.abs(state.x - enemy.x) + Math.abs(state.y - enemy.y);
  if (enemy.glyph === 'B') return dist <= 5 ? 'will CHARGE in a straight line — sidestep!' : 'paws the ice';
  if (dist === 1) return `will hit for ${enemy.dmg}`;
  if (enemy.glyph === 'g' && dist <= 4) return 'will throw a stone (1 dmg)';
  if (enemy.glyph === 's' && dist <= 3) return 'will freeze your tile';
  if (enemy.glyph === 'r') return 'dives for your pack';
  return 'stalks toward you';
}

// Telegraphed danger: the exact tiles an enemy will punish if you
// end your turn on them, computed from the same rules enemyTurn
// applies. The map paints these red so the choice is visible:
// step off the red, brace through it, or kill the source first.
export function dangerTiles(state, region) {
  const danger = new Map();
  const mark = (x, y, dmg) => {
    if (!walkable(region, x, y)) return;
    const key = `${x},${y}`;
    danger.set(key, Math.max(danger.get(key) || 0, dmg));
  };
  for (const enemy of region.enemies) {
    if (enemy.hp <= 0) continue;
    const dx = Math.sign(state.x - enemy.x);
    const dy = Math.sign(state.y - enemy.y);
    const dist = Math.abs(state.x - enemy.x) + Math.abs(state.y - enemy.y);
    if (enemy.glyph === 'B' && (dx === 0 || dy === 0) && dist <= 5 && dist > 1) {
      // The whole charge lane is red: sidestepping leaves the lane,
      // and the beast may crash onto the ice beyond you.
      let x = enemy.x;
      let y = enemy.y;
      while (Math.abs(state.x - x) + Math.abs(state.y - y) > 0) {
        x += dx;
        y += dy;
        mark(x, y, enemy.dmg);
        if (region.grid[y]?.[x] === '#') break;
      }
    } else if (enemy.glyph === 'g' && dist <= 4 && dist > 1) {
      mark(state.x, state.y, 1); // thrown stone finds you here
    } else if (enemy.glyph === 's' && dist <= 3 && dist > 1) {
      mark(state.x, state.y, 0); // your tile freezes under you
    }
    // Ending a turn beside any enemy means taking its hit, so the
    // four tiles around it are danger whatever its other tricks.
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      mark(enemy.x + ox, enemy.y + oy, enemy.dmg);
    }
  }
  return danger;
}

export function walkable(region, x, y) {
  const cell = region.grid[y]?.[x];
  return cell !== undefined && cell !== '#';
}

export function occupied(region, x, y) {
  return region.enemies.some((e) => e.hp > 0 && e.x === x && e.y === y);
}

export function nearestEnemy(state, region) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of region.enemies) {
    if (enemy.hp <= 0) continue;
    const dist = Math.abs(state.x - enemy.x) + Math.abs(state.y - enemy.y);
    if (dist < bestDist) {
      best = enemy;
      bestDist = dist;
    }
  }
  return best ? { enemy: best, dist: bestDist } : null;
}
