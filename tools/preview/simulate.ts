import {
  DIRS,
  mulberry32,
  stepCost,
  terrainMove,
  tileAt,
  toPublic,
  validateWalk,
  type Dir,
  type Puzzle,
  type Rng,
} from '../../src/shared/puzzle';

/** One leg of a walk: a cheap-ish route to `target` that avoids used cells. */
const leg = (p: Puzzle, walk: number[], target: number, rng: Rng, noise: number): number[] | null => {
  const used = new Set(walk);
  const startCell = walk[walk.length - 1]!;
  const prev = walk[walk.length - 2];
  const startDir: Dir | -1 =
    prev === undefined ? -1 : (DIRS.find((d) => {
      const m = terrainMove(p, prev, -1, d);
      return 'to' in m && m.to === startCell;
    }) ?? -1);
  type Node = { cell: number; dir: Dir | -1; cost: number; trail: number[] };
  const best = new Map<string, number>();
  const open: Node[] = [{ cell: startCell, dir: startDir, cost: 0, trail: [] }];
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const n = open.shift()!;
    if (n.cell === target) return n.trail;
    for (const d of DIRS) {
      const m = terrainMove(p, n.cell, n.dir, d);
      if (!('to' in m)) continue;
      if (used.has(m.to) || n.trail.includes(m.to)) continue;
      if (m.to === p.exit && target !== p.exit) continue;
      const cost = n.cost + stepCost(tileAt(p.grid, m.to)) + rng() * noise;
      const key = `${m.to}:${d}`;
      if ((best.get(key) ?? Infinity) <= cost) continue;
      best.set(key, cost);
      open.push({ cell: m.to, dir: d, cost, trail: [...n.trail, m.to] });
    }
  }
  return null;
};

export const simulateWalk = (p: Puzzle, seed: number): number[] | null => {
  const rng = mulberry32(seed);
  if (rng() < 0.25) return p.solution;
  const parOrder = p.lanterns
    .filter((l) => p.solution.includes(l))
    .sort((a, b) => p.solution.indexOf(a) - p.solution.indexOf(b));
  for (let attempt = 0; attempt < 40; attempt++) {
    // Many players find the par order but wander a little on the way.
    const order = rng() < 0.5 ? [...parOrder] : [...p.lanterns].sort(() => rng() - 0.5);
    const noise = 1 + rng() * 4;
    const walk = [p.start];
    let failed = false;
    for (const target of [...order, p.exit]) {
      const part = leg(p, walk, target, rng, noise);
      if (!part) {
        failed = true;
        break;
      }
      walk.push(...part);
    }
    if (!failed && validateWalk(toPublic(p), walk).ok) return walk;
  }
  return null;
};
