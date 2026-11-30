/**
 * lib/badge.ts — the README badge for a check run label (app/api/badge): "BitFlow | passing" in the shields.io
 * style, as plain SVG. Pure; self-check: scripts/checks.check.ts.
 */

const COLOR: Record<string, [string, string]> = {
  pass: ["passing", "#2ea44f"], fail: ["failing", "#cf222e"], error: ["couldn't run", "#bf8700"], unknown: ["unknown", "#6e7781"],
};

/** Rough width of text in 11px Verdana, the badge font: enough to size the boxes without measuring. */
const width = (s: string) => Math.round([...s].reduce((w, c) => w + (/[ilj.,:'|!]/.test(c) ? 3.5 : /[mwMW]/.test(c) ? 9.5 : /[A-Z]/.test(c) ? 7.5 : 6.6), 0)) + 10;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function badgeSvg(status: string): string {
  const [text, color] = COLOR[status] ?? COLOR.unknown;
  const left = "BitFlow", lw = width(left), rw = width(text), w = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(`${left}: ${text}`)}">`
    + `<title>${esc(`${left}: ${text}`)}</title>`
    + `<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>`
    + `<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>`
    + `<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#24292f"/><rect x="${lw}" width="${rw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g>`
    + `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">`
    + `<text x="${lw / 2}" y="14">${esc(left)}</text><text x="${lw + rw / 2}" y="14">${esc(text)}</text></g></svg>`;
}
