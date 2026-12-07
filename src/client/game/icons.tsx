import type { SVGProps } from 'react';

const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

type IconProps = SVGProps<SVGSVGElement>;

export const UndoIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);

export const RestartIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

export const SoundIcon = ({ muted, ...p }: IconProps & { muted: boolean }) => (
  <svg {...base} {...p}>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    {muted ? (
      <path d="m22 9-6 6M16 9l6 6" />
    ) : (
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    )}
  </svg>
);

export const FlameIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 22c4 0 7-2.7 7-7 0-3.5-2.2-5.6-3.6-7.6-.4 1.6-1.3 2.8-2.4 3.3.3-3.3-1-6.3-3.6-8.7.1 3.4-1.7 5.4-3.3 7.4C4.9 11.1 5 12.6 5 15c0 4.3 3 7 7 7Z" />
  </svg>
);

export const ClockIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const MedalIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="15" r="6" />
    <path d="M8.5 10.2 5 3h4l3 6M15.5 10.2 19 3h-4l-3 6" />
  </svg>
);

export const CommentIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.2-4.4A8 8 0 1 1 21 12Z" />
  </svg>
);

export const PlusIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const CheckIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="m5 12 5 5 9-10" />
  </svg>
);

export const LanternGlyph = ({ lit, size = 18 }: { lit: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    {lit && <circle cx="12" cy="12" r="11" fill="#ffbf5a" opacity="0.22" />}
    <path d="M7.5 8 12 4l4.5 4z" fill={lit ? '#c98a3a' : '#8a6a3e'} />
    <rect
      x="7.5"
      y="7.5"
      width="9"
      height="9"
      rx="2.4"
      fill={lit ? '#ffd88a' : '#191812'}
      stroke={lit ? '#ffad3b' : '#b8955a'}
      strokeWidth="1.6"
    />
    <rect x="11.2" y="16.5" width="1.6" height="4" fill={lit ? '#c98a3a' : '#8a6a3e'} />
  </svg>
);
