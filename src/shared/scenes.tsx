import { useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

// The sign-in background: Neuschwanstein, drawn in one flat style (the "Alpine lake" look): theme colours for land, sky and water,
// a few muted accents (red onion domes, warm market lights), landmarks kept to the sides so the card sits on calm
// sky and water. Animations are slow and cheap: CSS transforms, opacity and SVG dash offsets only.

function Clouds({ at = [[180, 150, 1], [760, 110, 1.3], [1250, 190, 0.9]] }: { at?: number[][] }) {
  return (
    <g className="sc-clouds">
      {at.map(([x, y, k], i) => (
        <g key={i} className={'sc-cloud c' + (i % 3)} transform={`translate(${x} ${y}) scale(${k})`}>
          <ellipse cx="0" cy="0" rx="70" ry="22" /><ellipse cx="40" cy="-14" rx="44" ry="24" /><ellipse cx="-36" cy="-8" rx="36" ry="18" />
        </g>
      ))}
    </g>
  );
}
function Plane({ y = 170 }: { y?: number }) {
  return <g className="sc-plane" style={{ ['--y' as any]: `${y}px` }}><path d="M-18,-3.5 L16,0 L-18,3.5 L-13,0Z M-4,-15 L3,0 L-4,15Z M-17,-6 L-14,0 L-17,6Z" /></g>;
}
function Birds({ x, y }: { x: number; y: number }) {
  return <g className="sc-birds" transform={`translate(${x} ${y})`}>{[[0, 0], [26, 10], [48, -6]].map(([a, b], i) => <path key={i} d={`M${a - 8},${b} q4,-6 8,0 q4,-6 8,0`} />)}</g>;
}
function Ripples({ y0, y1, n = 7, x0 = 120, span = 1200 }: { y0: number; y1: number; n?: number; x0?: number; span?: number }) {
  return <g className="sc-ripples">{Array.from({ length: n }, (_, i) => { const y = y0 + ((y1 - y0) * i) / (n - 1); const x = x0 + ((i * 397) % span); return <line key={i} x1={x} y1={y} x2={x + 90 + (i % 3) * 40} y2={y} style={{ animationDelay: `${-i * 1.3}s` }} />; })}</g>;
}
/** A fir tree standing on (x, y). */
function Fir({ x, y, s = 1, cls = 'sc-fir' }: { x: number; y: number; s?: number; cls?: string }) {
  return <path className={cls} d={`M${x} ${y - 70 * s} L${x + 16 * s} ${y - 40 * s} L${x + 9 * s} ${y - 40 * s} L${x + 22 * s} ${y - 14 * s} L${x + 4 * s} ${y - 14 * s} L${x + 4 * s} ${y} L${x - 4 * s} ${y} L${x - 4 * s} ${y - 14 * s} L${x - 22 * s} ${y - 14 * s} L${x - 9 * s} ${y - 40 * s} L${x - 16 * s} ${y - 40 * s}Z`} />;
}

function Frame({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <svg className={'scene' + (reduce ? ' still' : '')} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="1600" height="1000" className="sc-sky" />
      {children}
    </svg>
  );
}

/** Neuschwanstein on its rock on the right, mountains behind, a lake and meadow in front. */
export function CastleScene() {
  return (
    <Frame>
      <Clouds at={[[200, 160, 1], [820, 120, 1.25], [1300, 90, 0.8]]} />
      <Plane y={230} />
      <path className="sc-far" d="M0 560 L180 400 L300 470 L470 330 L620 450 L780 360 L960 470 L1120 330 L1280 420 L1420 300 L1600 400 V660 H0Z" />
      <path className="sc-snow" d="M470 330 L516 372 L494 368 L470 384 L448 370 L424 376Z M1120 330 L1164 372 L1142 366 L1120 382 L1098 368 L1076 374Z M1420 300 L1462 338 L1442 334 L1420 348 L1400 336 L1378 340Z" />
      <path className="sc-mid" d="M0 640 Q200 560 380 610 Q520 580 640 630 L640 680 H0Z" />
      {/* the rock and forest under the castle */}
      <path className="sc-trees" d="M1080 690 Q1150 520 1260 500 Q1360 470 1450 520 Q1540 560 1600 540 V700 H1060Z" />
      <g transform="translate(120 0)"><path className="sc-rock" d="M1230 560 L1250 470 L1300 450 L1420 455 L1460 500 L1450 560Z" /></g>
      <g className="sc-castle" transform="translate(1370 455)">
        <rect x="40" y="-90" width="110" height="92" className="sc-wall" />
        <path d="M34 -88 L95 -120 L156 -88Z" className="sc-roof" />
        <rect x="68" y="-170" width="30" height="82" className="sc-wall" /><path d="M64 -170 L83 -214 L102 -170Z" className="sc-roof" />
        <rect x="18" y="-128" width="24" height="130" className="sc-wall" /><path d="M14 -128 L30 -166 L46 -128Z" className="sc-roof" />
        <rect x="140" y="-140" width="26" height="142" className="sc-wall" /><path d="M136 -140 L153 -182 L170 -140Z" className="sc-roof" />
        <rect x="112" y="-108" width="18" height="30" className="sc-wall" /><path d="M109 -108 L121 -132 L133 -108Z" className="sc-roof" />
        {[54, 76, 100, 122].map((x) => [-70, -40].map((y) => <rect key={x + '' + y} x={x} y={y} width="8" height="14" rx="3" className="sc-window" />))}
        <rect x="76" y="-152" width="8" height="12" rx="3" className="sc-window" />
      </g>
      {[1100, 1140, 1180, 1500, 1540, 1580].map((x, i) => <Fir key={x} x={x} y={700 - (i % 3) * 8} s={0.9 + (i % 2) * 0.3} />)}
      <path className="sc-bank" d="M0 690 Q400 670 800 690 Q1200 676 1600 690 V720 H0Z" />
      <rect y="715" width="1600" height="285" className="sc-water" />
      <path className="sc-reflect" d="M1350 715 L1370 800 L1420 820 L1540 815 L1580 770 L1570 715Z" />
      <Ripples y0={740} y1={960} n={8} />
      <path className="sc-bank near" d="M0 940 Q300 910 640 935 L640 1000 H0Z" />
      <Birds x={980} y={280} />
    </Frame>
  );
}

