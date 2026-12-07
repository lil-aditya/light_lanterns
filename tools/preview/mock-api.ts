import type { IncomingMessage, ServerResponse } from 'node:http';
import { addDays, utcDate } from '../../src/shared/calendar';
import { planFor, toPublic } from '../../src/shared/puzzle';
import {
  keys,
  loadPuzzle,
  markCommented,
  markStart,
  readMe,
  readResults,
  readWalk,
  recordWalk,
  scoreLine,
  summary,
  type Identity,
} from '../../src/server/core/game';
import { memoryDb } from './memory-db';
import { simulateWalk } from './simulate';

const db = memoryDb();
const seeded = new Set<string>();
const NAMES = ['mossy_boots', 'quietfern', 'lanternkeeper', 'dew_walker', 'owl_at_noon', 'heronstep', 'bramblejam', 'stilesmith', 'puddlejumper', 'nightjar88', 'oakleaf_ann', 'wanderwisp'];

const body = (req: IncomingMessage): Promise<Record<string, unknown>> =>
  new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        resolve({});
      }
    });
  });

const send = (res: ServerResponse, status: number, data: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
};

export const handle = async (req: IncomingMessage, res: ServerResponse) => {
  const page = new URL(req.headers.referer ?? 'http://localhost/');
  const q = page.searchParams;
  const date = q.get('date') ?? utcDate();
  const id: Identity = q.has('anon')
    ? { key: 'loid:preview', userId: null, username: null, guest: 'loid:preview' }
    : { key: 't2_preview', userId: 't2_preview', username: q.get('user') ?? 'lantern_lee', guest: 'loid:preview' };
  const puzzle = await loadPuzzle(db, date);

  const crowd = Number(q.get('crowd') ?? 0);
  if (crowd > 0 && !seeded.has(`${date}:${crowd}`)) {
    seeded.add(`${date}:${crowd}`);
    const now = Date.now();
    for (let i = 0; i < crowd; i++) {
      const walk = simulateWalk(puzzle, 1000 + i);
      if (!walk) continue;
      const name = `${NAMES[i % NAMES.length]}${i >= NAMES.length ? i : ''}`;
      const sim: Identity = { key: `t2_sim${i}`, userId: `t2_sim${i}`, username: name, guest: null };
      await markStart(db, date, sim, now - (40 + ((i * 7919) % 400)) * 1000);
      await recordWalk(db, date, puzzle, sim, walk, undefined, now);
    }
  }

  const finish = q.get('finish');
  if (finish && !(await readWalk(db, date, id))) {
    await markStart(db, date, id, Date.now() - 97_000);
    const walk = finish === 'par' ? puzzle.solution : (simulateWalk(puzzle, 77) ?? puzzle.solution);
    await recordWalk(db, date, puzzle, id, walk);
  }

  const url = req.url ?? '';
  if (url.startsWith('/api/debug-solution')) {
    return send(res, 200, { solution: puzzle.solution, w: puzzle.w, h: puzzle.h, grid: puzzle.grid });
  }
  if (url.startsWith('/api/summary')) {
    const [s, me] = await Promise.all([summary(db, date, id), readMe(db, id)]);
    return send(res, 200, { type: 'summary', puzzle: toPublic(puzzle), isToday: date === utcDate(), ...s, me });
  }
  if (url.startsWith('/api/game')) {
    const results = await readResults(db, date, puzzle, id);
    if (!results) await markStart(db, date, id);
    return send(res, 200, {
      type: 'game',
      puzzle: toPublic(puzzle),
      isToday: date === utcDate(),
      nextDayName: planFor(addDays(utcDate(), 1)).dayName,
      me: await readMe(db, id),
      subreddit: 'TroddenTrails',
      subscribed: Boolean(id.userId && (await db.get(keys.subscribed(id.userId)))),
      results,
    });
  }
  if (url.startsWith('/api/submit')) {
    const b = await body(req);
    const path = Array.isArray(b['path']) ? b['path'].map(Number) : [];
    const out = await recordWalk(db, date, puzzle, id, path);
    if (!out.ok) return send(res, 400, { status: 'error', message: out.reason });
    return send(res, 200, { type: 'submit', results: out.results, me: out.me, saved: out.saved });
  }
  if (url.startsWith('/api/comment')) {
    const walk = await readWalk(db, date, id);
    if (!walk) return send(res, 400, { status: 'error', message: 'Finish the walk first' });
    const me = await readMe(db, id);
    console.log('[comment]', scoreLine(puzzle, walk, me.streak));
    await markCommented(db, date, id, 't1_preview');
    return send(res, 200, { type: 'comment', ok: true });
  }
  if (url.startsWith('/api/subscribe')) {
    if (id.userId) await db.set(keys.subscribed(id.userId), '1');
    return send(res, 200, { type: 'subscribe', ok: true });
  }
  send(res, 404, { status: 'error', message: 'not found' });
};
