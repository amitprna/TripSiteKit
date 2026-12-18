
// A small plane-window picture for a clock time, so 04:50 reads as "early morning" and 21:40 as "night" at a glance.
export type Tod = 'night' | 'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk';
export const tod = (hhmm: string): Tod => {
  const h = +hhmm.slice(0, 2) + +hhmm.slice(3, 5) / 60;
  return h < 4 || h >= 19 ? 'night' : h < 8 ? 'dawn' : h < 11 ? 'morning' : h < 15 ? 'noon' : h < 17 ? 'afternoon' : 'dusk';
};
export const TOD_WORD: Record<Tod, string> = { night: 'Night', dawn: 'Early morning', morning: 'Morning', noon: 'Midday', afternoon: 'Afternoon', dusk: 'Evening' };

// Sky colours for the window (top, bottom).
const SKY: Record<Tod, [string, string]> = {
  night: ['#16213b', '#2d4170'], dawn: ['#557bb3', '#f5a066'], morning: ['#6aaee6', '#d4ebf9'],
  noon: ['#2c86dc', '#a8d4f5'], afternoon: ['#4b98dc', '#f1d7a0'], dusk: ['#2b4775', '#ee8748'],
};
const SUN: Record<Tod, string> = { night: '#f3e6b0', dawn: '#e2483a', morning: '#ffd23f', noon: '#ffe14d', afternoon: '#ffc53d', dusk: '#f2702e' };

function Window({ t, size }: { t: Tod; size: number }) {
  const [a, b] = SKY[t]; const id = 'w' + t;
  const sun = { night: [32, 20], dawn: [30, 52], morning: [20, 26], noon: [28, 16], afternoon: [38, 24], dusk: [32, 54] }[t];
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 56 70" aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <clipPath id={id + 'c'}><rect x="7" y="7" width="42" height="56" rx="19" /></clipPath></defs>
      <rect x="2" y="2" width="52" height="66" rx="24" className="win-frame" />
      <g clipPath={`url(#${id}c)`}>
        <rect x="7" y="7" width="42" height="56" fill={`url(#${id})`} />
        {t === 'night' ? <>
          <path d="M36 16a8 8 0 1 0 6 12 7 7 0 0 1-6-12Z" fill={SUN.night} />
          {[[14, 18], [20, 32], [40, 40], [16, 46], [28, 24]].map(([x, y]) => <circle key={x + '' + y} cx={x} cy={y} r="1.1" fill="#fff" opacity=".8" />)}
        </> : <circle cx={sun[0]} cy={sun[1]} r={t === 'noon' ? 8 : 7} fill={SUN[t]} />}
        {(t === 'dawn' || t === 'dusk') && <rect x="7" y="54" width="42" height="9" fill="#2e3a4f" opacity=".55" />}
        {t !== 'night' && <path d="M10 44c2-4 7-4 9-1 2-3 7-3 8 1 3 0 4 3 2 4H11c-3 0-3-3-1-4Z" fill="#fff" opacity={t === 'noon' ? 0.85 : 0.7} />}
      </g>
      <rect x="7" y="7" width="42" height="56" rx="19" className="win-inner" />
    </svg>
  );
}

/** The view from a plane window at that time of day. */
export function Sky({ time, size = 46 }: { time: string; size?: number }) {
  const t = tod(time);
  return <span className="sky-pic" title={TOD_WORD[t]} aria-label={TOD_WORD[t]}><Window t={t} size={size * 0.82} /></span>;
}
