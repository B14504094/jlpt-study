import type { SVGProps } from 'react'

function Svg({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.25em"
      height="1.25em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  )
}

type P = SVGProps<SVGSVGElement>

/** A window with a side column; the arrow says what the button does (`open`: the column is showing). */
export const SidebarIcon = ({ side, open, ...p }: P & { side: 'left' | 'right'; open: boolean }) => (
  <Svg {...p}>
    <g transform={side === 'right' ? 'matrix(-1 0 0 1 24 0)' : undefined}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d={open ? 'm16.5 9.5-2.5 2.5 2.5 2.5' : 'm14 9.5 2.5 2.5-2.5 2.5'} />
    </g>
  </Svg>
)
export const PlayIcon = (p: P) => (
  <Svg fill="currentColor" {...p}>
    <path d="M7 4.5v15l12-7.5z" />
  </Svg>
)
export const StopIcon = (p: P) => (
  <Svg fill="currentColor" {...p}>
    <path d="M6 6h12v12H6z" />
  </Svg>
)
export const HomeIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h14V9.5" />
  </Svg>
)
export const FlagIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5 21V4" />
    <path d="M5 4h12l-2.5 4.5L17 13H5" />
  </Svg>
)
export const ReviewIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
    <path d="M3 21v-5h5" />
  </Svg>
)
export const MistakeIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v6" />
    <path d="M12 16.5v.5" />
  </Svg>
)
/** Conjugation: one form turning into another. */
export const ConjIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 8h13" />
    <path d="m14 4 4 4-4 4" />
    <path d="M20 16H7" />
    <path d="m10 12-4 4 4 4" />
  </Svg>
)
/** Learn: an open book. */
export const BookIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2" />
    <path d="M12 6.5c1.5-1.5 4-2 8-2v14c-4 0-6.5.5-8 2" />
    <path d="M12 6.5v14" />
  </Svg>
)
export const SearchIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </Svg>
)
export const SettingsIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="8" cy="12" r="2" />
    <circle cx="14" cy="18" r="2" />
  </Svg>
)
export const SpeakerIcon = (p: P) => (
  <Svg {...p}>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.5 5.5a9 9 0 0 1 0 13" />
  </Svg>
)
export const MutedIcon = (p: P) => (
  <Svg {...p}>
    <path d="M11 5 6 9H3v6h3l5 4z" />
    <path d="m16 9 6 6M22 9l-6 6" />
  </Svg>
)
export const LockIcon = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </Svg>
)
export const CheckIcon = (p: P) => (
  <Svg {...p}>
    <path d="m5 12 5 5 9-10" />
  </Svg>
)
export const CrossIcon = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)
/** Passed over: neither right nor wrong. */
export const SkipIcon = (p: P) => (
  <Svg {...p}>
    <path d="m5 5 9 7-9 7V5Z" />
    <path d="M19 5v14" />
  </Svg>
)
export const FlameIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-1.5.5-2.5 1.500-3.500C9.500 10 11 9 12 3z" />
    <path d="M7 14a5 5 0 0 0 10 0" />
  </Svg>
)
export const DotsIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />
  </Svg>
)
export const ChevronRight = (p: P) => (
  <Svg {...p}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
)
export const ChevronLeft = (p: P) => (
  <Svg {...p}>
    <path d="m15 6-6 6 6 6" />
  </Svg>
)
export const InfoIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6" />
    <path d="M12 7.5v.5" />
  </Svg>
)
export const BadgeIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="9" r="6" />
    <path d="m8.500 14-1.500 7 5-3 5 3-1.500-7" />
  </Svg>
)
