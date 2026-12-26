import { useId } from 'react';
import type { ReactNode } from 'react';
import './wall.css';

const OUTLINE = 'M136 58H244L231 198Q230 207 221 207H159Q150 207 149 198Z';
const FULL = 74;
const EMPTY = 205;

/**
 * A glass of chai on the shop bench, in front of the two-tone painted wall.
 * It fills up through the day as sales reach what the shop usually makes.
 */
export function WallScene({ level, tag }: { level: number; tag?: ReactNode }) {
  const id = useId();
  const surface = EMPTY - (EMPTY - FULL) * Math.min(1, Math.max(0, level));
  return (
    <div className="scene">
      <svg viewBox="0 0 380 262" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-tea`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--tea-top)" />
            <stop offset="1" stopColor="var(--tea-deep)" />
          </linearGradient>
          <clipPath id={`${id}-glass`}>
            <path d={OUTLINE} />
          </clipPath>
        </defs>
        {level > 0 && (
          <g className="steam" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round">
            <path d="M172 46c-9-9 9-15 0-26" />
            <path d="M191 42c-9-9 9-17 0-30" />
            <path d="M210 46c-9-9 9-15 0-26" />
          </g>
        )}
        <path d="M66 214h16v48H66zM298 214h16v48h-16z" fill="var(--wood-dark)" />
        <rect x="34" y="206" width="312" height="15" rx="4" fill="var(--wood)" />
        <rect x="34" y="215" width="312" height="6" rx="3" fill="var(--wood-dark)" />
        <g clipPath={`url(#${id}-glass)`}>
          <rect x="130" y="50" width="120" height="160" fill="#fff" opacity="0.2" />
          <g className="scene-tea" style={{ transform: `translateY(${surface}px)` }}>
            <rect x="130" width="120" height="150" fill={`url(#${id}-tea)`} />
            <rect x="130" width="120" height="7" fill="#f6cf95" />
          </g>
          <path
            d="M158 96l7 110M174 96l4 110M190 96v110M206 96l-4 110M222 96l-7 110"
            stroke="#fff"
            strokeOpacity="0.26"
            strokeWidth="3"
          />
        </g>
        <path d={OUTLINE} fill="none" stroke="#fff" strokeOpacity="0.92" strokeWidth="3" strokeLinejoin="round" />
        {tag && <path d="M236 60c22-4 40 10 46 34" fill="none" stroke="var(--wall-line)" strokeWidth="2" />}
      </svg>
      {tag && <div className="tea-tag">{tag}</div>}
    </div>
  );
}
