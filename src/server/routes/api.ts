import { Hono, type Context as HonoContext } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { isT3 } from '@devvit/web/shared';
import type {
  CommentResponse,
  ErrorResponse,
  GameResponse,
  SubmitResponse,
  SubscribeResponse,
  SummaryResponse,
} from '../../shared/api';
import { addDays, utcDate } from '../../shared/calendar';
import { planFor, toPublic } from '../../shared/puzzle';
import { avatarFor, identity, resolveDate } from '../core/context';
import {
  adoptGuestWalk,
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
} from '../core/game';
import { ensurePin } from '../core/post';

export const api = new Hono();

const fail = (c: HonoContext, message: string, status: 400 | 401 | 409 | 500 = 500) =>
  c.json<ErrorResponse>({ status: 'error', message }, status);

const readBody = async (c: HonoContext): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await c.req.json();
    return typeof body === 'object' && body !== null ? { ...body } : {};
  } catch {
    return {};
  }
};

api.get('/summary', async (c) => {
  try {
    const [date, id] = await Promise.all([resolveDate(), identity()]);
    const puzzle = await loadPuzzle(redis, date);
    await adoptGuestWalk(redis, date, puzzle, id);
    const [stats, me] = await Promise.all([summary(redis, date, id), readMe(redis, id)]);
    return c.json<SummaryResponse>({
      type: 'summary',
      puzzle: toPublic(puzzle),
      isToday: date === utcDate(),
      players: stats.players,
      parCount: stats.parCount,
      me,
      mySteps: stats.mySteps,
    });
  } catch (error) {
    console.error('summary failed', error);
    return fail(c, 'Could not load today’s meadow');
  }
});

api.post('/game', async (c) => {
  try {
    const [date, id] = await Promise.all([resolveDate(), identity()]);
    const puzzle = await loadPuzzle(redis, date);
    await adoptGuestWalk(redis, date, puzzle, id);
    const [results, me, subscribed] = await Promise.all([
      readResults(redis, date, puzzle, id, avatarFor),
      readMe(redis, id),
      id.userId ? redis.get(keys.subscribed(id.userId)) : Promise.resolve(undefined),
    ]);
    if (!results) await markStart(redis, date, id);
    return c.json<GameResponse>({
      type: 'game',
      puzzle: toPublic(puzzle),
      isToday: date === utcDate(),
      nextDayName: planFor(addDays(utcDate(), 1)).dayName,
      me,
      subreddit: context.subredditName ?? '',
      subscribed: Boolean(subscribed),
      results,
    });
  } catch (error) {
    console.error('game failed', error);
    return fail(c, 'Could not load the meadow');
  }
});

api.post('/submit', async (c) => {
  try {
    const body = await readBody(c);
    const raw = body['path'];
    if (!Array.isArray(raw) || raw.length > 400) return fail(c, 'Bad walk', 400);
    const path = raw.map((v) => (typeof v === 'number' ? v : -1));
    const [date, id] = await Promise.all([resolveDate(), identity()]);
    const puzzle = await loadPuzzle(redis, date);
    const outcome = await recordWalk(redis, date, puzzle, id, path, avatarFor);
    if (!outcome.ok) return fail(c, `That walk doesn’t follow the rules (${outcome.reason})`, 400);
    return c.json<SubmitResponse>({
      type: 'submit',
      results: outcome.results,
      me: outcome.me,
      saved: outcome.saved,
    });
  } catch (error) {
    console.error('submit failed', error);
    return fail(c, 'Could not save your walk');
  }
});

api.post('/comment', async (c) => {
  try {
    const postId = context.postId;
    if (!isT3(postId)) return fail(c, 'No post to comment on', 400);
    const [date, id] = await Promise.all([resolveDate(), identity()]);
    if (!id.userId || !id.key) return fail(c, 'Log in to comment', 401);
    const body = await readBody(c);
    const note = typeof body['note'] === 'string' ? body['note'].trim().slice(0, 500) : '';
    const puzzle = await loadPuzzle(redis, date);
    const walk = await readWalk(redis, date, id);
    if (!walk) return fail(c, 'Finish the walk first', 400);
    const already = await redis.hGet(keys.commented(date), id.key);
    if (already) return fail(c, 'You already logged today’s walk', 409);

    const me = await readMe(redis, id);
    const line = scoreLine(puzzle, walk, me.streak);
    // A bare score goes under the pinned trail log; a personal note may stand alone.
    const parent = note ? postId : await ensurePin(postId, puzzle.number);
    if (!parent) return fail(c, 'Comments are unavailable right now');
    const comment = await reddit.submitComment({
      id: parent,
      text: note ? `${line}\n\n${note}` : line,
      runAs: 'USER',
    });
    await markCommented(redis, date, id, comment.id);
    return c.json<CommentResponse>({ type: 'comment', ok: true });
  } catch (error) {
    console.error('comment failed', error);
    return fail(c, 'Could not post your comment');
  }
});

api.post('/subscribe', async (c) => {
  try {
    const id = await identity();
    if (!id.userId) return fail(c, 'Log in to join', 401);
    await reddit.subscribeToCurrentSubreddit();
    await redis.set(keys.subscribed(id.userId), '1');
    return c.json<SubscribeResponse>({ type: 'subscribe', ok: true });
  } catch (error) {
    console.error('subscribe failed', error);
    return fail(c, 'Could not join right now');
  }
});
