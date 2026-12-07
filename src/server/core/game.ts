import { addDays, utcDate } from '../../shared/calendar';
import type {
  CrowdStats,
  LeaderEntry,
  MeStats,
  MyWalk,
  Results,
} from '../../shared/api';
import {
  edgeKey,
  generatePuzzle,
  routeKey,
  toPublic,
  validateWalk,
  type Puzzle,
} from '../../shared/puzzle';

/**
 * The subset of the Devvit Redis client this game uses. Written as an
 * interface so the same logic can run against an in-memory store locally.
 */
export type Db = {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options?: { nx?: boolean; expiration?: Date }
  ): Promise<string>;
  incrBy(key: string, value: number): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hSet(key: string, fieldValues: { [field: string]: string }): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: { by: 'score' | 'lex' | 'rank'; reverse?: boolean }
  ): Promise<{ member: string; score: number }[]>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
};

/**
 * Who is playing. `key` is the userId, or a logged-out device id.
 * `guest` is the device id even when logged in, so a walk made before
 * logging in can follow the player into their account.
 */
export type Identity = {
  key: string | null;
  userId: string | null;
  username: string | null;
  guest: string | null;
};

export type AvatarLookup = (username: string) => Promise<string | null>;

const LEADERS = 5;
const SECONDS_CAP = 99_999;

export const keys = {
  puzzle: (date: string) => `puzzle:v1:${date}`,
  postDate: (postId: string) => `post:${postId}:date`,
  postPin: (postId: string) => `post:${postId}:pin`,
  dailyPost: (date: string) => `daily:${date}:post`,
  dailyLock: (date: string) => `daily:${date}:lock`,
  players: (date: string) => `d:${date}:players`,
  count: (date: string) => `d:${date}:count`,
  parCount: (date: string) => `d:${date}:par`,
  histogram: (date: string) => `d:${date}:hist`,
  edges: (date: string) => `d:${date}:edges`,
  routes: (date: string) => `d:${date}:routes`,
  board: (date: string) => `d:${date}:lb`,
  starts: (date: string) => `d:${date}:start`,
  commented: (date: string) => `d:${date}:commented`,
  stats: (userId: string) => `u:${userId}:stats`,
  subscribed: (userId: string) => `u:${userId}:sub`,
  avatar: (name: string) => `avatar:${name}`,
};

type WalkRecord = {
  steps: number;
  route: string;
  seconds: number | null;
  at: number;
};

const num = (v: string | null | undefined): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const parseRecord = (raw: string | undefined): WalkRecord | null => {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (
      typeof v === 'object' &&
      v !== null &&
      'steps' in v &&
      'route' in v &&
      typeof v.steps === 'number' &&
      typeof v.route === 'string'
    ) {
      const seconds =
        'seconds' in v && typeof v.seconds === 'number' ? v.seconds : null;
      const at = 'at' in v && typeof v.at === 'number' ? v.at : 0;
      return { steps: v.steps, route: v.route, seconds, at };
    }
  } catch {
    // fall through
  }
  return null;
};

const routeToPath = (route: string): number[] =>
  route.split('.').map((part) => parseInt(part, 36));

const isPuzzle = (v: unknown): v is Puzzle =>
  typeof v === 'object' &&
  v !== null &&
  'grid' in v &&
  'solution' in v &&
  'par' in v &&
  typeof v.grid === 'string' &&
  Array.isArray(v.solution);

export const loadPuzzle = async (db: Db, date: string): Promise<Puzzle> => {
  const cached = await db.get(keys.puzzle(date));
  if (cached) {
    try {
      const parsed: unknown = JSON.parse(cached);
      if (isPuzzle(parsed)) return parsed;
    } catch {
      // regenerate below
    }
  }
  const puzzle = generatePuzzle(date);
  await db.set(keys.puzzle(date), JSON.stringify(puzzle));
  return puzzle;
};

export const readMe = async (db: Db, id: Identity, now = Date.now()): Promise<MeStats> => {
  if (!id.userId) {
    return { loggedIn: false, username: null, streak: 0, best: 0, played: 0, pars: 0 };
  }
  const s = await db.hGetAll(keys.stats(id.userId));
  const today = utcDate(new Date(now));
  const last = s['last'] ?? '';
  const alive = last === today || last === addDays(today, -1);
  return {
    loggedIn: true,
    username: id.username,
    streak: alive ? num(s['streak']) : 0,
    best: num(s['best']),
    played: num(s['played']),
    pars: num(s['pars']),
  };
};

const bumpStats = async (
  db: Db,
  userId: string,
  date: string,
  onPar: boolean,
  now: number
): Promise<void> => {
  const k = keys.stats(userId);
  const s = await db.hGetAll(k);
  let streak = num(s['streak']);
  let best = num(s['best']);
  let last = s['last'] ?? '';
  const today = utcDate(new Date(now));
  // Only today's meadow keeps a streak alive; archive walks still count as played.
  if (date === today && last !== today) {
    streak = last === addDays(today, -1) ? streak + 1 : 1;
    last = today;
    best = Math.max(best, streak);
  }
  await db.hSet(k, {
    streak: String(streak),
    best: String(best),
    last,
    played: String(num(s['played']) + 1),
    pars: String(num(s['pars']) + (onPar ? 1 : 0)),
  });
};

export const markStart = async (
  db: Db,
  date: string,
  id: Identity,
  now = Date.now()
): Promise<void> => {
  if (!id.key) return;
  await db.hSetNX(keys.starts(date), id.key, String(now));
};

const readLeaders = async (
  db: Db,
  date: string,
  avatarFor?: AvatarLookup
): Promise<LeaderEntry[]> => {
  const rows = await db.zRange(keys.board(date), 0, LEADERS - 1, { by: 'rank' });
  return Promise.all(
    rows.map(async ({ member, score }) => {
      const steps = Math.floor(score / 100_000);
      const seconds = score % 100_000;
      let avatar: string | null = null;
      if (avatarFor) {
        try {
          avatar = await avatarFor(member);
        } catch {
          avatar = null;
        }
      }
      return { name: member, steps, seconds, avatar };
    })
  );
};

export const readCrowd = async (
  db: Db,
  date: string,
  avatarFor?: AvatarLookup
): Promise<CrowdStats> => {
  const [players, parCount, histogram, edges, leaders] = await Promise.all([
    db.get(keys.count(date)),
    db.get(keys.parCount(date)),
    db.hGetAll(keys.histogram(date)),
    db.hGetAll(keys.edges(date)),
    readLeaders(db, date, avatarFor),
  ]);
  const edgeCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(edges)) edgeCounts[k] = num(v);
  const hist: Record<string, number> = {};
  for (const [k, v] of Object.entries(histogram)) hist[k] = num(v);
  return {
    players: num(players),
    parCount: num(parCount),
    histogram: hist,
    edges: edgeCounts,
    leaders,
  };
};

const buildMine = async (
  db: Db,
  date: string,
  id: Identity,
  record: WalkRecord
): Promise<MyWalk> => {
  const [sameRoute, rank, commented] = await Promise.all([
    db.hGet(keys.routes(date), record.route),
    id.username ? db.zRank(keys.board(date), id.username) : Promise.resolve(undefined),
    id.key ? db.hGet(keys.commented(date), id.key) : Promise.resolve(undefined),
  ]);
  return {
    steps: record.steps,
    path: routeToPath(record.route),
    seconds: record.seconds,
    rank: rank === undefined ? null : rank + 1,
    twins: Math.max(0, num(sameRoute) - 1),
    commented: Boolean(commented),
  };
};

export const readWalk = async (
  db: Db,
  date: string,
  id: Identity
): Promise<WalkRecord | null> => {
  if (!id.key) return null;
  return parseRecord(await db.hGet(keys.players(date), id.key));
};

export const readResults = async (
  db: Db,
  date: string,
  puzzle: Puzzle,
  id: Identity,
  avatarFor?: AvatarLookup
): Promise<Results | null> => {
  const record = await readWalk(db, date, id);
  if (!record) return null;
  const [mine, crowd] = await Promise.all([
    buildMine(db, date, id, record),
    readCrowd(db, date, avatarFor),
  ]);
  return { mine, crowd, solution: puzzle.solution };
};

export type WalkOutcome =
  | { ok: false; reason: string }
  | { ok: true; results: Results; me: MeStats; saved: boolean };

export const recordWalk = async (
  db: Db,
  date: string,
  puzzle: Puzzle,
  id: Identity,
  path: number[],
  avatarFor?: AvatarLookup,
  now = Date.now()
): Promise<WalkOutcome> => {
  const check = validateWalk(toPublic(puzzle), path);
  if (!check.ok) return { ok: false, reason: check.reason };

  const route = routeKey(path);
  let seconds: number | null = null;
  if (id.key) {
    const started = await db.hGet(keys.starts(date), id.key);
    if (started) {
      seconds = Math.min(SECONDS_CAP, Math.max(1, Math.round((now - num(started)) / 1000)));
    }
  }
  const record: WalkRecord = { steps: check.steps, route, seconds, at: now };

  if (!id.key) {
    // Nothing to key the walk on: show results, but don't count it.
    const crowd = await readCrowd(db, date, avatarFor);
    return {
      ok: true,
      saved: false,
      me: await readMe(db, id, now),
      results: {
        mine: { steps: check.steps, path, seconds: null, rank: null, twins: 0, commented: false },
        crowd,
        solution: puzzle.solution,
      },
    };
  }

  const fresh = await db.hSetNX(keys.players(date), id.key, JSON.stringify(record));
  if (fresh) {
    const onPar = check.steps === puzzle.par;
    const writes: Promise<unknown>[] = [
      db.incrBy(keys.count(date), 1),
      db.hIncrBy(keys.histogram(date), String(check.steps), 1),
      db.hIncrBy(keys.routes(date), route, 1),
    ];
    if (onPar) writes.push(db.incrBy(keys.parCount(date), 1));
    for (let i = 1; i < path.length; i++) {
      writes.push(db.hIncrBy(keys.edges(date), edgeKey(path[i - 1] ?? 0, path[i] ?? 0), 1));
    }
    if (id.username) {
      writes.push(
        db.zAdd(keys.board(date), {
          member: id.username,
          score: check.steps * 100_000 + (seconds ?? SECONDS_CAP),
        })
      );
    }
    if (id.userId) writes.push(bumpStats(db, id.userId, date, onPar, now));
    await Promise.all(writes);
  }

  const results = await readResults(db, date, puzzle, id, avatarFor);
  if (!results) return { ok: false, reason: 'storage' };
  return { ok: true, saved: true, results, me: await readMe(db, id, now) };
};

/**
 * Logging in reloads the game; if this device already walked today's meadow
 * as a guest, credit that walk to the account (streak, leaderboard).
 */
export const adoptGuestWalk = async (
  db: Db,
  date: string,
  puzzle: Puzzle,
  id: Identity,
  now = Date.now()
): Promise<boolean> => {
  if (!id.userId || !id.guest || id.guest === id.key) return false;
  const raw = await db.hGet(keys.players(date), id.guest);
  const record = parseRecord(raw);
  if (!raw || !record) return false;
  const moved = await db.hSetNX(keys.players(date), id.userId, raw);
  if (!moved) return false;
  const writes: Promise<unknown>[] = [
    bumpStats(db, id.userId, date, record.steps === puzzle.par, now),
  ];
  if (id.username) {
    writes.push(
      db.zAdd(keys.board(date), {
        member: id.username,
        score: record.steps * 100_000 + (record.seconds ?? SECONDS_CAP),
      })
    );
  }
  // The walk was already counted in the crowd stats when it was made.
  await Promise.all(writes);
  return true;
};

export const summary = async (
  db: Db,
  date: string,
  id: Identity
): Promise<{ players: number; parCount: number; mySteps: number | null }> => {
  const [players, parCount, record] = await Promise.all([
    db.get(keys.count(date)),
    db.get(keys.parCount(date)),
    readWalk(db, date, id),
  ]);
  return { players: num(players), parCount: num(parCount), mySteps: record?.steps ?? null };
};

/** Spoiler-free result line for comments. */
export const scoreLine = (
  puzzle: Puzzle,
  walk: { steps: number; seconds: number | null },
  streak: number
): string => {
  const diff = walk.steps - puzzle.par;
  const verdict = diff === 0 ? 'par ⛳' : `+${diff} over par`;
  const parts = [
    `**Trodden #${puzzle.number}** · ${puzzle.dayName}`,
    `${walk.steps} steps (${verdict})`,
    `${'🏮'.repeat(puzzle.lanterns.length)}`,
  ];
  if (walk.seconds !== null && walk.seconds < SECONDS_CAP) {
    const m = Math.floor(walk.seconds / 60);
    const s = String(walk.seconds % 60).padStart(2, '0');
    parts.push(`⏱ ${m}:${s}`);
  }
  if (streak > 1) parts.push(`🔥 ${streak}-day streak`);
  return parts.join(' · ');
};

export const markCommented = async (
  db: Db,
  date: string,
  id: Identity,
  commentId: string
): Promise<void> => {
  if (!id.key) return;
  await db.hSet(keys.commented(date), { [id.key]: commentId });
};
