import {
  memo,
  useId,
  useMemo,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { hashString, tileAt, type Feature, type PublicPuzzle } from '../../shared/puzzle';

const C = 100; // one cell, in SVG units
const PAD = 14;

export type BoardMode = 'play' | 'preview' | 'results';

export type Layers = { crowd: boolean; mine: boolean; par: boolean };

export type BoardProps = {
  puzzle: PublicPuzzle;
  mode: BoardMode;
  path?: readonly number[];
  crowd?: Record<string, number>;
  solution?: readonly number[];
  layers?: Layers;
  flash?: { cell: number; id: number } | null;
  highlight?: { feature: Feature; id: number } | null;
  coach?: boolean;
  onCellDown?: (cell: number) => void;
  onCellDrag?: (cell: number) => void;
  onRelease?: () => void;
  className?: string;
  label: string;
};

const center = (w: number, cell: number): [number, number] => [
  (cell % w) * C + C / 2,
  Math.floor(cell / w) * C + C / 2,
];

const pathD = (w: number, cells: readonly number[]): string =>
  cells
    .map((cell, i) => {
      const [x, y] = center(w, cell);
      return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
    })
    .join(' ');

const featureOfTile = (tile: string): Feature | null => {
  if (tile === 'm') return 'mud';
  if (tile === '|' || tile === '-') return 'river';
  if ('^>v<'.includes(tile) && tile !== '') return 'stile';
  return null;
};

const STILE_ROTATION: Record<string, number> = { '^': 0, '>': 90, v: 180, '<': 270 };

// --- tile art, drawn in a 100×100 local box --------------------------------

const Tufts = ({ seed }: { seed: number }) => {
  if (seed % 5 === 0) return null;
  const x = 22 + (seed % 56);
  const y = 30 + ((seed >> 8) % 48);
  return (
    <path
      d={`M${x} ${y} q-2 -7 -7 -9 M${x} ${y} q0 -8 1 -11 M${x} ${y} q2 -7 7 -8`}
      stroke="#2b5644"
      strokeWidth={3}
      strokeLinecap="round"
      fill="none"
      opacity={0.75}
    />
  );
};

const Rock = () => (
  <g>
    <ellipse cx={50} cy={72} rx={32} ry={9} fill="#000" opacity={0.28} />
    <path d="M20 70 Q16 44 36 34 Q54 22 72 34 Q86 46 80 70 Z" fill="#56615c" />
    <path d="M20 70 Q30 60 50 62 Q70 64 80 70 Z" fill="#46504b" />
    <path d="M34 42 Q46 32 60 35" stroke="#8a9690" strokeWidth={5} strokeLinecap="round" fill="none" />
  </g>
);

const Tree = ({ seed }: { seed: number }) => {
  const tilt = (seed % 7) - 3;
  return (
    <g transform={`rotate(${tilt} 50 50)`}>
      <ellipse cx={52} cy={78} rx={30} ry={9} fill="#000" opacity={0.3} />
      <rect x={46} y={58} width={9} height={22} rx={3} fill="#4b3523" />
      <circle cx={50} cy={44} r={30} fill="#1b4a31" />
      <circle cx={40} cy={38} r={18} fill="#22593b" />
      <circle cx={60} cy={32} r={13} fill="#2c6c48" />
      <circle cx={36} cy={30} r={5} fill="#3b8059" opacity={0.7} />
    </g>
  );
};

const Water = ({ seed }: { seed: number }) => (
  <g>
    <rect x={0} y={0} width={C} height={C} fill="#123349" />
    <g stroke="#2a6587" strokeWidth={4} strokeLinecap="round" fill="none" className="tg-waves">
      <path d={`M${10 + (seed % 12)} 36 q9 -7 18 0 t18 0`} />
      <path d={`M${36 + (seed % 16)} 70 q9 -7 18 0 t18 0`} />
    </g>
  </g>
);

const Bridge = () => (
  <g>
    <rect x={0} y={0} width={C} height={C} fill="#123349" />
    <rect x={22} y={-6} width={56} height={C + 12} rx={4} fill="#86643f" />
    {[6, 22, 38, 54, 70, 86].map((y) => (
      <line key={y} x1={24} x2={76} y1={y} y2={y} stroke="#5e4429" strokeWidth={3} />
    ))}
    <rect x={16} y={-6} width={8} height={C + 12} rx={3} fill="#5e4429" />
    <rect x={76} y={-6} width={8} height={C + 12} rx={3} fill="#5e4429" />
  </g>
);

const Mud = ({ seed }: { seed: number }) => (
  <g>
    <rect x={0} y={0} width={C} height={C} fill="#3b2b1e" />
    <ellipse cx={30 + (seed % 20)} cy={36} rx={18} ry={9} fill="#4a3727" />
    <ellipse cx={62} cy={64 - (seed % 14)} rx={16} ry={8} fill="#4a3727" />
    <circle cx={64} cy={30} r={4} fill="none" stroke="#6a5038" strokeWidth={3} />
    <circle cx={30} cy={70} r={3} fill="none" stroke="#6a5038" strokeWidth={3} />
    <g fill="#b48b5c">
      <circle cx={74} cy={86} r={4} />
      <circle cx={84} cy={86} r={4} />
      <circle cx={84} cy={76} r={4} />
    </g>
  </g>
);

const Stile = ({ tile }: { tile: string }) => (
  <g transform={`rotate(${STILE_ROTATION[tile] ?? 0} 50 50)`}>
    <rect x={8} y={58} width={84} height={10} rx={3} fill="#6e5032" />
    <rect x={8} y={74} width={84} height={8} rx={3} fill="#5c4229" />
    <rect x={10} y={52} width={10} height={36} rx={3} fill="#4b3523" />
    <rect x={80} y={52} width={10} height={36} rx={3} fill="#4b3523" />
    <path
      d="M30 44 L50 22 L70 44"
      stroke="#ffcf7a"
      strokeWidth={9}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </g>
);

const Lantern = ({ lit }: { lit: boolean }) => (
  <g className={lit ? 'tg-lantern tg-lantern-lit' : 'tg-lantern'}>
    <ellipse cx={50} cy={88} rx={20} ry={6} fill="#000" opacity={0.3} />
    <rect x={46.5} y={58} width={7} height={30} rx={2} fill={lit ? '#5a4128' : '#4a3a29'} />
    <path d="M30 28 L50 12 L70 28 Z" fill={lit ? '#a8702f' : '#8a6a3e'} />
    <rect
      x={31}
      y={26}
      width={38}
      height={34}
      rx={8}
      fill={lit ? '#ffe2a0' : '#191812'}
      stroke={lit ? '#ffad3b' : '#d2ab64'}
      strokeWidth={5}
    />
    {lit ? (
      <circle cx={50} cy={43} r={8} fill="#fffaf0" />
    ) : (
      <g stroke="#7d6a48" strokeWidth={3} strokeLinecap="round">
        <line x1={50} y1={33} x2={50} y2={53} />
        <line x1={40} y1={43} x2={60} y2={43} />
      </g>
    )}
  </g>
);

const StartGate = () => (
  <g>
    <rect x={14} y={40} width={10} height={48} rx={3} fill="#6e5032" />
    <rect x={76} y={40} width={10} height={48} rx={3} fill="#6e5032" />
    <path d="M24 50 L44 40 L44 80 L24 86 Z" fill="#8a6843" opacity={0.95} />
    <line x1={24} y1={62} x2={44} y2={56} stroke="#5c4229" strokeWidth={3} />
  </g>
);

const ExitArch = ({ open }: { open: boolean }) => (
  <g>
    {open && <circle cx={50} cy={56} r={40} fill="#ffcf7a" opacity={0.22} className="tg-pulse" />}
    <path
      d="M22 92 V48 A28 28 0 0 1 78 48 V92"
      fill={open ? '#ffcf7a' : '#0d1a15'}
      fillOpacity={open ? 0.28 : 0.85}
      stroke={open ? '#ffcf7a' : '#7d6243'}
      strokeWidth={9}
      strokeLinecap="round"
    />
    <path d="M30 26 Q50 10 70 26" stroke="#2c6c48" strokeWidth={7} strokeLinecap="round" fill="none" />
  </g>
);

const tileArt = (tile: string, seed: number, lit: boolean, open: boolean): ReactNode => {
  switch (tile) {
    case '#':
      return <Rock />;
    case 'T':
      return <Tree seed={seed} />;
    case '~':
      return <Water seed={seed} />;
    case '|':
    case '-':
      return <Bridge />;
    case 'm':
      return <Mud seed={seed} />;
    case '^':
    case '>':
    case 'v':
    case '<':
      return <Stile tile={tile} />;
    case 'L':
      return <Lantern lit={lit} />;
    case 'S':
      return <StartGate />;
    case 'E':
      return <ExitArch open={open} />;
    default:
      return null;
  }
};

// Static terrain is memoised: it only changes when a lantern lights up.
const Terrain = memo(function Terrain({
  puzzle,
  litKey,
  open,
}: {
  puzzle: PublicPuzzle;
  litKey: string;
  open: boolean;
}) {
  const lit = new Set(litKey ? litKey.split(',').map(Number) : []);
  const salt = hashString(puzzle.date);
  const cells: ReactNode[] = [];
  for (let cell = 0; cell < puzzle.w * puzzle.h; cell++) {
    const x = cell % puzzle.w;
    const y = Math.floor(cell / puzzle.w);
    const tile = tileAt(puzzle.grid, cell);
    const seed = hashString(`${salt}:${cell}`);
    cells.push(
      <g key={cell} transform={`translate(${x * C} ${y * C})`}>
        <rect
          width={C}
          height={C}
          fill={(x + y) % 2 === 0 ? '#16301f' : '#183424'}
        />
        {(tile === '.' || tile === 'L' || tile === 'S' || tile === 'E') && <Tufts seed={seed} />}
        {tile === 'L' ? null : tileArt(tile, seed, lit.has(cell), open)}
      </g>
    );
  }
  const lines: ReactNode[] = [];
  for (let x = 1; x < puzzle.w; x++) {
    lines.push(<line key={`v${x}`} x1={x * C} x2={x * C} y1={0} y2={puzzle.h * C} />);
  }
  for (let y = 1; y < puzzle.h; y++) {
    lines.push(<line key={`h${y}`} x1={0} x2={puzzle.w * C} y1={y * C} y2={y * C} />);
  }
  return (
    <g>
      {cells}
      <g stroke="#0a1611" strokeWidth={2} opacity={0.55} pointerEvents="none">
        {lines}
      </g>
    </g>
  );
});

export const Board = ({
  puzzle,
  mode,
  path = [],
  crowd,
  solution,
  layers = { crowd: true, mine: true, par: false },
  flash,
  highlight,
  coach,
  onCellDown,
  onCellDrag,
  onRelease,
  className,
  label,
}: BoardProps) => {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const lastCell = useRef(-1);
  const { w, h } = puzzle;
  const width = w * C;
  const height = h * C;

  const litCells = useMemo(() => {
    if (mode !== 'play') return mode === 'results' ? puzzle.lanterns : [];
    return puzzle.lanterns.filter((l) => path.includes(l));
  }, [mode, path, puzzle.lanterns]);
  const allLit = litCells.length === puzzle.lanterns.length;
  const litKey = litCells.join(',');

  const crowdLines = useMemo(() => {
    if (!crowd) return [];
    const entries = Object.entries(crowd);
    const max = entries.reduce((m, [, v]) => Math.max(m, v), 1);
    return entries.map(([key, count]) => {
      const [a = 0, b = 0] = key.split('-').map(Number);
      const [x1, y1] = center(w, a);
      const [x2, y2] = center(w, b);
      const t = Math.sqrt(count / max);
      return { key, x1, y1, x2, y2, t };
    });
  }, [crowd, w]);

  const pointToCell = (e: ReactPointerEvent<SVGSVGElement>, inset: number): number => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return -1;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const x = Math.floor(p.x / C);
    const y = Math.floor(p.y / C);
    if (x < 0 || y < 0 || x >= w || y >= h) return -1;
    // While dragging, ignore the corners of a cell so diagonal swipes don't skip.
    const dx = Math.abs(p.x - (x * C + C / 2));
    const dy = Math.abs(p.y - (y * C + C / 2));
    if (dx > C / 2 - inset || dy > C / 2 - inset) return -1;
    return y * w + x;
  };

  const interactive = mode === 'play';
  const handlers = interactive
    ? {
        onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => {
          const cell = pointToCell(e, 0);
          if (cell < 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          lastCell.current = cell;
          onCellDown?.(cell);
        },
        onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => {
          if (!dragging.current) return;
          const cell = pointToCell(e, 14);
          if (cell < 0 || cell === lastCell.current) return;
          lastCell.current = cell;
          onCellDrag?.(cell);
        },
        onPointerUp: () => {
          dragging.current = false;
          lastCell.current = -1;
          onRelease?.();
        },
        onPointerCancel: () => {
          dragging.current = false;
          lastCell.current = -1;
          onRelease?.();
        },
      }
    : {};

  const showMine = mode === 'play' || (mode === 'results' && layers.mine);
  const walker = path.length > 0 && mode === 'play' ? center(w, path[path.length - 1] ?? 0) : null;
  const coachTarget = coach ? firstOpenNeighbour(puzzle) : null;

  return (
    <svg
      ref={svgRef}
      viewBox={`${-PAD} ${-PAD} ${width + PAD * 2} ${height + PAD * 2}`}
      className={`tg-board tg-board-${mode} ${className ?? ''}`}
      role="img"
      aria-label={label}
      {...handlers}
    >
      <defs>
        <radialGradient id={`${uid}-glow`}>
          <stop offset="0" stopColor="#ffc864" stopOpacity={0.5} />
          <stop offset="0.5" stopColor="#ffad3b" stopOpacity={0.14} />
          <stop offset="1" stopColor="#ffad3b" stopOpacity={0} />
        </radialGradient>
        <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={9} />
        </filter>
        <clipPath id={`${uid}-clip`}>
          <rect x={0} y={0} width={width} height={height} rx={22} />
        </clipPath>
      </defs>

      <rect
        x={-PAD}
        y={-PAD}
        width={width + PAD * 2}
        height={height + PAD * 2}
        rx={32}
        fill="#0c1a14"
        stroke="#21402f"
        strokeWidth={3}
      />

      <g clipPath={`url(#${uid}-clip)`}>
        <Terrain puzzle={puzzle} litKey={litKey} open={allLit} />

        {/* night shade, lifted by lantern light */}
        <rect width={width} height={height} fill="#06100c" opacity={mode === 'results' ? 0.5 : 0.28} />
        <g style={{ mixBlendMode: 'screen' }}>
          {litCells.map((cell) => {
            const [x, y] = center(w, cell);
            return <circle key={cell} cx={x} cy={y} r={175} fill={`url(#${uid}-glow)`} className="tg-glow" />;
          })}
        </g>

        {mode === 'results' && layers.crowd && crowdLines.length > 0 && (
          <g strokeLinecap="round" className="tg-crowd">
            <g filter={`url(#${uid}-soft)`}>
              {crowdLines.map((l) => (
                <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#7ff0d2" strokeWidth={10 + 30 * l.t} opacity={0.12 + 0.45 * l.t} />
              ))}
            </g>
            {crowdLines.map((l) => (
              <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#b8fff0" strokeWidth={3 + 11 * l.t} opacity={0.25 + 0.7 * l.t} />
            ))}
          </g>
        )}

        {mode === 'results' && layers.par && solution && solution.length > 1 && (
          <path
            d={pathD(w, solution)}
            fill="none"
            stroke="#ffcf7a"
            strokeWidth={9}
            strokeDasharray="16 16"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="tg-march"
          />
        )}

        {showMine && path.length > 1 && (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={pathD(w, path)} stroke="#20160c" strokeOpacity={0.55} strokeWidth={42} />
            <path d={pathD(w, path)} stroke={mode === 'results' ? '#e9d3a4' : '#c9a66d'} strokeWidth={mode === 'results' ? 16 : 28} />
            {mode === 'play' && (
              <path d={pathD(w, path)} stroke="#f0d9a8" strokeWidth={6} strokeDasharray="0.1 24" />
            )}
          </g>
        )}

        {puzzle.lanterns.map((cell) => (
          <g key={`lantern-${cell}`} transform={`translate(${(cell % w) * C} ${Math.floor(cell / w) * C})`}>
            <Lantern lit={litCells.includes(cell)} />
          </g>
        ))}

        {highlight &&
          Array.from(puzzle.grid).map((tile, cell) =>
            featureOfTile(tile) === highlight.feature ? (
              <rect
                key={`${highlight.id}-${cell}`}
                x={(cell % w) * C + 5}
                y={Math.floor(cell / w) * C + 5}
                width={C - 10}
                height={C - 10}
                rx={16}
                fill="none"
                stroke="#ffcf7a"
                strokeWidth={6}
                className="tg-highlight"
              />
            ) : null
          )}

        {flash && (
          <rect
            key={flash.id}
            x={(flash.cell % w) * C + 4}
            y={Math.floor(flash.cell / w) * C + 4}
            width={C - 8}
            height={C - 8}
            rx={18}
            fill="#ff7a66"
            className="tg-flash"
          />
        )}

        {walker && (
          <g className={path.length === 1 ? 'tg-walker tg-walker-idle' : 'tg-walker'}>
            <circle cx={walker[0]} cy={walker[1]} r={30} fill="#ffcf7a" opacity={0.25} className="tg-ring" />
            <circle cx={walker[0]} cy={walker[1]} r={17} fill="#fff4dc" stroke="#ffad3b" strokeWidth={6} />
          </g>
        )}

        {coachTarget && (
          <g className="tg-coach" pointerEvents="none">
            <circle r={20} fill="#fff" opacity={0.85}>
              <animate
                attributeName="cx"
                values={`${center(w, puzzle.start)[0]};${center(w, coachTarget)[0]};${center(w, coachTarget)[0]}`}
                keyTimes="0;0.6;1"
                dur="1.8s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="cy"
                values={`${center(w, puzzle.start)[1]};${center(w, coachTarget)[1]};${center(w, coachTarget)[1]}`}
                keyTimes="0;0.6;1"
                dur="1.8s"
                repeatCount="indefinite"
              />
              <animate attributeName="opacity" values="0;0.85;0" keyTimes="0;0.3;1" dur="1.8s" repeatCount="indefinite" />
            </circle>
          </g>
        )}
      </g>
    </svg>
  );
};

/** A passable neighbour of the start gate, for the first-run drag hint. */
const firstOpenNeighbour = (puzzle: PublicPuzzle): number | null => {
  const { w, start } = puzzle;
  const candidates = [start - w, start - 1, start + 1];
  for (const c of candidates) {
    if (c < 0 || c >= puzzle.w * puzzle.h) continue;
    if (Math.abs((c % w) - (start % w)) > 1) continue;
    const tile = tileAt(puzzle.grid, c);
    if (!'#T~S<>v'.includes(tile)) return c;
  }
  return null;
};
