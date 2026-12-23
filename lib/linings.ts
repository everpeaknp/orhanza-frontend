/** Jacket linings: every print × colourway, drawn as repeating 80×80 SVG tiles (no image assets). */

export const LINING_TILE = 80;

type Colours = { ground: string; ink: string; accent: string };

const colourway = (id: string, name: string, ground: string, ink: string, accent: string) => ({ id, name, ground, ink, accent });

export const LINING_COLOURS = [
  colourway("royal", "Royal blue", "#0b2545", "#3f86d6", "#1f5fd0"),
  colourway("midnight", "Midnight", "#10131f", "#56648c", "#8d9bc4"),
  colourway("burgundy", "Burgundy", "#4a0f1f", "#c5586f", "#d9a45b"),
  colourway("scarlet", "Scarlet", "#8f1420", "#f0a0a0", "#f6d28b"),
  colourway("emerald", "Emerald", "#0d3b2e", "#3fa380", "#cbb26a"),
  colourway("olive", "Olive", "#38391c", "#a9aa68", "#d98f45"),
  colourway("gold", "Antique gold", "#5a4217", "#d9b25c", "#f3e1ad"),
  colourway("plum", "Plum", "#341442", "#9d63b5", "#e2a3c7"),
  colourway("teal", "Peacock", "#06404a", "#28a7b0", "#e0c069"),
  colourway("rust", "Rust", "#6e2c10", "#e0844a", "#f4d3a1"),
  colourway("silver", "Silver", "#6d727a", "#d5d9de", "#2c3038"),
  colourway("ivory", "Ivory", "#e9e0cc", "#a9936a", "#5b4a2e"),
];

/** Repeats a shape at the four corners so it wraps seamlessly across tiles. */
const corners = (shape: string) =>
  [[0, 0], [80, 0], [0, 80], [80, 80]].map(([x, y]) => `<g transform="translate(${x} ${y})">${shape}</g>`).join("");

const at = (x: number, y: number, shape: string, rotate = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})">${shape}</g>`;

const ring = (count: number, shape: string) =>
  Array.from({ length: count }, (_, i) => `<g transform="rotate(${(360 / count) * i})">${shape}</g>`).join("");

const flower = ({ ink, accent }: Colours, petals = 6) =>
  ring(petals, `<ellipse cy="-6" rx="2.8" ry="5" fill="${ink}"/>`) + `<circle r="2.6" fill="${accent}"/>`;

const paisley = ({ ground, ink, accent }: Colours) => {
  const drop = "M2-18C12-13 16 1 10 10 3 19-12 16-12 5-12-5-1-6 0-11 1-14 0-17 2-18Z";
  return `<path d="${drop}" fill="${ink}"/>`
    + at(-0.5, 2, `<path d="${drop}" fill="${ground}"/>`, 0, 0.68)
    + at(-1, 3.5, `<path d="${drop}" fill="${accent}"/>`, 0, 0.4)
    + at(0, 0, `<path d="${drop}" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="0.1 3" stroke-linecap="round"/>`, 0, 1.25)
    + at(-1.5, 4, `<circle r="1.8" fill="${ground}"/>`);
};

const PRINTS: { id: string; name: string; draw: (c: Colours) => string }[] = [
  {
    id: "paisley",
    name: "Paisley",
    draw: (c) => at(20, 22, paisley(c), 35) + at(60, 60, paisley(c), 215)
      + at(62, 20, paisley(c), 125, 0.55) + at(18, 62, paisley(c), 300, 0.55)
      + [[42, 20, 40], [20, 44, -50], [62, 40, 130], [40, 62, 220]].map(([x, y, r]) => at(x, y, `<path d="M-7 0Q0-6 7 0 0 6-7 0Z" fill="none" stroke="${c.ink}" stroke-width="1"/><circle r="1" fill="${c.accent}"/>`, r)).join("")
      + at(58, 8, flower(c), 0, 0.45) + at(8, 76, flower(c, 8), 20, 0.45)
      + corners(`<circle r="3" fill="${c.accent}"/>`)
      + [[40, 40], [40, 6], [6, 40], [74, 40], [40, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${c.ink}"/>`).join(""),
  },
  {
    id: "floral",
    name: "Floral",
    draw: (c) => {
      const leaf = `<path d="M0 0C5-6 12-6 16 0 12 6 5 6 0 0Z" fill="${c.accent}"/>`;
      return at(22, 22, flower(c, 8), 0, 1.7) + at(62, 60, flower(c), 30, 1.35) + at(36, 44, leaf, 45)
        + at(48, 22, leaf, -30, 0.8) + at(12, 56, leaf, 100) + at(60, 36, leaf, 200, 0.7)
        + corners(flower(c)) + at(36, 68, `<circle r="2" fill="${c.ink}"/>`);
    },
  },
  {
    id: "damask",
    name: "Damask",
    draw: (c) => {
      const motif = ring(4, `<path d="M0-4C8-10 6-20 0-24-6-20-8-10 0-4Z" fill="${c.ink}"/>`
        + `<path d="M4-4C14-6 18-12 15-17 10-17 6-12 4-4Z" fill="${c.ink}" opacity=".65"/>`)
        + `<circle r="4" fill="${c.accent}"/>`;
      return at(40, 40, motif) + corners(motif);
    },
  },
  {
    id: "medallion",
    name: "Medallion",
    draw: (c) => at(40, 40, `<circle r="19" fill="none" stroke="${c.ink}" stroke-width="1.5"/>`
      + ring(12, `<circle cy="-15" r="2" fill="${c.ink}"/>`) + flower(c, 8))
      + corners(`<path d="M0-10L10 0 0 10-10 0Z" fill="${c.accent}"/><circle r="3" fill="${c.ground}"/>`),
  },
  {
    id: "dots",
    name: "Polka dot",
    draw: (c) => at(40, 40, `<circle r="5" fill="${c.ink}"/>`) + corners(`<circle r="5" fill="${c.ink}"/>`)
      + [[40, 0], [0, 40], [80, 40], [40, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="${c.accent}"/>`).join(""),
  },
  {
    id: "stripe",
    name: "Regimental stripe",
    draw: (c) => [-80, -40, 0, 40, 80].map((x) =>
      `<path d="M${x} 80L${x + 80} 0" stroke="${c.ink}" stroke-width="11"/><path d="M${x + 14} 80L${x + 94} 0" stroke="${c.accent}" stroke-width="3"/>`).join(""),
  },
  {
    id: "diamond",
    name: "Diamond",
    draw: (c) => `<path d="M0 0L80 80M80 0L0 80M40 0L80 40 40 80 0 40Z" fill="none" stroke="${c.ink}" stroke-width="1.2"/>`
      + [[40, 20], [20, 40], [60, 40], [40, 60]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${c.accent}"/>`).join(""),
  },
  {
    id: "wave",
    name: "Japanese wave",
    draw: (c) => {
      const fan = [20, 14, 8].map((r) => `<circle r="${r}" fill="${c.ground}" stroke="${c.ink}" stroke-width="2"/>`).join("") + `<circle r="3" fill="${c.accent}"/>`;
      return [0, 20, 40, 60, 80, 100].map((y, row) =>
        (row % 2 ? [0, 40, 80] : [-20, 20, 60, 100]).map((x) => at(x, y, fan)).join("")).join("");
    },
  },
  {
    id: "fern",
    name: "Botanical",
    draw: (c) => {
      const sprig = `<path d="M0 22Q3 0 0-22" fill="none" stroke="${c.ink}" stroke-width="1.3"/>`
        + [-16, -6, 4, 14].map((y) => `<path d="M1 ${y}q8-1 11-9-9 0-11 9zM1 ${y + 3}q-8-1-11-9 9 0 11 9z" fill="${c.ink}"/>`).join("")
        + `<circle cy="-25" r="3" fill="${c.accent}"/>`;
      return at(20, 30, sprig, -20) + at(60, 52, sprig, 160) + at(60, 12, flower(c), 0, 0.6) + at(20, 70, flower(c), 0, 0.6);
    },
  },
  {
    id: "star",
    name: "Constellation",
    draw: (c) => {
      const star = (fill: string) => `<path d="M0-9L2-2 9 0 2 2 0 9-2 2-9 0-2-2Z" fill="${fill}"/>`;
      return at(18, 20, star(c.ink)) + at(58, 46, star(c.accent), 0, 1.4) + at(30, 64, star(c.ink), 45, 0.6) + at(66, 12, star(c.ink), 0, 0.5)
        + `<path d="M18 20L58 46 30 64" fill="none" stroke="${c.ink}" stroke-width=".6" opacity=".6"/>`
        + [[42, 12], [8, 46], [72, 72], [48, 74], [40, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${c.ink}"/>`).join("");
    },
  },
  {
    id: "houndstooth",
    name: "Houndstooth",
    draw: (c) => {
      const tooth = `<path d="M0 0H10V10L20 0H25L20 5V10H15L10 15V20H0V10H-5L0 5Z" fill="${c.ink}"/>`;
      return [-20, 0, 20, 40, 60, 80].flatMap((x) => [-20, 0, 20, 40, 60, 80].map((y) => at(x, y, tooth))).join("");
    },
  },
  { id: "solid", name: "Plain silk", draw: () => "" },
];

export type Lining = Colours & { id: string; name: string; print: string; colour: string; tile: string; thumb: string };

const linings = new Map<string, Lining>(
  PRINTS.flatMap((print) => LINING_COLOURS.map((c): [string, Lining] => {
    const id = `${print.id}-${c.id}`;
    const tile = `<rect width="80" height="80" fill="${c.ground}"/>${print.draw(c)}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80">${tile}</svg>`;
    return [id, {
      id, tile, print: print.id, colour: c.id, ground: c.ground, ink: c.ink, accent: c.accent,
      name: `${c.name} ${print.name.toLowerCase()}`,
      thumb: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    }];
  })),
);

export const LINING_PRINTS = PRINTS.map(({ id, name }) => ({ id, name }));
export const LINING_COUNT = linings.size;
export const DEFAULT_LINING = "paisley-royal";

export const isLining = (id?: string): id is string => !!id && linings.has(id);
export const getLining = (id?: string): Lining => linings.get(id ?? "") ?? linings.get(DEFAULT_LINING)!;
