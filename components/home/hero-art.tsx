/**
 * Hand-drawn hero: sun over three dunes, a camel and a report pin beside a bottle.
 * Decorative only (the headline says it all), so it is hidden from screen readers.
 * The sun drifts slowly; the global reduced-motion rule stills it.
 */
export function HeroArt({ className = "" }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 480 320" aria-hidden="true" focusable="false" className={className}>
      <defs>
        <clipPath id="hero-frame">
          <rect width="480" height="320" rx="28" />
        </clipPath>
      </defs>
      <g clipPath="url(#hero-frame)">
      <rect width="480" height="320" fill="#fbf6ea" />
      <g className="hero-sun">
        <circle cx="360" cy="92" r="46" fill="var(--color-warn)" />
        <circle cx="360" cy="92" r="62" fill="none" stroke="var(--color-warn)" strokeWidth="3" strokeDasharray="4 10" strokeLinecap="round" />
      </g>
      <path d="M0 198 C 80 150 160 160 240 184 S 400 148 480 170 V320 H0 Z" fill="#ecd9ab" />
      <path d="M0 198 C 80 150 160 160 240 184 S 400 148 480 170" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
      <path d="M0 240 C 100 196 200 214 300 234 S 430 204 480 224 V320 H0 Z" fill="#e0bd7f" />
      <path d="M0 240 C 100 196 200 214 300 234 S 430 204 480 224" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
      {/* Camel, standing on the middle dune */}
      <g transform="translate(40 -6)">
        <path
          fill="var(--color-ink)"
          d="M60 205 C60 190 70 182 82 180 C88 166 104 164 110 178 C116 178 124 180 130 186 L142 168 C144 160 150 156 158 158 L166 161 C168 164 166 167 162 167 L156 167 L146 192 C144 200 140 205 134 207 L134 236 L128 236 L127 210 L112 211 L112 236 L106 236 L104 211 L84 211 L84 236 L78 236 L76 210 L70 210 L68 236 L62 236 L62 212 C58 210 58 208 60 205 Z"
        />
        <path d="M60 200 C52 204 50 212 52 220" fill="none" stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M0 286 C 120 250 260 272 480 254 V320 H0 Z" fill="#cf9d55" />
      <path d="M0 286 C 120 250 260 272 480 254" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
      {/* A bottle left in the sand, and the report pin above it */}
      <g transform="rotate(-18 312 262)">
        <rect x="300" y="250" width="28" height="12" rx="5" fill="#9ac7d8" stroke="var(--color-ink)" strokeWidth="2" />
        <rect x="327" y="253" width="7" height="6" rx="1.5" fill="var(--color-ink)" />
      </g>
      <g className="hero-pin">
        <path d="M318 168 c-15 0 -26 11 -26 25 c0 19 26 42 26 42 s26 -23 26 -42 c0 -14 -11 -25 -26 -25 z" fill="var(--color-danger)" stroke="var(--color-ink)" strokeWidth="2" />
        <path d="M308 193 l7 7 l13 -14" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      </g>
    </svg>
  );
}
