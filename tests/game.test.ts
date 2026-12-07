import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../src/shared/calendar';
import {
  adoptGuestWalk,
  keys,
  loadPuzzle,
  markStart,
  readMe,
  readResults,
  recordWalk,
  type Identity,
} from '../src/server/core/game';
import { memoryDb } from '../tools/preview/memory-db';

const DAY = '2026-12-08';
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
const user = (n: number, name = `walker${n}`): Identity => ({ key: `t2_${n}`, userId: `t2_${n}`, username: name, guest: `loid:${n}` });

test('a walk is counted once, and bad walks are refused', async () => {
  const db = memoryDb();
  const p = await loadPuzzle(db, DAY);
  const me = user(1);
  const first = await recordWalk(db, DAY, p, me, p.solution, undefined, noon(DAY));
  assert.ok(first.ok);
  const again = await recordWalk(db, DAY, p, me, p.solution, undefined, noon(DAY));
  assert.ok(again.ok);
  assert.equal(await db.get(keys.count(DAY)), '1');
  assert.equal(await db.get(keys.parCount(DAY)), '1');
  const bad = await recordWalk(db, DAY, p, user(2), [p.start, p.exit], undefined, noon(DAY));
  assert.equal(bad.ok, false);
});

test('crowd stats: twins, ranks and timing', async () => {
  const db = memoryDb();
  const p = await loadPuzzle(db, DAY);
  const t = noon(DAY);
  await markStart(db, DAY, user(1), t - 90_000);
  await markStart(db, DAY, user(2), t - 30_000);
  await recordWalk(db, DAY, p, user(1), p.solution, undefined, t);
  await recordWalk(db, DAY, p, user(2), p.solution, undefined, t);
  const r = await readResults(db, DAY, p, user(1));
  assert.ok(r);
  assert.equal(r.mine.twins, 1);
  assert.equal(r.mine.seconds, 90);
  assert.equal(r.mine.rank, 2); // same steps, slower
  assert.equal(r.crowd.players, 2);
  assert.equal(r.crowd.leaders[0]?.name, 'walker2');
  assert.equal(Object.values(r.crowd.edges).every((n) => n === 2), true);
});

test('streaks follow consecutive days and ignore archive walks', async () => {
  const db = memoryDb();
  const me = user(7);
  for (let i = 0; i < 3; i++) {
    const date = addDays(DAY, i);
    const p = await loadPuzzle(db, date);
    await recordWalk(db, date, p, me, p.solution, undefined, noon(date));
  }
  const day3 = addDays(DAY, 2);
  let stats = await readMe(db, me, noon(day3));
  assert.equal(stats.streak, 3);
  assert.equal(stats.pars, 3);

  // walking an old meadow later doesn't extend or reset the streak
  const old = addDays(DAY, -5);
  const op = await loadPuzzle(db, old);
  await recordWalk(db, old, op, me, op.solution, undefined, noon(day3));
  stats = await readMe(db, me, noon(day3));
  assert.equal(stats.streak, 3);
  assert.equal(stats.played, 4);

  // skipping a day breaks it
  stats = await readMe(db, me, noon(addDays(DAY, 4)));
  assert.equal(stats.streak, 0);
  assert.equal(stats.best, 3);
});

test('a guest walk follows the player into their account', async () => {
  const db = memoryDb();
  const p = await loadPuzzle(db, DAY);
  const guest: Identity = { key: 'loid:abc', userId: null, username: null, guest: 'loid:abc' };
  const saved = await recordWalk(db, DAY, p, guest, p.solution, undefined, noon(DAY));
  assert.ok(saved.ok && saved.saved);
  const account: Identity = { key: 't2_new', userId: 't2_new', username: 'newcomer', guest: 'loid:abc' };
  assert.equal(await adoptGuestWalk(db, DAY, p, account, noon(DAY)), true);
  assert.equal(await adoptGuestWalk(db, DAY, p, account, noon(DAY)), false);
  const r = await readResults(db, DAY, p, account);
  assert.equal(r?.mine.rank, 1);
  assert.equal((await readMe(db, account, noon(DAY))).streak, 1);
  assert.equal(await db.get(keys.count(DAY)), '1'); // not double counted
});
