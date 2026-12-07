import type { PublicPuzzle } from './puzzle';

export type MeStats = {
  loggedIn: boolean;
  username: string | null;
  /** Consecutive daily meadows walked, counting today or yesterday. */
  streak: number;
  best: number;
  played: number;
  pars: number;
};

export type LeaderEntry = {
  name: string;
  steps: number;
  seconds: number;
  avatar: string | null;
};

export type CrowdStats = {
  players: number;
  parCount: number;
  /** steps → number of walkers */
  histogram: Record<string, number>;
  /** "a-b" cell pair → number of walkers who used that edge */
  edges: Record<string, number>;
  leaders: LeaderEntry[];
};

export type MyWalk = {
  steps: number;
  path: number[];
  seconds: number | null;
  rank: number | null;
  /** Other walkers who took exactly the same route. */
  twins: number;
  commented: boolean;
};

export type Results = {
  mine: MyWalk;
  crowd: CrowdStats;
  solution: number[];
};

export type GameResponse = {
  type: 'game';
  puzzle: PublicPuzzle;
  isToday: boolean;
  nextDayName: string;
  me: MeStats;
  subreddit: string;
  subscribed: boolean;
  results: Results | null;
};

export type SummaryResponse = {
  type: 'summary';
  puzzle: PublicPuzzle;
  isToday: boolean;
  players: number;
  parCount: number;
  me: MeStats;
  mySteps: number | null;
};

export type SubmitRequest = { path: number[] };

export type SubmitResponse = {
  type: 'submit';
  results: Results;
  me: MeStats;
  /** False when the walk could not be saved (logged out with no device id). */
  saved: boolean;
};

export type CommentRequest = { note: string };
export type CommentResponse = { type: 'comment'; ok: true };

export type SubscribeResponse = { type: 'subscribe'; ok: true };

export type ErrorResponse = { status: 'error'; message: string };
