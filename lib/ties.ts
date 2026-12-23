/** Neckties: individually drawn silks, the cuts they come in, and the collars that can wear them. */
import type { GarmentTemplate } from "./garments";
import { at, daisy, dot, DROP, fill, grid, LEAF, line, patternTile, range, ring, type Lining } from "./linings.ts";

export type Tie = Lining & {
  /** 0 = matt wool or knit, 1 = polished satin. */
  sheen: number;
  /** Swatch image; fine weaves repeat several times in it. */
  thumb: string;
};

export const TIE_CUTS = [
  { id: "classic", kind: "long", name: "Classic", detail: "8 cm · four-in-hand" },
  { id: "slim", kind: "long", name: "Slim", detail: "6 cm · small knot" },
  { id: "windsor", kind: "long", name: "Windsor", detail: "8.5 cm · full knot" },
  { id: "butterfly", kind: "bow", name: "Butterfly", detail: "Full wings · self-tied" },
  { id: "batwing", kind: "bow", name: "Batwing", detail: "Straight · slim" },
] as const;
export type TieCut = (typeof TIE_CUTS)[number];

type Art = [id: string, name: string, category: string, ground: string, repeat: number, sheen: number, draw: () => string];

/** Diagonal bands that repeat exactly on the tile: [start, width, colour] along its 200 units. */
const bands = (list: [number, number, string][]) =>
  list.flatMap(([start, width, colour]) => [-200, 0, 200].map((o) =>
    fill(`M${o + start} 200L${o + start + 200} 0H${o + start + width + 200}L${o + start + width} 200Z`, colour))).join("");
/** Places a motif on a half-drop grid. */
const drop = (motif: string, turn = 0) => at(50, 50, motif, turn) + at(150, 150, motif, turn);
const between = (motif: string) => at(150, 50, motif) + at(50, 150, motif);

const ART: Art[] = [
  ["oxford-rep", "Oxford Rep", "Stripes", "#14213f", 0.105, 0.55, () => bands([[20, 58, "#8b1c2c"], [88, 7, "#e9dfc8"], [3, 7, "#e9dfc8"]])],
  ["mayfair", "Mayfair Bar", "Stripes", "#5a1225", 0.075, 0.75, () => bands([[30, 26, "#c9ccd2"], [130, 26, "#c9ccd2"]])],
  ["racing", "Racing Block", "Stripes", "#17382c", 0.17, 0.5, () => bands([[0, 70, "#132447"], [70, 12, "#d8b04e"], [170, 12, "#d8b04e"]])],
  ["pencil", "Pencil Stripe", "Stripes", "#262a33", 0.06, 0.7, () => bands([[0, 9, "#b9c4d6"], [100, 9, "#b9c4d6"]])],
  ["heritage", "Heritage Multistripe", "Stripes", "#6e4a22", 0.13, 0.5, () => bands([[10, 34, "#1c2f4e"], [48, 6, "#efe3c4"], [92, 18, "#8f2f26"], [114, 5, "#efe3c4"], [150, 30, "#2f4a37"]])],

  ["navy-grenadine", "Navy Grenadine", "Textured", "#16233f", 0.028, 0.3, () => grid(4, (x, y, c, r) => `<ellipse cx="${x + (r % 2 ? 50 : 25)}" cy="${y + 25}" rx="17" ry="20" fill="#0a1224"/>` + line(`M${x + 8} ${y + 46}Q${x + 25} ${y + 36} ${x + 42} ${y + 46}`, "#324a78", 7))],
  ["forest-knit", "Forest Knit", "Textured", "#1f3d31", 0.03, 0.05, () => range(4).flatMap((c) => range(5).map((r) => line(`M${c * 50 + 4} ${r * 40 - 6}L${c * 50 + 25} ${r * 40 + 22}L${c * 50 + 46} ${r * 40 - 6}`, "#3f6d59", 13))).join("")],
  ["camel-basket", "Camel Basketweave", "Textured", "#b58a55", 0.035, 0.12, () => grid(2, (x, y, c, r) => range(4).map((i) => (c + r) % 2 ? line(`M${x + 6} ${y + 13 + i * 25}H${x + 94}`, "#dcb986", 13) : line(`M${x + 13 + i * 25} ${y + 6}V${y + 94}`, "#93693a", 13)).join(""))],
  ["claret-herringbone", "Claret Herringbone", "Textured", "#5d1424", 0.05, 0.5, () => range(5).flatMap((c) => range(14).map((r) => line(`M${c * 50} ${r * 20 - 60 + (c % 2 ? 40 : 0)}l50 ${c % 2 ? -40 : 40}`, "#84283c", 8))).join("")],
  ["black-satin", "Black Satin", "Textured", "#101013", 0.05, 1, () => ""],
  ["pearl", "Pearl Wedding Silk", "Textured", "#c9c7c2", 0.045, 0.9, () => grid(4, (x, y) => at(x + 25, y + 25, fill("M0-15L15 0 0 15-15 0Z", "#dedcd6") + dot(0, 0, 5, "#aeaba4")))],

  ["pin-dot", "Midnight Pin Dot", "Dots", "#121a33", 0.04, 0.7, () => drop(dot(0, 0, 13, "#f1ede2"))],
  ["bordeaux-dot", "Bordeaux Polka", "Dots", "#6b1328", 0.085, 0.65, () => drop(dot(0, 0, 21, "#f3e6d8")) + between(dot(0, 0, 21, "#f3e6d8"))],
  ["ringed-dot", "Ringed Dot", "Dots", "#2d5f73", 0.07, 0.6, () => drop(`<circle r="26" fill="none" stroke="#f0e4c6" stroke-width="7"/>` + dot(0, 0, 10, "#d98c3f")) + between(dot(0, 0, 8, "#f0e4c6"))],

  ["foulard", "Mustard Foulard", "Neats", "#b27a1f", 0.07, 0.5, () => drop(ring(4, fill("M0-6C-13-14-12-28 0-34 12-28 13-14 0-6Z", "#1b2c4d")) + dot(0, 0, 8, "#f4e6c2")) + between(dot(0, 0, 8, "#7c1f2a"))],
  ["diamond-neat", "Diamond Neat", "Neats", "#1d3557", 0.06, 0.6, () => drop(fill("M0-32L24 0 0 32-24 0Z", "#cfd9e4") + fill("M0-17L13 0 0 17-13 0Z", "#a3312f")) + between(fill("M0-10L8 0 0 10-8 0Z", "#cfd9e4"))],
  ["horsebit", "Saddler's Bit", "Neats", "#7a2e14", 0.085, 0.75, () => {
    const bit = `<circle cx="-27" r="15" fill="none" stroke="#e7c26a" stroke-width="7"/><circle cx="27" r="15" fill="none" stroke="#e7c26a" stroke-width="7"/>` + line("M-12 0H12", "#fbe9b8", 9);
    return drop(bit) + between(at(0, 0, bit, 90));
  }],
  ["compass", "Compass Star", "Neats", "#283a2c", 0.075, 0.5, () => drop(fill("M0-36L7-7 36 0 7 7 0 36-7 7-36 0-7-7Z", "#e4d5a4") + at(0, 0, fill("M0-20L4-4 20 0 4 4 0 20-4 4-20 0-4-4Z", "#b5532d"), 45)) + between(dot(0, 0, 6, "#e4d5a4"))],

  ["paisley-silk", "Emerald Paisley", "Prints", "#0e4037", 0.09, 0.7, () => {
    const p = fill(DROP, "#d9bd74") + at(0, 3, fill(DROP, "#0e4037"), 0, 0.78) + at(-1, 5, fill(DROP, "#48917a"), 0, 0.56) + at(-3, 9, daisy("#f2e5bd", "#0e4037", 6, 15));
    return at(50, 50, p, 25, 0.95) + at(150, 150, p, 205, 0.95) + between(daisy("#d9bd74", "#f2e5bd", 8, 19)) + [[100, 20], [100, 100], [0, 100], [100, 180], [18, 6]].map(([x, y]) => dot(x, y, 3.5, "#48917a")).join("");
  }],
  ["garden", "Garden Party", "Prints", "#f0d9d6", 0.12, 0.45, () => [[40, 40, "#b83d5a", 0], [140, 30, "#35618a", 20], [90, 95, "#d98a34", 40], [30, 140, "#35618a", 10], [150, 130, "#b83d5a", 30], [95, 175, "#7a4c8a", 15]]
    .map(([x, y, c, r]) => at(+x, +y, ring(2, fill(LEAF, "#5b8059"), 30 + +r * 3) + daisy(String(c), "#f7e08c", 6, 30), +r)).join("")],
  ["laurel", "Golden Laurel", "Prints", "#231f33", 0.1, 0.65, () => {
    const sprig = line("M0 38Q4 0 0-34", "#cda549", 3.5) + range(4).map((i) => at(0, 26 - i * 17, fill(LEAF, "#cda549"), -40, 0.85) + at(0, 26 - i * 17, fill(LEAF, "#e8cc85"), 220, 0.85)).join("");
    return drop(sprig, 24) + between(at(0, 0, sprig, -24, 0.7));
  }],
  ["dhaka-tie", "Dhaka Silk", "Prints", "#9c1b2d", 0.13, 0.35, () => {
    const steps = (n: number, c: string) => range(n * 2 - 1).map((i) => {
      const half = n - Math.abs(i - n + 1);
      return `<rect x="${-half * 7}" y="${(i - n + 0.5) * 7}" width="${half * 14}" height="7.4" fill="${c}"/>`;
    }).join("");
    return drop(steps(6, "#17161a") + steps(4, "#f3e8cd") + steps(2, "#e08c22")) + between(steps(3, "#f3e8cd") + steps(1, "#1f5a3d"));
  }],
  ["peaks", "Machhapuchhre", "Prints", "#20405a", 0.09, 0.5, () => {
    const peak = fill("M-40 26L-10-20-3-10 6-32 40 26Z", "#8fb0c2") + fill("M6-32L-5-6 3-11 9-3 17-13Z", "#fff") + fill("M-10-20L-19-7-10-10-5-14Z", "#fff");
    return drop(peak) + between(dot(0, 0, 11, "#e59a5a"));
  }],
  ["swallow-tie", "Evening Swallow", "Prints", "#c3d3dc", 0.115, 0.5, () => {
    const s = fill("M0 0C-14-14-34-20-54-14-36-10-24-2-16 8-20 18-28 28-40 36-24 32-12 24-4 14L6 34 8 14C22 10 34 0 42-14 30-8 20-8 12-6 10-10 4-8 0 0Z", "#1d2f52");
    return at(54, 46, s, 0, 0.85) + at(150, 146, s, -25, 0.85);
  }],

  ["tattersall", "Highland Check", "Checks", "#7b2f22", 0.12, 0.15, () => [[0, 60], [100, 60]].map(([p, w]) => `<rect x="${p}" width="${w}" height="200" fill="#1f3a33" opacity=".6"/><rect y="${p}" width="200" height="${w}" fill="#1f3a33" opacity=".6"/>`).join("") + [80, 180].map((p) => `<rect x="${p - 3}" width="6" height="200" fill="#e3b94f"/><rect y="${p - 3}" width="200" height="6" fill="#e3b94f"/>`).join("")],
  ["dogtooth", "Silk Dogtooth", "Checks", "#e7e3da", 0.045, 0.55, () => grid(8, (x, y, c, r) => ((c - r + 8) % 4 < 2 ? c : r) % 8 < 4 ? `<rect x="${x}" y="${y}" width="25.4" height="25.4" fill="#23262e"/>` : "")],
  ["gingham", "Sky Gingham", "Checks", "#f2f5f7", 0.05, 0.3, () => `<rect width="100" height="200" fill="#4d86b8" opacity=".55"/><rect width="200" height="100" fill="#4d86b8" opacity=".55"/>`],
];

export const TIES: Tie[] = ART.map(([id, name, category, hex, repeat, sheen, draw]) => {
  const motifs = draw();
  return {
    id, name, category, hex, repeat, sheen,
    image: patternTile(hex, motifs),
    thumb: patternTile(hex, motifs, Math.max(1, Math.round(0.1 / repeat))),
  };
});
export const TIE_CATEGORIES = Array.from(new Set(TIES.map((t) => t.category)));

/** A choice is stored as "design" or "design.cut". */
export function getTie(value?: string): { tie: Tie; cut: TieCut } | null {
  const [id, cut] = value?.split(".") ?? [];
  const tie = TIES.find((t) => t.id === id);
  return tie ? { tie, cut: TIE_CUTS.find((c) => c.id === cut) ?? TIE_CUTS[0] } : null;
}
export const tieCode = (tie: Tie, cut: TieCut) => (cut === TIE_CUTS[0] ? tie.id : `${tie.id}.${cut.id}`);

export type TieCollar = { x: number; top: number; leaf: "spread" | "button" };
/** Where the collar leaves meet, in pixels of each 1122 × 1402 shirt photo. Band collars take no tie. */
const COLLARS: Record<string, TieCollar> = {
  "spread-collar": { x: 565, top: 163, leaf: "spread" },
  "button-down": { x: 561, top: 163, leaf: "button" },
};
/** Folds, light and shadow of a tied tie, made by `scripts/bake-ties.mjs`. */
export const tieMap = (cut: TieCut, collar: TieCollar) =>
  `/custom-made/ties/${cut.kind === "bow" ? cut.id : `${cut.id}-${collar.leaf}`}.webp`;
export function tieCollar(shirt: Pick<GarmentTemplate, "id" | "silhouette">): TieCollar | null {
  const id = shirt.silhouette?.sourceId ?? shirt.id;
  return Object.hasOwn(COLLARS, id) ? COLLARS[id] : null;
}
