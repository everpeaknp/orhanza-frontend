/**
 * Jacket linings. Every entry is its own drawing with its own palette: a seamless
 * 200 × 200 SVG tile, so there are no image files to load.
 */

export type Lining = {
  id: string;
  name: string;
  category: string;
  hex: string;
  /** Seamless tile as a data URI; used for both the swatch and the garment. */
  image: string;
  /** Tile width on the jacket, as a fraction of the photo width. */
  repeat: number;
};

const T = 200;

const mirrored = (shape: string) => `${shape}<g transform="scale(-1 1)">${shape}</g>`;
export const at = (x: number, y: number, shape: string, rotate = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})">${shape}</g>`;
export const ring = (count: number, shape: string, start = 0) =>
  Array.from({ length: count }, (_, i) => `<g transform="rotate(${start + (360 / count) * i})">${shape}</g>`).join("");
export const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
export const fill = (d: string, colour: string, extra = "") => `<path d="${d}" fill="${colour}" ${extra}/>`;
export const line = (d: string, colour: string, width = 2, extra = "") =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const grid = (n: number, draw: (x: number, y: number, column: number, row: number) => string) =>
  range(n * n).map((i) => draw((i % n) * (T / n), Math.floor(i / n) * (T / n), i % n, Math.floor(i / n))).join("");

/** Deterministic, so the server and browser draw the same tile. */
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed & 0xfffffff) / 0x10000000;
  };
}

/** Scatters points that stay clear of each other, including across the tile edges. */
function scatter(count: number, gap: number, seed: number) {
  const next = random(seed);
  const points: [number, number, number][] = [];
  for (let tries = 0; points.length < count && tries < 4000; tries++) {
    const x = next() * T, y = next() * T;
    const clear = points.every(([px, py]) => {
      const dx = Math.min(Math.abs(px - x), T - Math.abs(px - x));
      const dy = Math.min(Math.abs(py - y), T - Math.abs(py - y));
      return Math.hypot(dx, dy) > gap;
    });
    if (clear) points.push([x, y, next()]);
  }
  return points;
}

/* ── Shared motifs ───────────────────────────────────────────────────────── */

export const DROP = "M8-46C38-40 44 2 26 25 9 46-30 40-33 9-34-14-10-18-4-30-1-37 0-43 8-46Z";
export const LEAF = "M0 0C8-10 24-10 34 0 24 10 8 10 0 0Z";

export const daisy = (petal: string, eye: string, n = 6, r = 12) =>
  ring(n, `<ellipse cy="${-r * 0.62}" rx="${r * 0.27}" ry="${r * 0.42}" fill="${petal}"/>`) + dot(0, 0, r * 0.24, eye);

const rose = (dark: string, mid: string, light: string) =>
  ring(5, fill("M0 0C-20-8-20-32 0-34 20-32 20-8 0 0Z", dark)) + ring(5, fill("M0 0C-14-6-14-24 0-25 14-24 14-6 0 0Z", mid), 36)
  + ring(4, fill("M0 0C-9-4-9-15 0-16 9-15 9-4 0 0Z", light), 15) + line("M-4 1C-4-5 4-6 5 0 5 4 0 5-1 2", dark, 1.6);

const ornatePaisley = (outer: string, ground: string, mid: string, light: string) =>
  line(DROP, light, 3, `stroke-dasharray="0.1 6.5" transform="scale(1.2)"`)
  + fill(DROP, outer) + at(0, 2, fill(DROP, ground), 0, 0.84) + at(0, 3, fill(DROP, mid), 0, 0.7) + at(-1, 5, fill(DROP, ground), 0, 0.5)
  + at(-3, 9, daisy(light, outer, 8, 15)) + at(6, -18, fill("M0-9C5-4 5 3 0 8-5 3-5-4 0-9Z", light), 18)
  + [[19, -8], [20, 8], [8, 26], [-12, 27], [-24, 12]].map(([x, y]) => dot(x, y, 2.2, light)).join("");

type Art = [id: string, name: string, category: string, ground: string, repeat: number, draw: () => string];

const ART: Art[] = [
  /* ── Paisley ── */
  ["kashmir", "Kashmir Paisley", "Paisley", "#071a33", 0.2, () => {
    const p = ornatePaisley("#2f7fd6", "#0a2750", "#1c55a8", "#a9d4ff");
    const sprig = line("M-16 10Q0 4 14-12", "#4b93dc", 2) + [-10, -2, 6].map((x) => at(x, 6 - x * 0.7, fill(LEAF, "#2766b8"), -100, 0.42) + at(x, 6 - x * 0.7, fill(LEAF, "#2766b8"), 20, 0.42)).join("") + at(16, -14, daisy("#a9d4ff", "#2f7fd6", 6, 11));
    return at(50, 52, p, 20, 0.92) + at(150, 152, p, 200, 0.92) + at(150, 50, p, 110, 0.55) + at(50, 150, p, 290, 0.55)
      + at(102, 28, sprig, 10) + at(100, 172, sprig, 190) + at(100, 100, daisy("#a9d4ff", "#2f7fd6", 8, 20))
      + at(0, 100, daisy("#4b93dc", "#a9d4ff", 8, 17)) + at(100, 0, dot(0, 0, 4, "#a9d4ff")) + at(4, 4, daisy("#4b93dc", "#a9d4ff", 6, 14))
      + scatter(46, 17, 11).map(([x, y]) => dot(x, y, 1.5, "#3a78bf")).join("");
  }],
  ["madder", "Madder Teardrop", "Paisley", "#5b1420", 0.12, () => {
    const p = fill(DROP, "#d8a748") + at(0, 3, fill(DROP, "#5b1420"), 0, 0.74) + at(-2, 6, fill(DROP, "#1f4a46"), 0, 0.48) + at(-4, 10, dot(0, 0, 5, "#f0dcae"));
    return at(50, 50, p, 25, 0.8) + at(150, 150, p, 25, 0.8) + at(150, 50, daisy("#d8a748", "#f0dcae", 6, 13)) + at(50, 150, daisy("#d8a748", "#f0dcae", 6, 13));
  }],
  ["maharaja", "Maharaja Paisley", "Paisley", "#f0e4cb", 0.24, () => {
    const p = fill(DROP, "#7c1f2c") + at(0, 2, fill(DROP, "#e4a43c"), 0, 0.86) + at(0, 3, fill(DROP, "#12615c"), 0, 0.74)
      + at(0, 4, fill(DROP, "#f0e4cb"), 0, 0.56) + at(-3, 9, daisy("#7c1f2c", "#e4a43c", 8, 19));
    const vine = line("M0 100C50 70 50 130 100 100S150 70 200 100", "#12615c", 3);
    return vine + at(50, 45, p, 15, 0.95) + at(150, 155, p, 195, 0.95)
      + at(148, 48, rose("#7c1f2c", "#c4473f", "#e4a43c"), 0, 0.85) + at(48, 158, rose("#7c1f2c", "#c4473f", "#e4a43c"), 40, 0.85)
      + [[100, 40, 30], [100, 160, 210], [10, 60, 80], [190, 130, 250]].map(([x, y, r]) => at(x, y, fill(LEAF, "#12615c"), r, 0.7)).join("");
  }],
  /* ── Floral ── */
  ["peony", "Midnight Peony", "Floral", "#0d1420", 0.27, () => {
    const leaf = (c: string) => fill(LEAF, c) + line("M2 0H30", "#0d1420", 1.2);
    return [[62, 60, 150], [62, 60, 205], [62, 60, -40], [150, 150, 20], [150, 150, 250], [150, 150, 130], [150, 40, 60], [40, 150, -70]]
      .map(([x, y, r], i) => at(x + Math.cos(r / 57.3) * 32, y + Math.sin(r / 57.3) * 32, leaf(i % 2 ? "#33584a" : "#4f7a62"), r, 1.05)).join("")
      + at(62, 60, rose("#8e2f4d", "#c9607c", "#f1b3bd"), 0, 1.35) + at(150, 150, rose("#a5552f", "#dd8f5a", "#f7d2a2"), 20, 1.2)
      + at(150, 42, rose("#7a3d6b", "#ae6f9f", "#e3b9d6"), 0, 0.62) + at(38, 152, rose("#8e2f4d", "#c9607c", "#f1b3bd"), 0, 0.55)
      + scatter(16, 34, 5).map(([x, y]) => dot(x, y, 1.8, "#c9a86a")).join("");
  }],
  ["meadow", "Liberty Meadow", "Floral", "#f3ecdd", 0.2, () => {
    const colours = ["#c4423e", "#2d5e8c", "#d9952c", "#7a4a86", "#c96f8e"];
    return scatter(48, 21, 23).map(([x, y, r], i) => i % 3 === 2
      ? at(x, y, fill(LEAF, i % 2 ? "#4b7a4e" : "#7f9d57"), r * 360, 0.6)
      : at(x, y, daisy(colours[i % 5], "#f7d774", 5 + (i % 3), 11 + r * 6), r * 90)).join("");
  }],
  ["sakura", "Cherry Blossom", "Floral", "#2f4858", 0.27, () => {
    const petal = fill("M0-1C-9-6-9-18-3-20L0-17 3-20C9-18 9-6 0-1Z", "#f7c9d2");
    const bloom = ring(5, petal) + ring(5, line("M0-3V-9", "#b8476a", 1.1), 36) + dot(0, 0, 2.6, "#b8476a");
    return line("M-10 170C40 150 60 110 100 104S170 70 210 20M100 104C110 130 140 140 160 170M60 126C50 100 40 90 44 60", "#1b2a33", 5)
      + [[44, 58, 1.2], [100, 100, 1.35], [160, 168, 1.1], [172, 54, 1.3], [26, 158, 0.9], [130, 88, 0.75], [138, 142, 0.7]].map(([x, y, s], i) => at(x, y, bloom, i * 31, s)).join("")
      + [[80, 30], [110, 180], [186, 120], [20, 20], [70, 180], [130, 24]].map(([x, y], i) => at(x, y, petal, i * 67, 0.55)).join("");
  }],
  ["tulip", "Nouveau Tulip", "Floral", "#23402f", 0.2, () => {
    const tulip = line("M0 100C-30 70 30 45 0 8", "#87a26b", 4) + fill("M0 72C-40 66-44 30-30 8-24 34-8 46 0 72Z", "#5f8056") + fill("M0 72C40 66 44 30 30 8 24 34 8 46 0 72Z", "#87a26b")
      + fill("M0 14C-30 10-28-24-18-40-12-30-6-28 0-44 6-28 12-30 18-40 28-24 30 10 0 14Z", "#d9713f") + fill("M0 12C-13 4-12-22 0-42 12-22 13 4 0 12Z", "#f2b06a");
    return at(50, 60, tulip) + at(150, 160, tulip);
  }],
  ["chintz", "Indian Chintz", "Floral", "#fbf3e2", 0.27, () => {
    const vine = "M0 40C60 0 90 70 100 100S140 200 200 160M0 160C40 190 60 140 100 100S160 0 200 40";
    return line(vine, "#6c4a33", 3) + [[30, 26, 40], [70, 44, -50], [130, 156, 130], [170, 176, 0], [34, 172, 200], [74, 134, 20], [128, 60, 200], [172, 20, 300]]
      .map(([x, y, r], i) => at(x, y, fill(LEAF, i % 2 ? "#3c6e71" : "#7a9a5b"), r, 0.85)).join("")
      + at(100, 100, ring(8, fill("M0-8C-13-18-10-34 0-40 10-34 13-18 0-8Z", "#b83a3a")) + ring(8, fill("M0-6C-7-12-5-22 0-25 5-22 7-12 0-6Z", "#f0a48b"), 22.5) + dot(0, 0, 8, "#d9a036"))
      + at(0, 100, daisy("#2e5a88", "#d9a036", 7, 26)) + at(100, 4, daisy("#c9772f", "#6c4a33", 6, 22));
  }],
  /* ── Botanical ── */
  ["fern", "Forest Fern", "Botanical", "#0f2a22", 0.24, () => {
    const frond = (c: string) => line("M0 62Q6 0 0-66", c, 2) + range(9).map((i) => {
      const y = 52 - i * 13, s = 1 - i * 0.085;
      return at(2, y, fill(LEAF, c), -28, s) + at(2, y, fill(LEAF, c), 208, s);
    }).join("");
    return at(52, 66, frond("#4f8f6c"), -16) + at(150, 160, frond("#8dbb8a"), 18) + at(150, 40, frond("#2c6149"), 150, 0.62) + at(48, 170, frond("#2c6149"), 100, 0.5);
  }],
  ["monstera", "Tropical Palm", "Botanical", "#0b3b3c", 0.29, () => {
    const palm = (c: string) => ring(1, range(11).map((i) => at(0, 0, fill("M0 0C5-22 5-54 0-72-6-54-5-22 0 0Z", c), -100 + i * 20)).join("")) + line("M0 0V34", c, 3);
    const hibiscus = ring(5, fill("M0 0C-17-7-19-26-8-34-3-31 3-31 8-34 19-26 17-7 0 0Z", "#ef7e63")) + line("M0 0L14-20", "#ffe0a3", 2.5) + dot(15, -22, 3.5, "#ffe0a3");
    return at(50, 80, palm("#1d7a68"), -20) + at(152, 176, palm("#5cae7f"), 24) + at(150, 58, palm("#125a55"), 160, 0.75) + at(100, 112, hibiscus) + at(4, 10, hibiscus, 50, 0.75);
  }],
  ["ginkgo", "Golden Ginkgo", "Botanical", "#23283a", 0.24, () => {
    const leaf = fill("M0 30C-2 14-34 6-40-14-34-26-12-32-2-28L0-12 2-28C12-32 34-26 40-14 34 6 2 14 0 30Z", "#d8a844")
      + [-28, -16, 16, 28].map((x) => line(`M0 22Q${x * 0.4} 4 ${x} -18`, "#8c6420", 1.1)).join("") + line("M0 30Q3 44 12 52", "#d8a844", 2.4);
    return [[48, 50, -25, 1], [150, 38, 70, 0.75], [152, 140, 160, 1], [54, 152, 220, 0.8], [100, 98, 20, 0.5]].map(([x, y, r, s]) => at(x, y, leaf, r, s)).join("");
  }],
  ["olive-branch", "Olive Branch", "Botanical", "#e8e6d6", 0.22, () => {
    const branch = line("M-70 24Q0-14 70 0", "#6d6a3f", 2.4) + [-56, -36, -16, 6, 28, 48].map((x, i) => {
      const y = 16 - (x + 70) * 0.13;
      return at(x, y, fill(LEAF, i % 2 ? "#7d8a55" : "#56663c"), -58, 1) + at(x + 6, y, fill(LEAF, i % 2 ? "#56663c" : "#9aa56d"), 52, 0.9)
        + (i % 2 ? `<ellipse cx="${x + 12}" cy="${y + 15}" rx="6" ry="8.5" fill="#3a2f45"/>` : "");
    }).join("");
    return at(80, 50, branch, -14) + at(150, 150, branch, 168, 0.95);
  }],
  /* ── Ornamental ── */
  ["damask", "Venetian Damask", "Ornamental", "#3b0f2b", 0.24, () => {
    const c = "#8f3a6a", l = "#c57fa2";
    const m = fill("M0-84C18-62 34-52 22-28 44-40 60-18 40-2 62 2 56 36 28 30 38 48 18 62 0 78-18 62-38 48-28 30-56 36-62 2-40-2-60-18-44-40-22-28-34-52-18-62 0-84Z", c)
      + fill("M0-58C10-44 14-34 6-18 24-26 32-10 16-1 32 6 24 24 8 16 14 32 6 42 0 52-6 42-14 32-8 16-24 24-32 6-16-1-32-10-24-26-6-18-14-34-10-44 0-58Z", "#3b0f2b")
      + ring(6, fill("M0-3C-7-10-5-19 0-23 5-19 7-10 0-3Z", l)) + dot(0, 0, 4, "#f0c9a0");
    return at(100, 100, m, 0, 0.98) + at(0, 0, m, 0, 0.98)
      + [[50, 50], [150, 50], [50, 150], [150, 150]].map(([x, y]) => at(x, y, daisy(l, "#f0c9a0", 4, 12), 45)).join("");
  }],
  ["dhaka", "Dhaka Weave", "Ornamental", "#a3182b", 0.2, () => {
    // Stepped diamonds from the Nepali dhaka loom.
    const steps = (n: number, u: number, c: string) => range(n * 2 - 1).map((i) => {
      const half = n - Math.abs(i - n + 1);
      return `<rect x="${-half * u}" y="${(i - n + 0.5) * u}" width="${half * 2 * u}" height="${u + 0.4}" fill="${c}"/>`;
    }).join("");
    const m = steps(8, 6.25, "#141414") + steps(6, 6.25, "#f4ead2") + steps(4, 6.25, "#e08a1e") + steps(2, 6.25, "#1f5a3d");
    return at(50, 50, m) + at(150, 150, m) + [[150, 50], [50, 150]].map(([x, y]) => at(x, y, steps(4, 6.25, "#f4ead2") + steps(2, 6.25, "#141414"))).join("")
      + grid(16, (x, y, c, r) => (c + r) % 8 === 0 ? `<rect x="${x + 3}" y="${y + 3}" width="6.25" height="6.25" fill="#e08a1e"/>` : "");
  }],
  ["mandala", "Temple Mandala", "Ornamental", "#1d1a3b", 0.24, () => {
    const m = `<circle r="66" fill="none" stroke="#c99b45" stroke-width="2"/>` + ring(16, fill("M0-50C-8-56-7-66 0-74 7-66 8-56 0-50Z", "#c99b45"))
      + ring(12, fill("M0-26C-10-34-9-46 0-52 9-46 10-34 0-26Z", "#7d5bb0")) + ring(12, line("M0-30V-44", "#e9d5a5", 1.5))
      + ring(8, fill("M0-8C-7-14-6-22 0-27 6-22 7-14 0-8Z", "#c99b45")) + dot(0, 0, 6, "#e9d5a5");
    return at(100, 100, m) + at(0, 0, ring(8, fill("M0-6C-8-14-6-26 0-32 6-26 8-14 0-6Z", "#7d5bb0")) + dot(0, 0, 7, "#c99b45"));
  }],
  ["zellige", "Moroccan Zellige", "Ornamental", "#f2ede0", 0.17, () => {
    const star = "M0-46L13-32 32-32 32-13 46 0 32 13 32 32 13 32 0 46-13 32-32 32-32 13-46 0-32-13-32-32-13-32Z";
    const s = (c: string) => fill(star, c) + at(0, 0, fill(star, "#f2ede0"), 0, 0.66) + at(0, 0, fill(star, "#d29b3a"), 22.5, 0.42) + dot(0, 0, 5, c);
    const link = fill("M0-20L20 0 0 20-20 0Z", "#0f6a72");
    return [[50, 50, "#14417a"], [150, 50, "#0f6a72"], [50, 150, "#0f6a72"], [150, 150, "#14417a"]].map(([x, y, c]) => at(+x, +y, s(String(c)))).join("")
      + [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => at(x, y, link)).join("");
  }],
  ["baroque", "Baroque Scroll", "Ornamental", "#141210", 0.27, () => {
    const curl = line("M0 90C-6 50-54 54-54 18-54-12-14-14-14 12-14 30-38 28-36 14", "#c99a3c", 6) + line("M-20 48C-34 60-50 62-62 54", "#c99a3c", 4)
      + fill("M-54 18C-72 8-74-12-64-24-62-8-50-2-54 18Z", "#e7c77a") + fill("M-14 12C-12-10-24-24-38-26-32-14-26-4-14 12Z", "#c99a3c");
    const wing = fill("M0-10C-26-14-32-32-26-46-14-38-6-26 0-10Z", "#c99a3c");
    const m = mirrored(curl + wing) + fill("M0-14C-16-30-10-50 0-62 10-50 16-30 0-14Z", "#e7c77a") + dot(0, -4, 6, "#e7c77a");
    return at(50, 70, m, 0, 0.85) + at(150, 170, m, 0, 0.85);
  }],
  /* ── Geometric ── */
  ["deco", "Art Deco Fan", "Geometric", "#0c3a3a", 0.18, () => {
    const fan = `<circle r="50" fill="#0c3a3a" stroke="#d3ac5b" stroke-width="3"/>` + range(9).map((i) => line("M0 0V-46", "#d3ac5b", 1.8, `transform="rotate(${-80 + i * 20})"`)).join("")
      + `<circle r="24" fill="#0c3a3a" stroke="#d3ac5b" stroke-width="2.4"/><circle r="12" fill="#d3ac5b"/>`;
    return range(6).map((r) => range(4).map((c) => at(c * 100 - (r % 2 ? 50 : 100), r * 50 - 0, fan)).join("")).join("");
  }],
  ["cubes", "Tumbling Blocks", "Geometric", "#2b3442", 0.16, () => {
    // 4 × 4 cubes; the tile is slightly squashed so it repeats on a square.
    const w = 25, h = 100 / 6;
    return range(6).flatMap((r) => range(6).map((c) => {
      const x = c * 50 - (r % 2 ? 25 : 0) - 0, y = r * 50 - 25;
      return at(x, y, fill(`M0 0L${w} ${-h} 0 ${-2 * h} ${-w} ${-h}Z`, "#c7ccd3") + fill(`M0 0L${w} ${-h}V${h}L0 ${2 * h}Z`, "#56657a") + fill(`M0 0L${-w} ${-h}V${h}L0 ${2 * h}Z`, "#2b3442"));
    })).join("");
  }],
  ["shippo", "Interlocking Rings", "Geometric", "#6f1d1b", 0.13, () =>
    range(5).flatMap((r) => range(5).map((c) => `<circle cx="${c * 50}" cy="${r * 50}" r="35.4" fill="none" stroke="#e6b98c" stroke-width="3"/>` + at(c * 50 + 25, r * 50, fill("M0-6L6 0 0 6-6 0Z", "#e6b98c")))).join("")],
  ["argyle", "Highland Argyle", "Geometric", "#2f3b2f", 0.18, () =>
    fill("M100 0L150 100 100 200 50 100Z", "#8a3b2a") + fill("M0 0L50 100 0 200-50 100Z", "#c8a15a") + fill("M200 0L250 100 200 200 150 100Z", "#c8a15a")
    + line("M50 0L150 200M150 0L50 200M-50 0L50 200M250 0L150 200", "#efe6cf", 2, `stroke-dasharray="7 6"`)],
  ["keys", "Greek Key", "Geometric", "#10203d", 0.12, () =>
    [0, 100].map((y) => [0, 100].map((x) => at(x, y, line("M0 78H84V14H22V56H60V36H44", "#dfe5ee", 8, `style="stroke-linejoin:miter;stroke-linecap:square"`)) + line(`M${x} ${y + 94}H${x + 100}`, "#b8924b", 3)).join("")).join("")],
  ["op-art", "Optical Wave", "Geometric", "#f4f1ea", 0.2, () =>
    range(10).map((i) => `<path d="M${i * 20} 0C${i * 20 + 30} 33 ${i * 20 + 30} 67 ${i * 20} 100S${i * 20 - 30} 167 ${i * 20} 200" fill="none" stroke="#17181c" stroke-width="9"/>`).join("")],
  ["terrazzo", "Terrazzo", "Geometric", "#e9e2d8", 0.24, () => {
    const next = random(77);
    const colours = ["#c0573a", "#2f5d62", "#dda63a", "#33323a", "#a9b7ae", "#d9978a"];
    return scatter(64, 20, 41).map(([x, y], i) => {
      const n = 4 + (i % 3), size = 6 + next() * 9;
      const pts = range(n).map((k) => { const a = (k / n) * 6.283 + next() * 0.7, r = size * (0.7 + next() * 0.5); return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; });
      return at(x, y, fill(`M${pts.join("L")}Z`, colours[i % 6]));
    }).join("");
  }],
  /* ── Classic ── */
  ["polka", "Navy Polka Dot", "Classic", "#13213f", 0.11, () =>
    [[50, 50], [150, 50], [0, 100], [100, 100], [50, 150], [150, 150], [0, 0], [100, 0]].map(([x, y]) => dot(x, y, 15, "#f3efe4")).join("")],
  ["regimental", "Regimental Stripe", "Classic", "#152a4a", 0.2, () =>
    [-200, -100, 0, 100, 200].map((x) => `<path d="M${x} 200L${x + 200} 0" stroke="#8e1b2d" stroke-width="26"/><path d="M${x + 24} 200L${x + 224} 0" stroke="#e8c15b" stroke-width="5"/><path d="M${x - 24} 200L${x + 176} 0" stroke="#e8c15b" stroke-width="5"/>`).join("")],
  ["houndstooth", "Houndstooth", "Classic", "#efe9dc", 0.15, () =>
    // Woven as the real cloth is: four dark and four light threads each way in a 2/2 twill.
    grid(24, (x, y, c, r) => ((c - r + 24) % 4 < 2 ? c : r) % 8 < 4 ? `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="8.6" height="8.6" fill="#3a2c26"/>` : "")],
  ["tartan", "Black Watch Tartan", "Classic", "#12372f", 0.24, () => {
    const bands: [number, number, string][] = [[0, 34, "#0e1d3d"], [44, 8, "#0a1216"], [62, 8, "#0a1216"], [84, 32, "#0e1d3d"], [138, 8, "#0a1216"], [158, 26, "#0a1216"], [98, 4, "#c8a03e"], [16, 3, "#a8332f"]];
    return bands.map(([p, w, c]) => `<rect x="${p}" width="${w}" height="200" fill="${c}" opacity=".78"/>`).join("") + bands.map(([p, w, c]) => `<rect y="${p}" width="200" height="${w}" fill="${c}" opacity=".6"/>`).join("");
  }],
  ["foulard", "Silk Foulard", "Classic", "#6b4a1d", 0.13, () => {
    const m = fill("M0-22L22 0 0 22-22 0Z", "#f0e2bd") + fill("M0-14L14 0 0 14-14 0Z", "#7d1f2a") + dot(0, 0, 4.5, "#f0e2bd");
    return [[50, 50], [150, 150]].map(([x, y]) => at(x, y, m)).join("") + [[150, 50], [50, 150]].map(([x, y]) => at(x, y, ring(4, fill("M0-2C-6-8-5-15 0-18 5-15 6-8 0-2Z", "#d9b566")))).join("");
  }],
  ["candy", "Shirting Stripe", "Classic", "#eef0ee", 0.14, () =>
    range(4).map((i) => `<rect x="${i * 50}" width="20" height="200" fill="#7b2740"/><rect x="${i * 50 + 32}" width="4" height="200" fill="#2d5b52"/>`).join("")],
  /* ── Pictorial ── */
  ["seigaiha", "Seigaiha Wave", "Pictorial", "#10335a", 0.16, () => {
    const wave = [48, 36, 24, 12].map((r, i) => `<circle r="${r}" fill="${i % 2 ? "#e9eef2" : "#10335a"}" stroke="#e9eef2" stroke-width="2.5"/>`).join("");
    return range(12).map((r) => range(4).map((c) => at(c * 100 - (r % 2 ? 50 : 100), r * 25, wave)).join("")).join("");
  }],
  ["constellation", "Night Sky", "Pictorial", "#0b1030", 0.32, () => {
    const star = fill("M0-10L2-2 10 0 2 2 0 10-2 2-10 0-2-2Z", "#f6e3ae");
    const chart = (p: number[][]) => line("M" + p.map((q) => q.join(" ")).join("L"), "#8c9ad0", 1.2, `stroke-dasharray="3 4"`) + p.map(([x, y], i) => at(x, y, star, 0, i % 2 ? 0.65 : 1)).join("");
    return chart([[20, 40], [48, 26], [74, 44], [92, 74], [126, 80], [132, 48], [98, 40]]) + chart([[60, 130], [84, 156], [70, 184], [112, 176], [150, 150], [178, 164]])
      + at(166, 34, fill("M0-20A20 20 0 1 0 17 11 16 16 0 1 1 0-20Z", "#f6e3ae")) + scatter(56, 13, 91).map(([x, y, r]) => dot(x, y, 0.7 + r * 1.1, "#c9d2f5")).join("");
  }],
  ["himalaya", "Himalayan Peaks", "Pictorial", "#1f3a4a", 0.24, () => {
    // Each range runs edge to edge and hides the foot of the one behind it.
    const east = (c: string) => fill("M-1 110V44L38 0 62 34 96-22 132 38 158 10 201 44V110Z", c)
      + fill("M38 0L20 21 32 17 40 25 51 18ZM96-22L74 14 88 7 97 19 108 9 121 20ZM158 10L144 25 157 22 171 22Z", "#f7f8f6");
    const west = (c: string) => fill("M-1 110V30L14 20 50 48 92 6 118 36 148-14 201 30V110Z", c)
      + fill("M92 6L74 24 86 20 94 28 106 22ZM148-14L128 19 141 11 150 23 160 11 175 9Z", "#f7f8f6");
    return east("#a9bcc4") + at(0, 50, west("#6f8d9b")) + at(0, 100, east("#3f6274")) + at(0, 150, west("#1f3a4a"));
  }],
  ["cranes", "Flying Cranes", "Pictorial", "#b8392f", 0.28, () => {
    const crane = fill("M-6 4C-26-10-34-34-60-46-40-46-24-38-14-26-18-38-22-46-32-56-10-46 2-26 8-4 26-10 44-8 66-22 54 0 32 10 12 12 0 16-22 20-34 32-30 20-18 10-6 4Z", "#fbf4e6")
      + fill("M-60-46C-46-42-36-34-28-22L-36-26ZM-32-56C-20-46-10-34-6-22L-14-28Z", "#1d1d22") + line("M10 4C30 2 44-4 58 4L74 2", "#fbf4e6", 3.4) + dot(59, 3, 3.6, "#1d1d22");
    const cloud = line("M-34 0H26M-22 9H40M-10-9H14", "#e7a24e", 3);
    return at(66, 74, crane, -8, 0.9) + at(150, 168, crane, 14, 0.74) + at(156, 44, cloud) + at(48, 158, cloud, 0, 0.9);
  }],
  ["peacock", "Peacock Feather", "Pictorial", "#062a30", 0.2, () => {
    const f = range(13).map((i) => line("M0 60Q0 0 0-52", "#1d7f6d", 1.6, `transform="rotate(${-42 + i * 7} 0 60)"`)).join("") + `<ellipse cy="-8" rx="27" ry="35" fill="#1a9c86"/><ellipse cy="-4" rx="20" ry="27" fill="#d9a53a"/><ellipse cy="0" rx="14" ry="19" fill="#1764a8"/>` + fill("M0 16C-13 8-11-10-5-12L0-5 5-12C11-10 13 8 0 16Z", "#0b1746") + line("M0 34V96", "#d9a53a", 2);
    return at(50, 56, f) + at(150, 156, f);
  }],
  ["swallows", "Swallows", "Pictorial", "#cfe0e6", 0.25, () => {
    const s = fill("M0 0C-14-14-34-20-54-14-36-10-24-2-16 8-20 18-28 28-40 36-24 32-12 24-4 14L6 34 8 14C22 10 34 0 42-14 30-8 20-8 12-6 10-10 4-8 0 0Z", "#1d2f52") + fill("M-14 8C-6 8 2 10 8 14L-4 14Z", "#c2513f");
    return [[56, 50, 0, 0.9], [152, 30, 40, 0.6], [150, 128, -28, 0.95], [48, 156, 70, 0.65]].map(([x, y, r, z]) => at(x, y, s, r, z)).join("");
  }],
  ["cards", "High Roller", "Pictorial", "#15151a", 0.17, () => {
    const heart = fill("M0 22C-34-4-22-26-8-22-3-20 0-14 0-12 0-14 3-20 8-22 22-26 34-4 0 22Z", "#c02a38"), diamond = fill("M0-26L18 0 0 26-18 0Z", "#c02a38");
    const stem = fill("M0 4L8 26H-8Z", "#ece6d8");
    const spade = fill("M0-26C34 0 22 20 8 16 3 14 0 10 0 8 0 10-3 14-8 16-22 20-34 0 0-26Z", "#ece6d8") + stem;
    const club = dot(0, -12, 10, "#ece6d8") + dot(-11, 4, 10, "#ece6d8") + dot(11, 4, 10, "#ece6d8") + stem;
    return at(50, 50, heart) + at(150, 50, spade) + at(50, 150, club) + at(150, 150, diamond) + [[100, 100], [0, 0], [100, 0], [0, 100]].map(([x, y]) => at(x, y, fill("M0-6L6 0 0 6-6 0Z", "#b8924b"))).join("");
  }],
  /* ── Plain ── */
  ["ivory-silk", "Ivory Silk Twill", "Plain", "#e6dcc6", 0.06, () => range(11).map((i) => line(`M${i * 40 - 200} 200L${i * 40} 0`, "#d3c6aa", 9)).join("")],
  ["claret", "Claret Herringbone", "Plain", "#5a1322", 0.08, () => range(5).flatMap((c) => range(12).map((r) => line(`M${c * 50} ${r * 25 - 50 + (c % 2 ? 40 : 0)}l50 ${c % 2 ? -40 : 40}`, "#7d2335", 8))).join("")],
];

/** Seamless tile: drawing the motifs in the eight neighbouring tiles carries them over the edges. */
export function patternTile(hex: string, motifs: string, repeats = 1) {
  const size = T * repeats;
  const steps = range(repeats + 2).map((i) => (i - 1) * T);
  const copies = steps.flatMap((x) => steps.map((y) => `<use href="#m" x="${x}" y="${y}"/>`)).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="512" height="512"><defs><g id="m">${motifs}</g></defs><rect width="${size}" height="${size}" fill="${hex}"/>${copies}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const LININGS: Lining[] = ART.map(([id, name, category, hex, repeat, draw]) =>
  ({ id, name, category, hex, repeat, image: patternTile(hex, draw()) }));

export const LINING_CATEGORIES = Array.from(new Set(LININGS.map((l) => l.category)));

export const isLining = (id?: string): id is string => LININGS.some((l) => l.id === id);
export const getLining = (id?: string): Lining => LININGS.find((l) => l.id === id) ?? LININGS[0];
