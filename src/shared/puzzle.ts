import { puzzleNumber, weekdayIndex } from './calendar';

/*
 * Trodden board model.
 *
 * The meadow is a w×h grid stored row-major in a string, one char per tile:
 *   .  grass        #  rock         T  tree        ~  water
 *   m  mud (3 steps)
 *   |  bridge (crossed north–south only, no turning on it)
 *   ^ > v <  stile (one-way, straight through, in the arrow's direction)
 *   L  lantern      S  start gate   E  exit gate
 *
 * A walk is a list of cell indexes from S to E that never revisits a cell
 * and passes every lantern. Its length in steps is the sum of the costs of
 * the cells entered (mud costs 3, everything else 1).
 */

export type Dir = 0 | 1 | 2 | 3; // N E S W
export const DIRS: readonly Dir[] = [0, 1, 2, 3];
const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;

export type Feature = 'mud' | 'river' | 'stile';

export type PublicPuzzle = {
  date: string;
  number: number;
  w: number;
  h: number;
  grid: string;
  start: number;
  exit: number;
  lanterns: number[];
  par: number;
  level: number;
  dayName: string;
  features: Feature[];
};

export type Puzzle = PublicPuzzle & { solution: number[] };

export type StepProblem =
  | 'finished'
  | 'notAdjacent'
  | 'edge'
  | 'blocked'
  | 'water'
  | 'bridgeSide'
  | 'bridgeTurn'
  | 'stileWrongWay'
  | 'stileTurn'
  | 'crossing'
  | 'lanternsLeft';

export const PROBLEM_TEXT: Record<StepProblem, string> = {
  finished: 'You have reached the gate.',
  notAdjacent: 'Step to a neighbouring tile.',
  edge: 'That is the edge of the meadow.',
  blocked: 'Rocks and trees block the way.',
  water: 'Too deep to wade. Find a bridge.',
  bridgeSide: 'Bridges are crossed end to end.',
  bridgeTurn: 'No turning on a bridge. Keep going straight.',
  stileWrongWay: 'Stiles only open one way. Follow the arrow.',
  stileTurn: 'Climb straight over the stile.',
  crossing: 'Trails can’t cross. Drag back to rewind.',
  lanternsLeft: 'Light every lantern before leaving.',
};

// ---------------------------------------------------------------------------
// Tile helpers

export const tileAt = (grid: string, cell: number): string => grid.charAt(cell);

export const isBlocking = (tile: string): boolean =>
  tile === '#' || tile === 'T' || tile === '~';

export const stepCost = (tile: string): number => (tile === 'm' ? 3 : 1);

export const asDir = (n: number): Dir | -1 =>
  n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n === 3 ? 3 : -1;

const stileDir = (tile: string): Dir | -1 => {
  switch (tile) {
    case '^':
      return 0;
    case '>':
      return 1;
    case 'v':
      return 2;
    case '<':
      return 3;
    default:
      return -1;
  }
};

export const isStile = (tile: string): boolean => stileDir(tile) !== -1;
export const isBridge = (tile: string): boolean => tile === '|' || tile === '-';

/** Direction from cell a to an orthogonal neighbour b, or -1. */
export const dirBetween = (w: number, a: number, b: number): Dir | -1 => {
  const ax = a % w;
  const ay = Math.floor(a / w);
  const bx = b % w;
  const by = Math.floor(b / w);
  if (bx === ax && by === ay - 1) return 0;
  if (bx === ax + 1 && by === ay) return 1;
  if (bx === ax && by === ay + 1) return 2;
  if (bx === ax - 1 && by === ay) return 3;
  return -1;
};

type BoardShape = { w: number; h: number; grid: string };

/**
 * Terrain rules for one move, ignoring lanterns and the no-crossing rule.
 * `inDir` is the direction used to enter `from` (-1 at the start gate).
 */
export const terrainMove = (
  board: BoardShape,
  from: number,
  inDir: Dir | -1,
  dir: Dir
): { to: number } | { problem: StepProblem } => {
  const here = tileAt(board.grid, from);
  if (inDir !== -1 && (isBridge(here) || isStile(here)) && dir !== inDir) {
    return { problem: isBridge(here) ? 'bridgeTurn' : 'stileTurn' };
  }
  const x = (from % board.w) + DX[dir];
  const y = Math.floor(from / board.w) + DY[dir];
  if (x < 0 || y < 0 || x >= board.w || y >= board.h) return { problem: 'edge' };
  const to = y * board.w + x;
  const there = tileAt(board.grid, to);
  if (there === '~') return { problem: 'water' };
  if (isBlocking(there)) return { problem: 'blocked' };
  if (there === 'S') return { problem: 'crossing' }; // the gate is where every trail begins
  if (there === '|' && dir % 2 === 1) return { problem: 'bridgeSide' };
  if (there === '-' && dir % 2 === 0) return { problem: 'bridgeSide' };
  const sd = stileDir(there);
  if (sd !== -1 && sd !== dir) return { problem: 'stileWrongWay' };
  return { to };
};

/** Full rules check for extending `path` (non-empty) onto `to`. */
export const checkStep = (
  puzzle: PublicPuzzle,
  path: readonly number[],
  to: number
): StepProblem | null => {
  const last = path[path.length - 1];
  if (last === undefined) return 'notAdjacent';
  if (last === puzzle.exit) return 'finished';
  const dir = dirBetween(puzzle.w, last, to);
  if (dir === -1) return 'notAdjacent';
  const prev = path[path.length - 2];
  const inDir = prev === undefined ? -1 : dirBetween(puzzle.w, prev, last);
  const move = terrainMove(puzzle, last, inDir, dir);
  if ('problem' in move) return move.problem;
  if (path.includes(to)) return 'crossing';
  if (to === puzzle.exit) {
    const lit = puzzle.lanterns.every((l) => path.includes(l));
    if (!lit) return 'lanternsLeft';
  }
  return null;
};

export const pathSteps = (grid: string, path: readonly number[]): number => {
  let steps = 0;
  for (let i = 1; i < path.length; i++) {
    steps += stepCost(tileAt(grid, path[i] ?? 0));
  }
  return steps;
};

export type Validation =
  | { ok: true; steps: number }
  | { ok: false; reason: string };

export const validateWalk = (
  puzzle: PublicPuzzle,
  path: readonly number[]
): Validation => {
  const n = puzzle.w * puzzle.h;
  if (path.length < 2 || path.length > n) return { ok: false, reason: 'length' };
  if (!path.every((c) => Number.isInteger(c) && c >= 0 && c < n)) {
    return { ok: false, reason: 'cells' };
  }
  if (path[0] !== puzzle.start) return { ok: false, reason: 'start' };
  if (path[path.length - 1] !== puzzle.exit) return { ok: false, reason: 'exit' };
  for (let i = 1; i < path.length; i++) {
    const problem = checkStep(puzzle, path.slice(0, i), path[i] ?? -1);
    if (problem) return { ok: false, reason: problem };
  }
  return { ok: true, steps: pathSteps(puzzle.grid, path) };
};

export const edgeKey = (a: number, b: number): string =>
  a < b ? `${a}-${b}` : `${b}-${a}`;

export const routeKey = (path: readonly number[]): string =>
  path.map((c) => c.toString(36)).join('.');

export const toPublic = (puzzle: Puzzle): PublicPuzzle => {
  const { solution: _solution, ...rest } = puzzle;
  return rest;
};

// ---------------------------------------------------------------------------
// Seeded randomness

export const hashString = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

export type Rng = () => number;

export const mulberry32 = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const randInt = (rng: Rng, lo: number, hi: number): number =>
  lo + Math.floor(rng() * (hi - lo + 1));

const pick = <T>(rng: Rng, items: readonly T[]): T | undefined =>
  items[Math.floor(rng() * items.length)];

const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
};

// ---------------------------------------------------------------------------
// Solver: exact shortest walk via Dijkstra over (cell, lanterns lit, entry dir).
// Revisits are allowed in the search, so its optimum is a lower bound for the
// real game; the generator only keeps boards whose optimum is a simple path,
// which makes that bound the exact par.

export type Solution = { cost: number; path: number[] };

class MinHeap {
  private items: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(v: number): void {
    const a = this.items;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      const pv = a[p] ?? 0;
      if (pv <= v) break;
      a[i] = pv;
      i = p;
    }
    a[i] = v;
  }
  pop(): number {
    const a = this.items;
    const top = a[0] ?? 0;
    const last = a.pop() ?? 0;
    if (a.length > 0) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        let mv = last;
        const lv = a[l];
        if (lv !== undefined && lv < mv) {
          m = l;
          mv = lv;
        }
        const rv = a[r];
        if (rv !== undefined && rv < mv) {
          m = r;
          mv = rv;
        }
        if (m === i) break;
        a[i] = mv;
        i = m;
      }
      a[i] = last;
    }
    return top;
  }
}

const KEY = 1 << 17;

export const solve = (
  board: BoardShape,
  start: number,
  exit: number,
  lanterns: readonly number[]
): Solution | null => {
  const n = board.w * board.h;
  const k = lanterns.length;
  const masks = 1 << k;
  const full = masks - 1;
  const bit = new Int32Array(n);
  lanterns.forEach((cell, i) => {
    bit[cell] = 1 << i;
  });
  const total = n * masks * 5;
  const dist = new Int32Array(total).fill(0x3fffffff);
  const prev = new Int32Array(total).fill(-1);
  const heap = new MinHeap();
  const startState = (start * masks + 0) * 5 + 4;
  dist[startState] = 0;
  heap.push(startState);

  while (heap.size > 0) {
    const key = heap.pop();
    const state = key % KEY;
    const cost = (key - state) / KEY;
    if (cost !== dist[state]) continue;
    const inCode = state % 5;
    const rest = (state - inCode) / 5;
    const mask = rest % masks;
    const cell = (rest - mask) / masks;
    if (cell === exit) {
      const path: number[] = [];
      for (let s = state; s !== -1; s = prev[s] ?? -1) {
        path.push(Math.floor(Math.floor(s / 5) / masks));
      }
      path.reverse();
      return { cost, path };
    }
    const inDir = asDir(inCode);
    for (const dir of DIRS) {
      const move = terrainMove(board, cell, inDir, dir);
      if ('problem' in move) continue;
      const to = move.to;
      const nextMask = mask | (bit[to] ?? 0);
      if (to === exit && nextMask !== full) continue;
      const next = (to * masks + nextMask) * 5 + dir;
      const nextCost = cost + stepCost(tileAt(board.grid, to));
      if (nextCost < (dist[next] ?? 0)) {
        dist[next] = nextCost;
        prev[next] = state;
        heap.push(nextCost * KEY + next);
      }
    }
  }
  return null;
};

/** Cost of the naive plan: always walk to the nearest unlit lantern. */
export const greedyCost = (
  board: BoardShape,
  start: number,
  exit: number,
  lanterns: readonly number[]
): number => {
  const n = board.w * board.h;
  let remaining = new Set(lanterns);
  let cell = start;
  let inDir: Dir | -1 = -1;
  let total = 0;
  while (remaining.size > 0 || cell !== exit) {
    const targets = remaining.size > 0 ? remaining : new Set([exit]);
    const dist = new Int32Array(n * 5).fill(0x3fffffff);
    const heap = new MinHeap();
    const s0 = cell * 5 + (inDir === -1 ? 4 : inDir);
    dist[s0] = 0;
    heap.push(s0);
    let found = -1;
    let foundCost = 0;
    while (heap.size > 0) {
      const key = heap.pop();
      const state = key % KEY;
      const cost = (key - state) / KEY;
      if (cost !== dist[state]) continue;
      const c = Math.floor(state / 5);
      if (state !== s0 && targets.has(c)) {
        found = state;
        foundCost = cost;
        break;
      }
      const code = state % 5;
      const d0 = asDir(code);
      for (const dir of DIRS) {
        const move = terrainMove(board, c, d0, dir);
        if ('problem' in move) continue;
        if (move.to === exit && remaining.size > 0) continue;
        const next = move.to * 5 + dir;
        const nc = cost + stepCost(tileAt(board.grid, move.to));
        if (nc < (dist[next] ?? 0)) {
          dist[next] = nc;
          heap.push(nc * KEY + next);
        }
      }
    }
    if (found === -1) return Infinity;
    total += foundCost;
    cell = Math.floor(found / 5);
    inDir = asDir(found % 5);
    remaining = new Set([...remaining].filter((l) => l !== cell));
  }
  return total;
};

// ---------------------------------------------------------------------------
// Daily generator

type DayPlan = {
  dayName: string;
  level: number;
  w: number;
  h: number;
  lanterns: number;
  obstacles: number;
  mudPatches: number;
  river: boolean;
  bridges: number;
  ponds: number;
  stiles: number;
  minPar: number;
  maxPar: number;
  greedyTrap: boolean;
};

// Monday is a stroll; the week ramps up to a Sunday expedition.
const WEEK: readonly DayPlan[] = [
  { dayName: 'Stroll', level: 1, w: 6, h: 7, lanterns: 3, obstacles: 0.16, mudPatches: 0, river: false, bridges: 0, ponds: 1, stiles: 0, minPar: 12, maxPar: 20, greedyTrap: false },
  { dayName: 'Amble', level: 2, w: 6, h: 8, lanterns: 4, obstacles: 0.13, mudPatches: 2, river: false, bridges: 0, ponds: 1, stiles: 0, minPar: 13, maxPar: 22, greedyTrap: false },
  { dayName: 'Ramble', level: 2, w: 7, h: 8, lanterns: 4, obstacles: 0.12, mudPatches: 1, river: true, bridges: 2, ponds: 0, stiles: 0, minPar: 15, maxPar: 26, greedyTrap: true },
  { dayName: 'Hike', level: 3, w: 7, h: 9, lanterns: 5, obstacles: 0.12, mudPatches: 2, river: true, bridges: 2, ponds: 0, stiles: 1, minPar: 18, maxPar: 30, greedyTrap: true },
  { dayName: 'Trek', level: 4, w: 7, h: 9, lanterns: 5, obstacles: 0.13, mudPatches: 2, river: true, bridges: 3, ponds: 1, stiles: 2, minPar: 20, maxPar: 32, greedyTrap: true },
  { dayName: 'Scramble', level: 5, w: 7, h: 10, lanterns: 6, obstacles: 0.13, mudPatches: 3, river: true, bridges: 3, ponds: 0, stiles: 2, minPar: 22, maxPar: 36, greedyTrap: true },
  { dayName: 'Expedition', level: 5, w: 7, h: 10, lanterns: 6, obstacles: 0.14, mudPatches: 3, river: true, bridges: 3, ponds: 1, stiles: 3, minPar: 24, maxPar: 40, greedyTrap: true },
];

const MONDAY: DayPlan = WEEK[0] ?? {
  dayName: 'Stroll', level: 1, w: 6, h: 7, lanterns: 3, obstacles: 0.14, mudPatches: 0, river: false, bridges: 0, ponds: 1, stiles: 0, minPar: 10, maxPar: 18, greedyTrap: false,
};

export const planFor = (date: string): DayPlan =>
  WEEK[weekdayIndex(date)] ?? MONDAY;

type Candidate = BoardShape & {
  start: number;
  exit: number;
  lanterns: number[];
};

const buildCandidate = (plan: DayPlan, rng: Rng): Candidate | null => {
  const { w, h } = plan;
  const g: string[] = new Array<string>(w * h).fill('.');
  const at = (x: number, y: number): number => y * w + x;
  const start = at(randInt(rng, 0, w - 1), h - 1);
  const exit = at(randInt(rng, 0, w - 1), 0);
  g[start] = 'S';
  g[exit] = 'E';
  const reserved = new Set([start, exit, start - w, exit + w]);
  const free = (c: number): boolean => g[c] === '.' && !reserved.has(c);

  if (plan.river) {
    let y = randInt(rng, 3, h - 4);
    const riverCells: number[] = [];
    for (let x = 0; x < w; x++) {
      g[at(x, y)] = '~';
      riverCells.push(at(x, y));
      if (x < w - 1 && rng() < 0.3) {
        const ny = y + (rng() < 0.5 ? -1 : 1);
        if (ny >= 2 && ny <= h - 3) {
          g[at(x, ny)] = '~';
          riverCells.push(at(x, ny));
          y = ny;
        }
      }
    }
    const spots = riverCells.filter((c) => {
      const x = c % w;
      const cy = Math.floor(c / w);
      const up = g[at(x, cy - 1)];
      const down = g[at(x, cy + 1)];
      const left = x === 0 ? '~' : g[at(x - 1, cy)];
      const right = x === w - 1 ? '~' : g[at(x + 1, cy)];
      return up !== '~' && down !== '~' && left === '~' && right === '~';
    });
    const bridges: number[] = [];
    const shuffled = shuffle(rng, spots);
    for (const c of shuffled) {
      if (bridges.length >= plan.bridges) break;
      if (bridges.every((b) => Math.abs((b % w) - (c % w)) >= 2)) bridges.push(c);
    }
    if (bridges.length < Math.min(2, plan.bridges)) return null;
    for (const b of bridges) {
      g[b] = '|';
      reserved.add(b - w);
      reserved.add(b + w);
    }
  }

  for (let p = 0; p < plan.ponds; p++) {
    let c = at(randInt(rng, 0, w - 1), randInt(rng, 2, h - 3));
    const size = randInt(rng, 2, 3);
    for (let i = 0; i < size; i++) {
      if (free(c)) g[c] = '~';
      const dir = pick(rng, DIRS) ?? 0;
      const nx = (c % w) + DX[dir];
      const ny = Math.floor(c / w) + DY[dir];
      if (nx >= 0 && nx < w && ny >= 1 && ny < h - 1) c = at(nx, ny);
    }
  }

  const obstacleCount = Math.round(w * h * plan.obstacles);
  for (let i = 0, guard = 0; i < obstacleCount && guard < 500; guard++) {
    const c = randInt(rng, 0, w * h - 1);
    if (!free(c)) continue;
    g[c] = rng() < 0.55 ? 'T' : '#';
    i++;
  }

  for (let p = 0; p < plan.mudPatches; p++) {
    let c = randInt(rng, 0, w * h - 1);
    const size = randInt(rng, 2, 4);
    for (let i = 0, guard = 0; i < size && guard < 20; guard++) {
      if (free(c)) {
        g[c] = 'm';
        i++;
      }
      const dir = pick(rng, DIRS) ?? 0;
      const nx = (c % w) + DX[dir];
      const ny = Math.floor(c / w) + DY[dir];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h) c = at(nx, ny);
    }
  }

  const arrows = ['^', '>', 'v', '<'] as const;
  for (let i = 0, guard = 0; i < plan.stiles && guard < 200; guard++) {
    const c = randInt(rng, w, w * h - w - 1);
    if (!free(c)) continue;
    g[c] = pick(rng, arrows) ?? '^';
    i++;
  }

  const lanterns: number[] = [];
  for (let guard = 0; lanterns.length < plan.lanterns && guard < 400; guard++) {
    const c = randInt(rng, 0, w * h - 1);
    if (!free(c)) continue;
    const cx = c % w;
    const cy = Math.floor(c / w);
    const spaced = lanterns.every(
      (l) => Math.abs((l % w) - cx) + Math.abs(Math.floor(l / w) - cy) >= 3
    );
    if (!spaced) continue;
    g[c] = 'L';
    lanterns.push(c);
  }
  if (lanterns.length < plan.lanterns) return null;

  return { w, h, grid: g.join(''), start, exit, lanterns };
};

const isSimple = (path: readonly number[]): boolean =>
  new Set(path).size === path.length;

const replaceTiles = (grid: string, from: RegExp, to: string): string =>
  grid.replace(from, to);

const featuresOf = (grid: string): Feature[] => {
  const out: Feature[] = [];
  if (grid.includes('m')) out.push('mud');
  if (grid.includes('|')) out.push('river');
  if (/[\^>v<]/.test(grid)) out.push('stile');
  return out;
};

/** Returns the par walk if the board is a good puzzle for this plan. */
const evaluate = (
  c: Candidate,
  plan: DayPlan,
  strict: boolean
): Solution | null => {
  const best = solve(c, c.start, c.exit, c.lanterns);
  if (!best || !isSimple(best.path)) return null;
  if (best.cost < plan.minPar || best.cost > plan.maxPar) return null;
  if (!strict) return best;

  if (plan.greedyTrap) {
    if (greedyCost(c, c.start, c.exit, c.lanterns) <= best.cost) return null;
  }
  if (c.grid.includes('m')) {
    const dry = solve(
      { ...c, grid: replaceTiles(c.grid, /m/g, '.') },
      c.start,
      c.exit,
      c.lanterns
    );
    if (dry && dry.cost >= best.cost) return null;
  }
  if (/[\^>v<]/.test(c.grid)) {
    const open = solve(
      { ...c, grid: replaceTiles(c.grid, /[\^>v<]/g, '.') },
      c.start,
      c.exit,
      c.lanterns
    );
    const shut = solve(
      { ...c, grid: replaceTiles(c.grid, /[\^>v<]/g, '#') },
      c.start,
      c.exit,
      c.lanterns
    );
    const matters =
      (open !== null && open.cost < best.cost) ||
      shut === null ||
      shut.cost > best.cost;
    if (!matters) return null;
  }
  return best;
};

export type GenStats = { stage: number; tries: number };

export const generatePuzzle = (date: string, stats?: GenStats): Puzzle => {
  const base = planFor(date);
  const rng = mulberry32(hashString(`trodden:v1:${date}`));
  // Strict attempts first; if a day is stubborn, relax the quality filters,
  // then the size of the walk, so a solvable meadow is always produced.
  const stages: { plan: DayPlan; strict: boolean; tries: number }[] = [
    { plan: base, strict: true, tries: 3000 },
    { plan: base, strict: false, tries: 2000 },
    {
      plan: { ...base, minPar: 6, maxPar: 99, stiles: 0, ponds: 0 },
      strict: false,
      tries: 5000,
    },
  ];
  for (const [stageIndex, stage] of stages.entries()) {
    for (let t = 0; t < stage.tries; t++) {
      const c = buildCandidate(stage.plan, rng);
      if (!c) continue;
      const best = evaluate(c, stage.plan, stage.strict);
      if (!best) continue;
      if (stats) {
        stats.stage = stageIndex;
        stats.tries = t + 1;
      }
      return {
        date,
        number: puzzleNumber(date),
        w: c.w,
        h: c.h,
        grid: c.grid,
        start: c.start,
        exit: c.exit,
        lanterns: c.lanterns,
        par: best.cost,
        level: base.level,
        dayName: base.dayName,
        features: featuresOf(c.grid),
        solution: best.path,
      };
    }
  }
  // Unreachable in practice (covered by tests); a straight open lane.
  const w = 5;
  const h = 6;
  const grid = 'E....' + '.L...' + '.....' + '...L.' + '.....' + 'S....';
  const lanterns = [6, 18];
  const sol = solve({ w, h, grid }, 25, 0, lanterns);
  return {
    date,
    number: puzzleNumber(date),
    w,
    h,
    grid,
    start: 25,
    exit: 0,
    lanterns,
    par: sol?.cost ?? 0,
    level: 1,
    dayName: 'Stroll',
    features: [],
    solution: sol?.path ?? [],
  };
};
