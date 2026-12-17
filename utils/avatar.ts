const AVATAR_PALETTES = [
  ['#4F46E5', '#818CF8', '#EEF2FF'],
  ['#2563EB', '#60A5FA', '#EFF6FF'],
  ['#0F766E', '#2DD4BF', '#F0FDFA'],
  ['#334155', '#94A3B8', '#F8FAFC'],
  ['#4338CA', '#A5B4FC', '#E0E7FF'],
  ['#0369A1', '#38BDF8', '#F0F9FF'],
];

export function generateGeometricAvatar(seed?: string | number): string {
  const str = String(seed ?? Math.random());
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const [primary, secondary, bg] = AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
  const angle = (hash % 4) * 90;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
    <rect width="100" height="100" fill="${bg}" />
    <g transform="rotate(${angle} 50 50)">
      <circle cx="32" cy="34" r="24" fill="${primary}" fill-opacity="0.88" />
      <rect x="46" y="42" width="38" height="38" rx="10" fill="${secondary}" fill-opacity="0.85" />
      <circle cx="68" cy="28" r="10" fill="${primary}" fill-opacity="0.45" />
    </g>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
