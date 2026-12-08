import type { CSSProperties } from "react";

/**
 * A small caravan crossing the dunes, drawn in SVG so it stays sharp and light. Each camel has
 * jointed legs (hip and knee) animated in a pacing gait, a gentle body rise and a head nod;
 * the CSS lives in app/globals.css (caravan-*, camel-*). Decorative only: hidden from screen
 * readers, and still for people who ask for reduced motion.
 */

const SILHOUETTE = "#4a3424";
const FAR_SIDE = "#6e5139";

/** One camel walks in a 200 x 160 box facing right; the ground is at y = 152. */
const CAMEL_WIDTH = 200;
const CAMEL_HEIGHT = 160;
/** Distance between camels in the caravan, nose to tail, in the same units. */
const CAMEL_SPACING = 228;

interface LegShape {
  readonly x: number;
  readonly hipY: number;
  readonly kneeY: number;
  readonly upperWidth: number;
}

const GROUND_Y = 151;
const HIND_NEAR: LegShape = { x: 66, hipY: 86, kneeY: 120, upperWidth: 11 };
const HIND_FAR: LegShape = { x: 74, hipY: 86, kneeY: 120, upperWidth: 10 };
const FRONT_NEAR: LegShape = { x: 141, hipY: 88, kneeY: 121, upperWidth: 9 };
const FRONT_FAR: LegShape = { x: 134, hipY: 88, kneeY: 121, upperWidth: 8.5 };

function Leg({ shape, color, isFar }: { readonly shape: LegShape; readonly color: string; readonly isFar: boolean }) {
  const { x, hipY, kneeY, upperWidth } = shape;
  const half = upperWidth / 2;
  const farClass = isFar ? " leg-far" : "";
  return (
    <g className={`leg-upper${farClass}`} style={{ transformOrigin: `${x}px ${hipY}px` }}>
      <path d={`M${x - half},${hipY} L${x + half},${hipY} L${x + 2.6},${kneeY} L${x - 2.6},${kneeY} Z`} fill={color} />
      <circle cx={x} cy={kneeY} r={3.3} fill={color} />
      <g className={`leg-lower${farClass}`} style={{ transformOrigin: `${x}px ${kneeY}px` }}>
        <path d={`M${x - 2.4},${kneeY} L${x + 2.4},${kneeY} L${x + 1.7},${GROUND_Y - 2} L${x - 1.7},${GROUND_Y - 2} Z`} fill={color} />
        <ellipse cx={x + 2.2} cy={GROUND_Y - 1.2} rx={5.2} ry={2.3} fill={color} />
      </g>
    </g>
  );
}

function Camel({ phase, blanket }: { readonly phase: string; readonly blanket: string }) {
  return (
    <svg
      viewBox={`0 0 ${CAMEL_WIDTH} ${CAMEL_HEIGHT}`}
      className="camel-svg absolute inset-0 h-full w-full overflow-visible"
      style={{ "--phase": phase } as CSSProperties}
    >
      <ellipse cx={104} cy={GROUND_Y + 1} rx={70} ry={4} fill="#3b2a1d" opacity={0.12} />
      <Leg shape={HIND_FAR} color={FAR_SIDE} isFar />
      <Leg shape={FRONT_FAR} color={FAR_SIDE} isFar />
      <g className="camel-body">
        <path
          d="M45,68 C39,76 37,86 39,97 C40,101 44,101 44,97 C43,88 45,78 48,71 Z"
          fill={SILHOUETTE}
        />
        <g className="camel-head" style={{ transformOrigin: "142px 62px" }}>
          <path
            d="M134,58 C143,58 149,53 154,43 C158,34 162,26 169,22 L172,15.5 L176.5,20 C184,20 191,24 196,30 C199.5,33.5 199,37.5 195.5,39.5 C190.5,41.5 184,40.5 179,41.5 C173,43 170,47 167,53 C163,62 160,74 156,84 L146,94 Z"
            fill={SILHOUETTE}
          />
        </g>
        <path
          d="M44,66 C46,52 58,40 72,33 C80,28 94,26 104,32 C112,37 118,46 126,54 C132,58 140,58 146,56 L151,70 C153,84 151,94 147,99 C135,103 112,102 96,101 C84,100 72,100 64,98 C56,96 48,90 45,82 C43,77 43,71 44,66 Z"
          fill={SILHOUETTE}
        />
        <path d="M80,44 C90,35 106,35 116,45 L119,64 L78,64 Z" fill={blanket} />
        <path d="M78.6,58 L119.6,58 L119.8,61.5 L78.3,61.5 Z" fill="#f5b301" />
        <path d="M84,64 L84,70 M92,64 L92,71 M100,64 L100,71 M108,64 L108,71 M115,64 L115,70" stroke="#f5b301" strokeWidth={1.4} strokeLinecap="round" />
      </g>
      <Leg shape={HIND_NEAR} color={SILHOUETTE} isFar={false} />
      <Leg shape={FRONT_NEAR} color={SILHOUETTE} isFar={false} />
    </svg>
  );
}

const CAMELS: readonly { readonly phase: string; readonly blanket: string }[] = [
  { phase: "-0.86s", blanket: "#7c2d12" },
  { phase: "-0.43s", blanket: "#166534" },
  { phase: "0s", blanket: "#b4531a" },
];

const ROW_WIDTH = CAMEL_SPACING * (CAMELS.length - 1) + CAMEL_WIDTH;

/** Lead rope from each camel's muzzle to the tail of the camel in front, sagging a little. */
function Ropes() {
  return (
    <svg viewBox={`0 0 ${ROW_WIDTH} ${CAMEL_HEIGHT}`} className="absolute inset-0 h-full w-full overflow-visible">
      {CAMELS.slice(0, -1).map((camel, index) => {
        const offset = index * CAMEL_SPACING;
        return (
          <path
            key={camel.phase}
            d={`M${offset + 194},${40} C${offset + 214},${74} ${offset + 244},${80} ${offset + CAMEL_SPACING + 45},${70}`}
            fill="none"
            stroke="#5b4330"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

function Shrub({ className }: { readonly className: string }) {
  return (
    <svg viewBox="0 0 60 30" className={`absolute ${className}`} aria-hidden="true">
      <path d="M4,30 C6,18 14,12 22,14 C24,6 34,4 38,12 C46,8 56,14 56,30 Z" fill="#7a7a3a" opacity={0.55} />
    </svg>
  );
}

export function Caravan() {
  return (
    <div aria-hidden="true" dir="ltr" className="full-bleed relative h-40 overflow-hidden md:h-56">
      <div className="absolute inset-0 bg-linear-to-b from-sand via-[#f4e6c6] to-[#efd9ad]" />
      <div className="absolute end-[16%] top-5 h-16 w-16 rounded-full bg-[#f6c453]/60 md:top-6 md:h-24 md:w-24" />
      <svg viewBox="0 0 1440 220" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[78%] w-full">
        <path d="M0,120 C180,70 330,80 470,110 C620,140 760,60 930,70 C1090,80 1220,130 1440,96 L1440,220 L0,220 Z" fill="#ecd29c" />
        <path d="M0,170 C160,140 320,150 520,160 C720,170 900,128 1100,140 C1250,150 1350,160 1440,150 L1440,220 L0,220 Z" fill="#e2bd7f" />
      </svg>
      <Shrub className="bottom-6 start-[8%] h-6 w-12 md:h-8 md:w-16" />
      <Shrub className="bottom-4 start-[72%] h-5 w-10 md:h-7 md:w-14" />
      <div
        className="caravan-row absolute bottom-3 left-0 w-[280px] md:bottom-4 md:w-[440px]"
        style={{ aspectRatio: `${ROW_WIDTH} / ${CAMEL_HEIGHT}` }}
      >
        <Ropes />
        {CAMELS.map((camel, index) => (
          <div
            key={camel.phase}
            className="absolute top-0 h-full"
            style={{ left: `${((index * CAMEL_SPACING) / ROW_WIDTH) * 100}%`, width: `${(CAMEL_WIDTH / ROW_WIDTH) * 100}%` }}
          >
            <Camel phase={camel.phase} blanket={camel.blanket} />
          </div>
        ))}
      </div>
      <svg viewBox="0 0 1440 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-5 w-full md:h-6">
        <path d="M0,18 C240,8 520,12 760,16 C1000,20 1240,10 1440,14 L1440,40 L0,40 Z" fill="#d8aa66" />
      </svg>
    </div>
  );
}
