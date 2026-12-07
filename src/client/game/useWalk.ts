import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkStep,
  dirBetween,
  pathSteps,
  PROBLEM_TEXT,
  type Dir,
  type PublicPuzzle,
} from '../../shared/puzzle';
import { load, save } from '../lib/storage';
import { sound } from '../lib/sound';

export type Notice = { text: string; id: number };

const storageKey = (date: string) => `trodden:walk:${date}`;

/** Re-checks a saved walk step by step; drops anything after a bad step. */
const restore = (puzzle: PublicPuzzle): number[] => {
  const raw = load(storageKey(puzzle.date));
  const out = [puzzle.start];
  if (!raw) return out;
  try {
    const cells: unknown = JSON.parse(raw);
    if (!Array.isArray(cells)) return out;
    for (const cell of cells.slice(1)) {
      if (typeof cell !== 'number' || checkStep(puzzle, out, cell)) break;
      out.push(cell);
    }
  } catch {
    // start fresh
  }
  return out;
};

const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;

const neighbour = (puzzle: PublicPuzzle, cell: number, dir: Dir): number => {
  const x = (cell % puzzle.w) + DX[dir];
  const y = Math.floor(cell / puzzle.w) + DY[dir];
  if (x < 0 || y < 0 || x >= puzzle.w || y >= puzzle.h) return -1;
  return y * puzzle.w + x;
};

export const useWalk = (puzzle: PublicPuzzle, locked: boolean) => {
  const [path, setPathState] = useState<number[]>(() => restore(puzzle));
  const pathRef = useRef(path);
  const [flash, setFlash] = useState<{ cell: number; id: number } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [bumpId, setBumpId] = useState(0);
  const noticeTimer = useRef<number | undefined>(undefined);
  const lastBump = useRef({ cell: -1, at: 0 });

  const setPath = useCallback(
    (next: number[]) => {
      pathRef.current = next;
      setPathState(next);
      save(storageKey(puzzle.date), JSON.stringify(next));
    },
    [puzzle.date]
  );

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const tell = useCallback((text: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice({ text, id: Date.now() });
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  }, []);

  const bump = useCallback(
    (cell: number, text: string) => {
      const now = Date.now();
      // Dragging along a wall shouldn't buzz on every pointer move.
      if (lastBump.current.cell === cell && now - lastBump.current.at < 700) return;
      lastBump.current = { cell, at: now };
      if (cell >= 0) setFlash({ cell, id: now });
      setBumpId(now);
      tell(text);
      sound.bump();
    },
    [tell]
  );

  /** Tries one step from the end of the walk. Returns true if taken. */
  const step = useCallback(
    (to: number): boolean => {
      const current = pathRef.current;
      const problem = checkStep(puzzle, current, to);
      if (problem) {
        if (problem !== 'finished') bump(to, PROBLEM_TEXT[problem]);
        return false;
      }
      const next = [...current, to];
      setPath(next);
      if (puzzle.lanterns.includes(to)) {
        const litCount = puzzle.lanterns.filter((l) => next.includes(l)).length;
        sound.lantern(litCount - 1);
      } else {
        sound.step();
      }
      return true;
    },
    [bump, puzzle, setPath]
  );

  const rewindTo = useCallback(
    (index: number) => {
      const current = pathRef.current;
      if (index < current.length - 1) setPath(current.slice(0, index + 1));
    },
    [setPath]
  );

  const onCellDown = useCallback(
    (cell: number) => {
      if (locked) return;
      const current = pathRef.current;
      const index = current.indexOf(cell);
      if (index >= 0) {
        rewindTo(index);
        return;
      }
      const last = current[current.length - 1] ?? puzzle.start;
      if (dirBetween(puzzle.w, last, cell) !== -1) {
        step(cell);
      } else {
        bump(-1, 'Keep going from the end of your trail.');
      }
    },
    [bump, locked, puzzle.start, puzzle.w, rewindTo, step]
  );

  const onCellDrag = useCallback(
    (cell: number) => {
      if (locked) return;
      const current = pathRef.current;
      const index = current.indexOf(cell);
      if (index >= 0) {
        rewindTo(index);
        return;
      }
      // Fast swipes can skip cells: walk toward the pointer one tile at a time.
      for (let guard = 0; guard < 8; guard++) {
        const now = pathRef.current;
        const last = now[now.length - 1] ?? puzzle.start;
        if (last === cell) return;
        const dx = (cell % puzzle.w) - (last % puzzle.w);
        const dy = Math.floor(cell / puzzle.w) - Math.floor(last / puzzle.w);
        let dir: Dir;
        if (Math.abs(dx) >= Math.abs(dy)) dir = dx > 0 ? 1 : 3;
        else dir = dy > 0 ? 2 : 0;
        const next = neighbour(puzzle, last, dir);
        if (next < 0 || !step(next)) return;
      }
    },
    [locked, puzzle, rewindTo, step]
  );

  const move = useCallback(
    (dir: Dir) => {
      if (locked) return;
      const current = pathRef.current;
      const last = current[current.length - 1] ?? puzzle.start;
      const prev = current[current.length - 2];
      const next = neighbour(puzzle, last, dir);
      if (next < 0) {
        bump(-1, PROBLEM_TEXT.edge);
        return;
      }
      if (next === prev) {
        rewindTo(current.length - 2);
        return;
      }
      step(next);
    },
    [bump, locked, puzzle, rewindTo, step]
  );

  const undo = useCallback(() => {
    if (pathRef.current.length > 1) rewindTo(pathRef.current.length - 2);
  }, [rewindTo]);

  const restart = useCallback(() => setPath([puzzle.start]), [puzzle.start, setPath]);

  const lit = puzzle.lanterns.filter((l) => path.includes(l)).length;
  const steps = pathSteps(puzzle.grid, path);
  const arrived = path[path.length - 1] === puzzle.exit;

  return {
    path,
    steps,
    lit,
    arrived,
    flash,
    notice,
    bumpId,
    onCellDown,
    onCellDrag,
    move,
    undo,
    restart,
    clearSaved: () => save(storageKey(puzzle.date), null),
  };
};
