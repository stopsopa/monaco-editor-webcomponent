/**
 * Icons of the two flavours of the demos: vanilla (native JS) and React, as svg markup.
 * Used by the dashboard (demo/home.ts) and by the header of every demo page
 * (demo/vanilla/page.ts, vite-project/src/demo/Page.tsx).
 */
export const techIcons = {
  vanilla: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect width="24" height="24" rx="3" fill="#f7df1e"/><text x="21" y="20" text-anchor="end" font-family="Arial, sans-serif" font-weight="700" font-size="11" fill="#000">JS</text></svg>`,
  react: `<svg viewBox="-11.5 -10.23 23 20.46" width="22" height="22" aria-hidden="true"><circle r="2.05" fill="#149eca"/><g stroke="#149eca" stroke-width="1" fill="none"><ellipse rx="11" ry="4.2"/><ellipse rx="11" ry="4.2" transform="rotate(60)"/><ellipse rx="11" ry="4.2" transform="rotate(120)"/></g></svg>`,
} as const;

export const techNames = { vanilla: "native JS", react: "React" } as const;

export type Tech = keyof typeof techIcons;

/** the icon in a box with its name for screen readers and as a tooltip, look: .tech-icon in demo.css */
export const techIcon = (tech: Tech) =>
  `<span class="tech-icon" title="${techNames[tech]}" aria-label="${techNames[tech]}" role="img">${techIcons[tech]}</span>`;
