import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, puzzleNumber, weekdayIndex } from '../src/shared/calendar';
import {
  checkStep,
  generatePuzzle,
  solve,
  toPublic,
  validateWalk,
  type PublicPuzzle,
} from '../src/shared/puzzle';

const tiny = (grid: string, w: number, lanterns: number[], start: number, exit: number): PublicPuzzle => ({
  date: '2026-12-07',
  number: 1,
  w,
  h: grid.length / w,
  grid,
  start,
  exit,
  lanterns,
  par: 0,
  level: 1,
  dayName: 'Stroll',
  features: [],
});

test('generation is deterministic per date', () => {
  const a = generatePuzzle('2026-12-09');
  const b = generatePuzzle('2026-12-09');
  assert.deepEqual(a, b);
  assert.notEqual(generatePuzzle('2026-12-10').grid, a.grid);
});

test('two weeks of meadows: par walk is legal and exact', () => {
  for (let i = 0; i < 14; i++) {
    const date = addDays('2026-12-06', i);
    const p = generatePuzzle(date);
    const v = validateWalk(toPublic(p), p.solution);
    assert.ok(v.ok, `${date} solution invalid`);
    assert.equal(v.ok && v.steps, p.par, `${date} par mismatch`);
    assert.equal(new Set(p.solution).size, p.solution.length, `${date} solution revisits`);
    assert.equal(p.number, puzzleNumber(date));
    // the week ramps up: weekends are never easier than Monday
    if (weekdayIndex(date) >= 5) assert.ok(p.lanterns.length >= 6);
  }
});

test('walks must light every lantern before the gate', () => {
  // E . .
  // . L .
  // S . .
  const p = tiny('E...L.S..', 3, [4], 6, 0);
  assert.equal(checkStep(p, [6, 3], 0), 'lanternsLeft');
  assert.ok(validateWalk(p, [6, 3, 4, 1, 0]).ok);
  assert.equal(validateWalk(p, [6, 3, 0]).ok, false);
});

test('trails cannot cross themselves', () => {
  const p = tiny('E...L.S..', 3, [4], 6, 0);
  assert.equal(checkStep(p, [6, 7, 4, 3], 6), 'crossing'); // back onto the gate
  assert.equal(checkStep(p, [6, 3, 4, 5, 8, 7], 4), 'crossing');
});

test('bridges are straight-only and stiles are one-way', () => {
  // E . .
  // ~ | ~
  // S . .
  const bridge = tiny('E..~|~S..', 3, [], 6, 0);
  assert.equal(checkStep(bridge, [6, 7], 4), null);
  assert.equal(checkStep(bridge, [6, 7, 4], 3), 'bridgeTurn');
  assert.equal(checkStep(bridge, [6, 7, 4], 1), null);
  const side = tiny('E....|S..', 3, [], 6, 0); // entering a bridge from the side
  assert.equal(checkStep(side, [6, 7, 4], 5), 'bridgeSide');
  // stile pointing up (^) only lets you through northwards
  const stile = tiny('E...^.S..', 3, [], 6, 0);
  assert.equal(checkStep(stile, [6, 7], 4), null);
  assert.equal(checkStep(stile, [6, 7, 4], 5), 'stileTurn');
  assert.equal(checkStep(stile, [6, 3], 4), 'stileWrongWay');
});

test('mud costs three steps and the solver accounts for it', () => {
  // E m .
  // . m .
  // S m .   straight up is 2 steps; mud is never cheaper
  const p = tiny('Em..m.Sm.', 3, [], 6, 0);
  const s = solve(p, 6, 0, []);
  assert.equal(s?.cost, 2);
  const forced = tiny('Em.#m.Sm.', 3, [], 6, 0); // left column blocked: through mud
  assert.ok((solve(forced, 6, 0, [])?.cost ?? 0) >= 5);
});
