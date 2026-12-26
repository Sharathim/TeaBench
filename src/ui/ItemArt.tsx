import { memo } from 'react';
import type { ReactNode } from 'react';
import { thumbnail } from '../lib/cloudinary';
import type { Item } from '../lib/types';

/** Small drawings for items without a photo, so the shop looks complete from day one. */
const ART: Record<string, ReactNode> = {
  tea: (
    <>
      <path d="M13 9h22l-2.700 27.200A3 3 0 0 1 29.300 39H18.700a3 3 0 0 1-3-2.800z" fill="#fff" fillOpacity=".75" />
      <path d="M13.800 17h20.400l-1.900 19.200A3 3 0 0 1 29.300 39H18.700a3 3 0 0 1-3-2.800z" fill="#cf7a22" />
      <path d="M13.800 17h20.400l-.2 2.400H14z" fill="#f6cf95" />
      <path d="M19.500 22l1 14M24 22v14M28.500 22l-1 14" stroke="#fff" strokeOpacity=".35" strokeWidth="1.500" />
      <path d="M13 9h22l-2.700 27.200A3 3 0 0 1 29.300 39H18.700a3 3 0 0 1-3-2.800z" fill="none" stroke="#7d9296" strokeWidth="1.500" />
    </>
  ),
  coffee: (
    <>
      <path d="M33 21h3.500a4.500 4.500 0 0 1 0 9H32" fill="none" stroke="#b8c6c8" strokeWidth="3" />
      <path d="M9 17h25v11a9 9 0 0 1-9 9h-7a9 9 0 0 1-9-9z" fill="#fff" stroke="#b8c6c8" strokeWidth="1.500" />
      <ellipse cx="21.500" cy="17.500" rx="12.500" ry="3.800" fill="#fff" stroke="#b8c6c8" strokeWidth="1.500" />
      <ellipse cx="21.500" cy="17.700" rx="10.300" ry="2.600" fill="#6b3d1e" />
      <ellipse cx="21.500" cy="40" rx="14" ry="2" fill="#b8c6c8" />
    </>
  ),
  samosa: (
    <>
      <path d="M22.500 10.500q1.500-2.500 3 0L41 34q1 2.500-2 3.200-15 3.600-30 0Q6 36.500 7 34z" fill="#e0a046" />
      <path d="M24 9.300q.9.200 1.500 1.200L41 34q1 2.500-2 3.200-7.500 1.800-15 1.800z" fill="#c98431" />
      <path d="M9 34.500q15 4.500 30 0" fill="none" stroke="#a5681f" strokeWidth="1.800" strokeDasharray="2.500 2.500" />
    </>
  ),
  biscuit: (
    <>
      <rect x="14" y="10" width="25" height="19" rx="4" fill="#c08a4c" transform="rotate(12 26 20)" />
      <rect x="8" y="17" width="28" height="21" rx="4.500" fill="#e2b273" stroke="#c08a4c" strokeWidth="1.500" />
      <g fill="#a8733a">
        <circle cx="15" cy="23.500" r="1.400" />
        <circle cx="22" cy="23.500" r="1.400" />
        <circle cx="29" cy="23.500" r="1.400" />
        <circle cx="15" cy="31.500" r="1.400" />
        <circle cx="22" cy="31.500" r="1.400" />
        <circle cx="29" cy="31.500" r="1.400" />
      </g>
    </>
  ),
  bottle: (
    <>
      <path d="M20 11h8v4.500l3.500 5V37a3.500 3.500 0 0 1-3.500 3.500h-8a3.500 3.500 0 0 1-3.500-3.500V20.500l3.500-5z" fill="#7cc7cd" />
      <rect x="19" y="6.500" width="10" height="5.500" rx="1.500" fill="#0b6b75" />
      <rect x="16.500" y="24" width="15" height="9" fill="#fff" />
      <path d="M24 25.500q3.500 3 0 6-3.500-3 0-6z" fill="#2f9aa3" />
    </>
  ),
  packet: (
    <>
      <path d="M12 12h24l2 25.500a2.500 2.500 0 0 1-2.500 2.500h-23a2.500 2.500 0 0 1-2.500-2.500z" fill="#2f7d5b" />
      <path d="M12 8h24v5.500H12z" fill="#1f5c42" />
      <circle cx="24" cy="26.500" r="8" fill="#f3e6c4" />
      <path d="M19.500 30.500q-.5-8.500 9-8.500.5 9-9 8.500zm0 0 5-4.500" fill="#4f9a55" stroke="#2f7d5b" strokeWidth="1" strokeLinejoin="round" />
    </>
  ),
  bun: (
    <>
      <path d="M8 24q0-12.500 16-12.500T40 24z" fill="#d98f45" />
      <path d="M8 24h32v3.500q-4 3-8 0-4 3-8 0-4 3-8 0-4 3-8 0z" fill="#fff3d6" />
      <path d="M8 30h32v2.500a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" fill="#e7b273" />
      <path d="M17 17.500l1.500-1M24 16h1.500M31 18.500l-1.500-1" stroke="#fff3d6" strokeWidth="1.800" strokeLinecap="round" />
    </>
  ),
  tin: (
    <>
      <rect x="11" y="15" width="26" height="25" rx="3" fill="#8fa6aa" />
      <rect x="9" y="8.500" width="30" height="8" rx="2.500" fill="#5d757a" />
      <rect x="15.500" y="22" width="17" height="11" rx="1.500" fill="#f3e6c4" />
      <path d="M19 26h10M19 29h6.500" stroke="#8a6a3a" strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
};

/** The name decides first ("Tea powder" is a packet, not a glass), then the category. */
const RULES: [RegExp, string][] = [
  [/powder|dust|tea ?bags?|leaves|loose|refill|pouch/, 'packet'],
  [/coffee|cappuccino|latte|mocha/, 'coffee'],
  [/samosa|vada|pakoda|pakora|bajji|bonda|puff|cutlet|kachori|roll|namkeen|snack/, 'samosa'],
  [/biscuit|cookie|rusk|cracker|khari/, 'biscuit'],
  [/\bbuns?\b|bread|toast|pav|sandwich|maska|cake|burger/, 'bun'],
  [/water|juice|soda|cola|cold|bottle|lassi|buttermilk|shake|drink/, 'bottle'],
  [/tea|chai|milk|boost|horlicks|kahwa/, 'tea'],
];

export function artFor(name: string, category: string): string {
  for (const text of [name, category].map((value) => value.toLowerCase())) {
    const rule = RULES.find(([pattern]) => pattern.test(text));
    if (rule) return rule[1];
  }
  return 'tin';
}

interface Props {
  item: Pick<Item, 'name' | 'category' | 'imageUrl'>;
  size: number;
}

export const ItemArt = memo(function ItemArt({ item, size }: Props) {
  return (
    <span className="item-art" style={{ width: size, height: size }}>
      {item.imageUrl ? (
        <img src={thumbnail(item.imageUrl, size)} alt="" width={size} height={size} loading="lazy" decoding="async" />
      ) : (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          {ART[artFor(item.name, item.category)]}
        </svg>
      )}
    </span>
  );
});
