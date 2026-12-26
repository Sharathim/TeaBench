import { useId } from 'react';

interface Props {
  /** How full the glass is, from 0 to 1. */
  level: number;
  tone?: 'tea' | 'out';
  height?: number;
}

const OUTLINE = 'M4 4H30L27 35Q26.800 37 25 37H9Q7.200 37 7 35Z';
const TOP = 6;
const BOTTOM = 36;

/**
 * A glass of cutting chai that shows how much is left. The tick on the side is
 * the refill line: below it, the item needs restocking. It is a picture of a
 * number that is always written next to it, so screen readers skip it.
 */
export function ChaiGlass({ level, tone = 'tea', height = 40 }: Props) {
  const id = useId();
  const surface = BOTTOM - (BOTTOM - TOP) * Math.min(1, Math.max(0, level));
  return (
    <svg className="chai-glass" width={height * 0.85} height={height} viewBox="0 0 34 40" aria-hidden="true">
      <clipPath id={id}>
        <path d={OUTLINE} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="34" height="40" fill="var(--glass-empty)" />
        <g className="chai-level" style={{ transform: `translateY(${surface}px)` }}>
          <rect width="34" height="40" fill={tone === 'out' ? 'var(--tea-out)' : 'var(--tea)'} />
          <rect width="34" height="2" fill="#fff" opacity="0.4" />
        </g>
        <path d="M11.500 13l1.300 25M17 13v25M22.500 13l-1.300 25" stroke="#fff" strokeOpacity="0.32" strokeWidth="1.300" />
        {tone === 'out' && <path d="M4 4H30L27 35H7Z" fill="var(--tea-out)" opacity="0.14" />}
      </g>
      <path d="M5.900 26h4" stroke="var(--glass-line)" strokeWidth="1.500" strokeLinecap="round" />
      <path d={OUTLINE} fill="none" stroke={tone === 'out' ? 'var(--tea-out)' : 'var(--glass-line)'} strokeWidth="1.800" strokeLinejoin="round" />
    </svg>
  );
}
