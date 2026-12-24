const SPIRAL_PATH =
  'M 262.0 292.0 L 263.8 290.6 L 266.1 289.6 L 268.7 289.1 L 271.5 289.1 L 274.5 289.8 L 277.4 291.1 L 280.3 293.1 L 282.8 295.7 L 284.9 298.8 L 286.5 302.6 L 287.5 306.7 L 287.7 311.1 L 287.2 315.8 L 285.8 320.4 L 283.5 325.0 L 280.3 329.2 L 276.4 333.0 L 271.6 336.2 L 266.2 338.7 L 260.3 340.2 L 254.0 340.8 L 247.4 340.3 L 240.9 338.7 L 234.5 335.9 L 228.4 332.0 L 222.9 327.0 L 218.2 321.1 L 214.5 314.2 L 211.8 306.6 L 210.4 298.5 L 210.3 290.1 L 211.6 281.5 L 214.3 273.1 L 218.5 265.0 L 224.1 257.6 L 230.9 251.0 L 238.9 245.5 L 247.8 241.2 L 257.6 238.5 L 267.8 237.2 L 278.4 237.7 L 288.9 239.9 L 299.1 243.8 L 308.7 249.5 L 317.5 256.7 L 325.1 265.4 L 331.3 275.4 L 335.9 286.5 L 338.8 298.4 L 339.7 310.8 L 338.6 323.3 L 335.4 335.7 L 330.2 347.7 L 323.0 358.8 L 314.1 368.8 L 303.4 377.4'

/**
 * Otalk mark: an AMOLED-black tile with a sunset-orange ramen swirl inside a
 * speech bubble, topped with a tilted straw hat. Original artwork — a nod to
 * ramen-loving ninjas and straw-hat pirates without copying any logo.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      aria-hidden="true"
      role="img"
    >
      <defs>
        <linearGradient id="otalk-ocean" x1="80" y1="10" x2="430" y2="510" gradientUnits="userSpaceOnUse">
          <stop stopColor="#18181d" />
          <stop offset="0.55" stopColor="#070708" />
          <stop offset="1" stopColor="#000000" />
        </linearGradient>
        <radialGradient id="otalk-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(262 302) rotate(90) scale(190)">
          <stop stopColor="#ff844a" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ff844a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="otalk-orb" x1="150" y1="170" x2="410" y2="460" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffac42" />
          <stop offset="1" stopColor="#ff5636" />
        </linearGradient>
        <linearGradient id="otalk-tail" x1="130" y1="390" x2="210" y2="470" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ff703a" />
          <stop offset="1" stopColor="#ff5e36" />
        </linearGradient>
        <linearGradient id="otalk-straw" x1="-70" y1="-90" x2="80" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe58f" />
          <stop offset="1" stopColor="#f3b545" />
        </linearGradient>
        <linearGradient id="otalk-brim" x1="-140" y1="-14" x2="130" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffdf7c" />
          <stop offset="1" stopColor="#f0af3e" />
        </linearGradient>
      </defs>

      {/* AMOLED tile */}
      <rect x="10" y="10" width="492" height="492" rx="116" fill="url(#otalk-ocean)" />
      <rect x="10" y="10" width="492" height="492" rx="116" stroke="rgba(255,255,255,0.11)" strokeWidth="4" />

      {/* Warm halo */}
      <circle cx="262" cy="302" r="190" fill="url(#otalk-glow)" />

      {/* Ember swell */}
      <g stroke="#ff8f5a" strokeOpacity="0.16" strokeWidth="10" strokeLinecap="round" fill="none">
        <path d="M 38 436 C 80 448 104 448 146 436 C 188 424 216 448 256 448 C 296 448 326 424 366 436 C 408 448 432 448 474 436" />
        <path d="M 38 470 C 80 482 104 482 146 470 C 188 458 216 482 256 482 C 296 482 326 458 366 470 C 408 482 432 482 474 470" />
      </g>

      {/* Speech-bubble O */}
      <circle cx="262" cy="302" r="144" fill="url(#otalk-orb)" stroke="#08192b" strokeWidth="18" />
      <path d="M 166 401 L 122 470 L 238 437 L 214 392 Z" fill="url(#otalk-tail)" />
      <path
        d="M 160 402 L 123 468 L 230 438"
        stroke="#08192b"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Narutomaki swirl */}
      <path d={SPIRAL_PATH} stroke="#fff4de" strokeWidth="35" strokeLinecap="round" strokeLinejoin="round" fill="none" />

      {/* Straw hat */}
      <g transform="translate(262 168) rotate(-11)">
        <path
          d="M -90 8 C -86 -46 -50 -92 0 -94 C 50 -92 86 -46 90 8 Z"
          fill="url(#otalk-straw)"
        />
        <g stroke="#b0771f" strokeOpacity="0.36" strokeWidth="5.5" strokeLinecap="round" fill="none">
          <path d="M -34 -76 C -44 -54 -47 -35 -49 -15" />
          <path d="M 0 -88 L 0 -20" />
          <path d="M 34 -76 C 44 -54 47 -35 49 -15" />
        </g>
        <path
          d="M -90 8 C -86 -46 -50 -92 0 -94 C 50 -92 86 -46 90 8 Z"
          stroke="#08192b"
          strokeWidth="16"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M -84 -7 C -36 -27 36 -27 84 -7"
          stroke="#e03e34"
          strokeWidth="21"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="0" cy="24" rx="160" ry="38" fill="url(#otalk-brim)" />
        <path
          d="M -122 5 C -102 0 -86 -3 -66 -4"
          stroke="rgba(255,246,208,0.47)"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="0" cy="24" rx="160" ry="38" stroke="#08192b" strokeWidth="16" fill="none" />
      </g>
    </svg>
  )
}

export function Wordmark({ markSize = 32, className = '' }: { markSize?: number; className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark size={markSize} />
      <div className="leading-none">
        <div className="text-[17px] font-extrabold tracking-[-0.01em] text-paper">OTALK</div>
        <div className="mt-1 text-[8.5px] font-bold uppercase tracking-[0.24em] text-muted">Anime clubhouse</div>
      </div>
    </div>
  )
}
