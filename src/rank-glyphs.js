// Designed vector rank emblems. Every tier is drawn as geometric tech
// lettering (paths/facets/circuit details), never as a font glyph.
let seq = 0;

const TIERS = {
  P: {
    a: '#ff5c7a', b: '#ffd166', c: '#5ee7ff', d: '#b388ff', glow: '#ff8ad8', accent: '#fffbe8',
  },
  'S+': {
    a: '#fff6c8', b: '#ffd166', c: '#ff7ad9', d: '#65e5ff', glow: '#ffd166', accent: '#fff6c8',
  },
  S: {
    a: '#fff7d6', b: '#ffd166', c: '#ff9a5c', d: '#ffd166', glow: '#ffc24d', accent: '#fff3c2',
  },
  A: {
    a: '#ffd0f0', b: '#ff6bcb', c: '#b78cff', d: '#ff5fd2', glow: '#ff5fd2', accent: '#ffd6f2',
  },
  'A+': {
    a: '#ffffff', b: '#d8efff', c: '#9bc7ff', d: '#eef8ff', glow: '#bfe4ff', accent: '#ffffff',
  },
  B: {
    a: '#d9fbff', b: '#5ee7ff', c: '#4f7cff', d: '#5ee7ff', glow: '#5ee7ff', accent: '#e3fcff',
  },
  'B+': {
    a: '#f7fbff', b: '#c2dcff', c: '#7aa8ff', d: '#dbeaff', glow: '#93c2ff', accent: '#f2faff',
  },
  C: {
    a: '#e9ffe9', b: '#6dff9b', c: '#12b76a', d: '#a8ffbe', glow: '#42ff8f', accent: '#eafff0',
  },
  D: {
    a: '#e8edff', b: '#98abff', c: '#5b6cff', d: '#8fa7ff', glow: '#8fa7ff', accent: '#eef1ff',
  },
  F: {
    a: '#ffd0d8', b: '#ff5c82', c: '#b3123d', d: '#ff4e75', glow: '#ff4e75', accent: '#ffe0e6',
  },
};

function frame(id) {
  return `
    <g class="rg-frame" fill="none" stroke="url(#${id}-acc)" stroke-width="1.4" opacity=".62">
      <path d="M10 30V12h18M212 30V12h-18M10 140v18h18M212 140v18h-18"/>
      <circle cx="24" cy="24" r="2" fill="url(#${id}-acc)" stroke="none"/>
      <circle cx="198" cy="146" r="2" fill="url(#${id}-acc)" stroke="none"/>
      <path d="M38 152h20M176 18h16" stroke-dasharray="2 4"/>
    </g>`;
}

const GLYPHS = {
  // P — the prismatic perfect rank: a faceted geometric P with a rainbow
  // spectrum, a halo orbit and a spinning prism core in its bowl.
  P: (id, t) => `
    ${frame(id)}
    <g class="rg-p-halo" fill="none" stroke="url(#${id}-acc)">
      <circle cx="111" cy="85" r="77" stroke-width="1.3" stroke-dasharray="3 8" opacity=".55"/>
      <path d="M111 6v10M111 154v10M32 85h10M180 85h10" stroke-width="1.8" opacity=".75"/>
    </g>
    <g class="rg-main">
      <path fill-rule="evenodd"
        d="M52 154 V22 H120 L176 46 V94 L126 120 H92 V154 Z
           M94 50 H116 L138 62 V80 L116 92 H94 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="3" stroke-linejoin="miter"/>
      <path d="M52 22 H72 V154 H52 Z" fill="#fff" opacity=".22"/>
      <path d="M52 22 H120 L176 46" fill="none" stroke="#fff" stroke-width="3" opacity=".78"/>
      <path d="M176 46 V94 L126 120" fill="none" stroke="${t.accent}" stroke-width="2.4" opacity=".82"/>
      <path d="M74 40 V134" stroke="#fff" stroke-width="2.2" opacity=".48"/>
      <path d="M62 112 H84 M62 125 H84" stroke="#050712" stroke-width="3" opacity=".42"/>
      <g transform="translate(117 71)">
        <g class="rg-p-prism">
          <circle cx="0" cy="0" r="18" fill="none" stroke="url(#${id}-acc)" stroke-width="1.8" opacity=".86"/>
          <path d="M0 -14 L12 0 L0 14 L-12 0 Z" fill="#fff" opacity=".94"/>
          <path d="M0 -14 L12 0 L0 0 Z" fill="url(#${id}-main)" opacity=".9"/>
          <path d="M0 0 L12 0 L0 14 Z" fill="${t.accent}" opacity=".45"/>
          <path d="M0 -25 V-18 M0 18 V25 M-25 0 H-18 M18 0 H25" stroke="${t.accent}" stroke-width="1.8" opacity=".9"/>
        </g>
      </g>
      <circle cx="68" cy="139" r="3.2" fill="#fff" opacity=".9"/>
      <circle cx="158" cy="34" r="2.6" fill="${t.accent}" opacity=".88"/>
    </g>`,
  S: (id, t) => `
    ${frame(id)}
    <g class="rg-main">
      <path d="M176 42 L72 26 L43 46 V72 L63 88 H158 L177 106 V136 L148 154 L48 144"
        fill="none" stroke="url(#${id}-main)" stroke-width="27" stroke-linejoin="miter" stroke-linecap="butt"/>
      <path d="M176 42 L72 26 L43 46 V72 L63 88 H158 L177 106 V136 L148 154 L48 144"
        fill="none" stroke="url(#${id}-main)" stroke-width="11" stroke-linejoin="miter" opacity=".78" filter="url(#${id}-blur)"/>
      <path d="M170 40 L70 25 L50 42" fill="none" stroke="${t.accent}" stroke-width="3.2" opacity=".82"/>
      <path d="M170 140 L148 148 L58 140" fill="none" stroke="${t.accent}" stroke-width="3.2" opacity=".62"/>
      <path d="M54 62h16M156 112h12" stroke="#050712" stroke-width="4" opacity=".55"/>
      <circle cx="48" cy="128" r="3.4" fill="${t.accent}"/>
      <circle cx="166" cy="130" r="2.8" fill="${t.accent}" opacity=".8"/>
    </g>`,
  'S+': (id, t) => `
    ${frame(id)}
    <g class="rg-main" transform="translate(-4 0) scale(.82 1)">
      <path d="M176 42 L72 26 L43 46 V72 L63 88 H158 L177 106 V136 L148 154 L48 144"
        fill="none" stroke="url(#${id}-main)" stroke-width="28" stroke-linejoin="miter"/>
      <path d="M170 40 L70 25 L50 42" fill="none" stroke="${t.accent}" stroke-width="3.4" opacity=".85"/>
      <path d="M54 62h17M155 112h13" stroke="#050712" stroke-width="4" opacity=".5"/>
    </g>
    <g class="rg-plus" transform="translate(194 82)">
      <path d="M0 -34V34M-27 0H27" stroke="url(#${id}-plus)" stroke-width="16" stroke-linecap="square"/>
      <path d="M0 -34V34M-27 0H27" stroke="#fff" stroke-width="3" opacity=".65"/>
      <circle cx="0" cy="0" r="7" fill="#070b1f" stroke="${t.accent}" stroke-width="2"/>
    </g>`,
  A: (id, t) => `
    ${frame(id)}
    <g class="rg-main">
      <path fill-rule="evenodd" d="M110 18 L30 152 H72 L84 124 H136 L148 152 H190 Z
        M110 64 L90 100 H130 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="2.5" stroke-linejoin="miter"/>
      <path d="M110 18 L30 152 H52 L104 52 Z" fill="${t.accent}" opacity=".28"/>
      <path d="M84 124 H136" stroke="#050712" stroke-width="5" opacity=".42"/>
      <path d="M58 144 H78 M146 144 H172" stroke="${t.accent}" stroke-width="2.4" opacity=".85"/>
      <circle cx="110" cy="48" r="3" fill="${t.accent}"/>
    </g>`,
  'A+': (id, t) => `
    ${frame(id)}
    <g class="rg-main" transform="translate(2 0) scale(.82 1)">
      <path fill-rule="evenodd" d="M110 18 L30 152 H72 L84 124 H136 L148 152 H190 Z
        M110 64 L90 100 H130 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="2.5" stroke-linejoin="miter"/>
      <path d="M110 18 L30 152 H52 L104 52 Z" fill="${t.accent}" opacity=".3"/>
      <path d="M84 124 H136" stroke="#050712" stroke-width="5" opacity=".42"/>
      <path d="M58 144 H78 M146 144 H172" stroke="${t.accent}" stroke-width="2.4" opacity=".88"/>
      <circle cx="110" cy="48" r="3" fill="${t.accent}"/>
    </g>
    <g class="rg-plus" transform="translate(199 86)">
      <path d="M0 -32V32M-24 0H24" stroke="url(#${id}-plus)" stroke-width="14" stroke-linecap="square"/>
      <path d="M0 -32V32M-24 0H24" stroke="#fff" stroke-width="2.6" opacity=".68"/>
      <circle cx="0" cy="0" r="6" fill="#070b1f" stroke="${t.accent}" stroke-width="1.8"/>
    </g>`,
  B: (id, t) => `
    ${frame(id)}
    <g class="rg-main">
      <path fill-rule="evenodd" d="M44 24 H128 L170 48 V72 L146 88 L176 108 V138 L136 154 H44 Z
        M84 50 V74 H122 L136 64 V58 L122 50 Z
        M84 104 V130 H128 L142 120 V114 L128 104 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="2.5" stroke-linejoin="miter"/>
      <path d="M44 24 H66 V154 H44 Z" fill="${t.accent}" opacity=".25"/>
      <path d="M98 28 V150" stroke="#050712" stroke-width="3.4" opacity=".28"/>
      <path d="M60 34 H70 M60 124 H70" stroke="${t.accent}" stroke-width="2.4" opacity=".9"/>
      <circle cx="158" cy="84" r="3.2" fill="${t.accent}"/>
    </g>`,
  'B+': (id, t) => `
    ${frame(id)}
    <g class="rg-main" transform="translate(2 0) scale(.82 1)">
      <path fill-rule="evenodd" d="M44 24 H128 L170 48 V72 L146 88 L176 108 V138 L136 154 H44 Z
        M84 50 V74 H122 L136 64 V58 L122 50 Z
        M84 104 V130 H128 L142 120 V114 L128 104 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="2.5" stroke-linejoin="miter"/>
      <path d="M44 24 H66 V154 H44 Z" fill="${t.accent}" opacity=".28"/>
      <path d="M98 28 V150" stroke="#050712" stroke-width="3.4" opacity=".28"/>
      <path d="M60 34 H70 M60 124 H70" stroke="${t.accent}" stroke-width="2.4" opacity=".92"/>
      <circle cx="158" cy="84" r="3.2" fill="${t.accent}"/>
    </g>
    <g class="rg-plus" transform="translate(198 86)">
      <path d="M0 -31V31M-23 0H23" stroke="url(#${id}-plus)" stroke-width="14" stroke-linecap="square"/>
      <path d="M0 -31V31M-23 0H23" stroke="#fff" stroke-width="2.5" opacity=".64"/>
      <circle cx="0" cy="0" r="6" fill="#070b1f" stroke="${t.accent}" stroke-width="1.8"/>
    </g>`,
  C: (id, t) => `
    ${frame(id)}
    <g class="rg-main">
      <path d="M180 42 L142 24 H76 L42 54 V116 L76 148 H142 L180 130"
        fill="none" stroke="url(#${id}-main)" stroke-width="27" stroke-linejoin="miter"/>
      <path d="M180 42 L142 24 H76 L42 54 V116 L76 148 L180 130"
        fill="none" stroke="${t.accent}" stroke-width="3" opacity=".55"/>
      <path d="M170 48 H146 M170 124 H146" stroke="#050712" stroke-width="5" opacity=".4"/>
      <rect x="166" y="78" width="20" height="12" fill="${t.accent}" opacity=".82"/>
      <circle cx="58" cy="84" r="3.2" fill="${t.accent}"/>
    </g>`,
  D: (id, t) => `
    ${frame(id)}
    <g class="rg-main">
      <path fill-rule="evenodd" d="M42 26 H112 L176 58 V112 L112 148 H42 Z
        M86 54 V120 H110 L140 102 V70 L110 54 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="2.5" stroke-linejoin="miter"/>
      <path d="M42 26 H64 V148 H42 Z" fill="${t.accent}" opacity=".24"/>
      <path d="M154 62 V108" stroke="${t.accent}" stroke-width="2.5" opacity=".85"/>
      <path d="M56 36 H68 M56 136 H68" stroke="${t.accent}" stroke-width="2.2"/>
      <circle cx="162" cy="58" r="2.8" fill="${t.accent}"/>
    </g>`,
  F: (id, t) => `
    ${frame(id)}
    <g class="rg-main">
      <path d="M48 24 H174 V54 H92 V76 H156 V104 H92 V150 H48 Z"
        fill="url(#${id}-main)" stroke="url(#${id}-acc)" stroke-width="2.5" stroke-linejoin="miter"/>
      <path d="M48 24 H72 V150 H48 Z" fill="${t.accent}" opacity=".25"/>
      <path d="M158 30 L108 146" stroke="#050712" stroke-width="5" opacity=".28"/>
      <path d="M150 36 H164 M150 128 H164" stroke="${t.accent}" stroke-width="2.4" opacity=".85"/>
      <circle cx="170" cy="130" r="3" fill="${t.accent}"/>
    </g>`,
};

export function rankGlyph(rank) {
  const key = TIERS[rank] ? rank : 'S';
  const t = TIERS[key];
  const id = `rg${++seq}`;
  const cls = key === 'S+' ? 'splus'
    : key === 'A+' ? 'aplus'
    : key === 'B+' ? 'bplus'
    : key.toLowerCase();
  const rainbow = key === 'P';
  const mainStops = rainbow
    ? ['#ff4d6d', '#ff9a4d', '#ffe66d', '#6dffb0', '#55e6ff', '#6b8dff', '#b07cff', '#ff6bd6']
    : [t.a, t.b, t.c, t.d];
  const accStops = rainbow
    ? ['#ff6b8a', '#ffd166', '#6dffb0', '#5ee7ff', '#b388ff', '#ff8ad8']
    : [t.a, t.glow, t.c];
  const plusStops = key === 'S+'
    ? ['#fff6c8', '#ffd166', '#ff7ad9', '#65e5ff']
    : [t.a, t.glow, t.b, t.c];
  const stopTags = (stops) => stops.map((color, i) =>
    `<stop offset="${(i / (stops.length - 1)).toFixed(3)}" stop-color="${color}"/>`).join('');
  return `<svg class="rank-glyph rg-${cls}" viewBox="0 0 222 170" role="img" aria-label="Rank ${key}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="${id}-main" x1="0" y1="0" x2="1" y2="1">${stopTags(mainStops)}</linearGradient>
      <linearGradient id="${id}-acc" x1="0" y1="0" x2="1" y2="0">${stopTags(accStops)}</linearGradient>
      <linearGradient id="${id}-plus" x1="0" y1="0" x2="1" y2="1">${stopTags(plusStops)}</linearGradient>
      <filter id="${id}-blur" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="7"/>
      </filter>
    </defs>
    <g filter="drop-shadow(0 0 10px ${t.glow}AA) drop-shadow(0 0 24px ${t.glow}55)">
      ${GLYPHS[key](id, t)}
    </g>
  </svg>`;
}
