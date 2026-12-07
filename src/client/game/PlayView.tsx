import { useEffect, useState } from 'react';
import { shortDate, weekdayName } from '../../shared/calendar';
import type { Feature, PublicPuzzle } from '../../shared/puzzle';
import { Board } from '../board/Board';
import { load, save } from '../lib/storage';
import { sound } from '../lib/sound';
import { useFit } from './hooks';
import { LanternGlyph, RestartIcon, SoundIcon, UndoIcon } from './icons';
import { Button, Pips, Wordmark } from './ui';
import { useWalk } from './useWalk';

const FEATURE_CHIPS: Record<Feature, { label: string; hint: string }> = {
  mud: { label: 'Mud · 3 steps', hint: 'Squelchy. Each mud tile costs 3 steps.' },
  river: { label: 'Bridge · straight across', hint: 'Cross bridges end to end, no turning.' },
  stile: { label: 'Stile · one way', hint: 'Stiles let you through in the arrow’s direction only.' },
};

type Props = {
  puzzle: PublicPuzzle;
  isToday: boolean;
  saving: boolean;
  onFinish: (path: number[]) => void;
};

export const PlayView = ({ puzzle, isToday, saving, onFinish }: Props) => {
  const walk = useWalk(puzzle, saving);
  const [muted, setMuted] = useState(sound.isMuted());
  const [highlight, setHighlight] = useState<{ feature: Feature; id: number } | null>(null);
  const [chipHint, setChipHint] = useState<string | null>(null);
  const [coachedBefore] = useState(() => load('trodden:coached') === '1');
  const coach = !coachedBefore && walk.path.length <= 1;
  // Room is reserved above and below the board for the lantern row and the hint.
  const [boxRef, size] = useFit((puzzle.w * 100 + 28) / (puzzle.h * 100 + 28), 76);

  const remaining = puzzle.lanterns.length - walk.lit;
  const over = walk.steps - puzzle.par;

  useEffect(() => {
    if (walk.path.length > 1) save('trodden:coached', '1');
  }, [walk.path.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (walk.arrived || saving) return;
      const dirs: Record<string, 0 | 1 | 2 | 3> = {
        ArrowUp: 0, w: 0, ArrowRight: 1, d: 1, ArrowDown: 2, s: 2, ArrowLeft: 3, a: 3,
      };
      const dir = dirs[e.key];
      if (dir !== undefined) {
        e.preventDefault();
        walk.move(dir);
      } else if (e.key === 'Backspace' || e.key === 'z') {
        e.preventDefault();
        walk.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, walk]);

  let hint: string;
  if (walk.notice) hint = walk.notice.text;
  else if (chipHint) hint = chipHint;
  else if (walk.path.length <= 1) hint = 'Drag from the gate to start walking.';
  else if (remaining > 0) hint = `Light every lantern · ${remaining} to go`;
  else hint = 'Every lantern is lit. Head for the arch.';

  const pickFeature = (feature: Feature) => {
    setHighlight((h) => ({ feature, id: (h?.id ?? 0) + 1 }));
    setChipHint(FEATURE_CHIPS[feature].hint);
    window.setTimeout(() => setChipHint(null), 2600);
  };

  return (
    <div className="tg-sky relative flex h-full flex-col overflow-hidden">
      <header className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <Wordmark size="sm" />
            <span className="font-display text-lg text-mist">#{puzzle.number}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sage">
            <span className="whitespace-nowrap">
              {weekdayName(puzzle.date).slice(0, 3)}, {shortDate(puzzle.date)} · {puzzle.dayName}
            </span>
            <Pips level={puzzle.level} />
            {!isToday && <span className="rounded-full bg-fern px-2 py-0.5 text-[11px] text-sage ring-1 ring-ivy">Archive</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className="rounded-2xl bg-moss/90 px-3 py-1.5 text-right ring-1 ring-ivy"
            aria-live="polite"
            aria-label={`${walk.steps} steps, par ${puzzle.par}`}
          >
            <div className="font-display text-xl leading-none tabular-nums text-cream">
              {walk.steps}
              <span className="ml-1 text-sm text-mist">/ {puzzle.par}</span>
            </div>
            <div className={`mt-0.5 text-[10px] font-semibold uppercase tracking-wider ${over > 0 ? 'text-rose' : 'text-mist'}`}>
              {over > 0 ? `${over} over par` : 'steps · par'}
            </div>
          </div>
          <button
            type="button"
            className="grid h-11 w-11 place-items-center rounded-full text-sage hover:bg-fern hover:text-cream"
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            onClick={() => {
              sound.setMuted(!muted);
              setMuted(!muted);
            }}
          >
            <SoundIcon muted={muted} />
          </button>
        </div>
      </header>

      <main ref={boxRef} className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-3 py-1">
        <div className="flex h-7 items-center justify-center gap-1.5" aria-label={`${walk.lit} of ${puzzle.lanterns.length} lanterns lit`}>
          {puzzle.lanterns.map((cell, i) => (
            <LanternGlyph key={cell} lit={i < walk.lit} size={26} />
          ))}
        </div>
        {size.width > 0 && (
          <div style={{ width: size.width, height: size.height }}>
            <Board
              puzzle={puzzle}
              mode="play"
              path={walk.path}
              flash={walk.flash}
              highlight={highlight}
              coach={coach}
              onCellDown={walk.onCellDown}
              onCellDrag={walk.onCellDrag}
              label={`Meadow ${puzzle.w} by ${puzzle.h}. ${hint}`}
            />
          </div>
        )}
        <p
          key={walk.notice?.id ?? 'hint'}
          className={`min-h-5 text-center text-sm ${walk.notice ? 'tg-shake text-rose' : 'text-sage'}`}
          aria-live="polite"
        >
          {hint}
        </p>
      </main>

      {puzzle.features.length > 0 && (
        <div className="mt-2 flex flex-wrap justify-center gap-1.5 px-3">
          {puzzle.features.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => pickFeature(f)}
              className="rounded-full bg-moss px-3 py-1 text-xs text-sage ring-1 ring-ivy hover:text-cream"
            >
              {FEATURE_CHIPS[f].label}
            </button>
          ))}
        </div>
      )}

      <footer className="flex items-center justify-center gap-2 px-4 pt-2 pb-4">
        <Button variant="secondary" onClick={walk.undo} disabled={walk.path.length <= 1 || saving} aria-label="Undo last step">
          <UndoIcon /> Undo
        </Button>
        <Button variant="ghost" onClick={walk.restart} disabled={walk.path.length <= 1 || saving} aria-label="Start over">
          <RestartIcon /> Start over
        </Button>
      </footer>

      {walk.arrived && (
        <ArriveSheet
          steps={walk.steps}
          par={puzzle.par}
          saving={saving}
          onRewind={walk.undo}
          onFinish={() => {
            sound.finish(walk.steps === puzzle.par);
            walk.clearSaved();
            onFinish(walk.path);
          }}
        />
      )}
    </div>
  );
};

const ArriveSheet = ({
  steps,
  par,
  saving,
  onRewind,
  onFinish,
}: {
  steps: number;
  par: number;
  saving: boolean;
  onRewind: () => void;
  onFinish: () => void;
}) => {
  const onPar = steps === par;
  return (
    <div className="absolute inset-0 flex items-end justify-center bg-night/40 p-3" role="dialog" aria-modal="true" aria-labelledby="arrive-title">
      <div className="tg-rise w-full max-w-md rounded-3xl bg-moss p-5 shadow-2xl ring-1 ring-ivy">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-mist">You reached the gate</p>
        <h2 id="arrive-title" className="mt-1 font-display text-3xl text-cream">
          {onPar ? (
            <>
              <span className="text-ember">Par.</span> {steps} steps
            </>
          ) : (
            <>
              {steps} steps <span className="text-rose">+{steps - par}</span>
            </>
          )}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-sage">
          {onPar
            ? 'That’s the shortest walk there is. Finish to see the trails everyone else wore into the grass.'
            : `Par is ${par}. Finish here, or step back and hunt for a shorter way. Only your first finish counts.`}
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onRewind} disabled={saving}>
            {onPar ? 'Step back' : 'Keep looking'}
          </Button>
          <Button className="flex-1" onClick={onFinish} disabled={saving}>
            {saving ? 'Saving…' : 'Finish walk'}
          </Button>
        </div>
      </div>
    </div>
  );
};
