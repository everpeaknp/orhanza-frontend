import type { GarmentTemplate } from "@/lib/garments";
import { boxBlur, type PreparedGarment } from "./GarmentCanvas";

/**
 * The back of a garment. There are no back photographs, so this turns a prepared front into a prepared back and lets the normal
 * compositor dress it: same cloth scale, light and sheen as the front. The photo's own light is kept wherever front and back look
 * alike (sleeves, trouser legs, shirt folds); lapels, plackets, pockets and buttons are replaced with modelled light and back seams.
 *
 * Geometry is in fractions of the garment's bounding box: d = distance from the centre line (0 → 0.5), v = top → bottom.
 */
type Point = [v: number, d: number];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x: number, at: number, r: number) => Math.exp(-(((x - at) / r) ** 2));

/** Smooth curve through hand-placed points (cubic Hermite, so there are no kinks at the points). */
function along(line: Point[], v: number) {
  const last = line.length - 1;
  if (v <= line[0][0]) return line[0][1];
  if (v >= line[last][0]) return line[last][1];
  let i = 1;
  while (v > line[i][0]) i++;
  const slope = (k: number) => {
    const a = line[Math.max(0, k - 1)], b = line[Math.min(last, k + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const [v0, d0] = line[i - 1], [v1, d1] = line[i];
  const span = v1 - v0, t = (v - v0) / span, t2 = t * t, t3 = t2 * t;
  return d0 * (2 * t3 - 3 * t2 + 1) + slope(i - 1) * span * (t3 - 2 * t2 + t)
    + d1 * (3 * t2 - 2 * t3) + slope(i) * span * (t3 - t2);
}

// Where the body meets the sleeve, and the seams of the back panels: out of the lower armhole, then down the side.
const jacketBody: Point[] = [[0.1, 0.4], [0.2, 0.36], [0.36, 0.318], [0.5, 0.302], [0.7, 0.31], [1, 0.318]];
const jacketPanel: Point[] = [[0.32, 0.33], [0.37, 0.283], [0.44, 0.255], [0.54, 0.24], [0.7, 0.246], [1, 0.262]];
const VENT = 0.76;
// The sides of a waistcoat, and the seams that shape its back out of the armholes.
const vestBody: Point[] = [[0.05, 0.5], [0.3, 0.468], [0.42, 0.481], [0.58, 0.442], [0.7, 0.442], [0.88, 0.47], [1, 0.48]];
const vestPanel: Point[] = [[0.3, 0.47], [0.36, 0.408], [0.46, 0.342], [0.6, 0.302], [0.75, 0.3], [1, 0.318]];
/** Waistcoats and trousers are narrower than a coat with its sleeves: this keeps their seams the same thickness. */
const NARROW = 0.61;

/** A pressed seam, as crisp as the darts in the front photographs: a hairline with a lit edge. */
const pressed = (x: number, depth = 1) =>
  1 - depth * (0.27 * bump(x, 0, 0.0017) + 0.07 * bump(x, 0, 0.007)) + depth * 0.05 * bump(x, 0.0045, 0.003);

/** Hand pick stitching, `off` from its line and `run` along it. */
const picked = (off: number, run: number) => 1 - 0.17 * bump(off, 0, 0.0016) * smooth(0.1, 0.7, Math.sin(run * 560));

/** `metal`: brightness of a buckle or button here, and `cover`: how much of the pixel it fills. */
type Paint = { shade: number; keep: number; metal?: number; cover?: number };

/** Modelled light at a point, and how much of the photograph's own light to keep there. `side` is -1 or 1. */
function light(template: GarmentTemplate, d: number, v: number, side: number, hem: number): Paint {
  if (template.piece === "jacket") {
    const edge = along(jacketBody, v);
    const keep = v < 0.1 ? 0 : smooth(edge - (0.035 - 0.027 * smooth(0.28, 0.39, v)), edge + 0.008, d);
    const x = d * side;
    // The light itself is measured from the photograph (see `clothLight`); this only adds the shape of a back.
    let s = 1;
    s += 0.05 * bump(d, 0.15, 0.1) * bump(v, 0.24, 0.12); // shoulder blades
    s -= 0.06 * bump(d, 0, 0.05) * bump(v, 0.38, 0.2); // hollow of the spine
    s -= 0.05 * bump(v, 0.52, 0.08); // waist
    s += 0.05 * bump(v, 0.7, 0.1) * bump(d, 0.12, 0.1); // seat

    // The collar lies flat round the neck and rolls over the shoulders.
    const collar = 0.064 - 0.35 * d * d;
    if (d < 0.2) {
      if (v < collar) {
        s = 1.1 + 0.08 * bump(v, 0.016, 0.012) - 0.08 * smooth(0.02, 0.064, v) - 0.28 * smooth(0.08, 0.19, d);
        s *= picked(v - collar + 0.0065, x);
      } else s *= 1 - 0.4 * Math.exp(-(v - collar) / 0.005) - 0.12 * Math.exp(-(v - collar) / 0.02);
      s *= 1 - 0.45 * bump(v, collar, 0.0016);
    }
    if (v > collar) s *= pressed(x);
    if (v > 0.32) {
      const out = d - along(jacketPanel, v);
      if (v < VENT) s *= pressed(out, 0.9);
      else {
        // Double vents: the back lies over the side panel, with a stitched edge and a shadow that widens to the hem.
        const open = smooth(VENT, 1, v);
        s *= 1 - (0.3 + 0.25 * open) * bump(out, 0.0008, 0.0019 + 0.0012 * open);
        if (out > 0) s *= 1 - (0.1 + 0.25 * open) * Math.exp(-out / (0.004 + 0.007 * open));
        else s *= picked(out + 0.0075, v);
      }
    }
    s *= 1 - 0.2 * bump(v, hem + 0.004, 0.004);
    return { shade: s, keep };
  }

  if (template.piece === "waistcoat") {
    const x = d * side;
    let s = 1;
    s += 0.05 * bump(d, 0.24, 0.14) * bump(v, 0.25, 0.13); // shoulder blades
    s -= 0.06 * bump(d, 0, 0.08) * bump(v, 0.4, 0.22); // hollow of the spine
    s *= pressed(x * NARROW);
    if (v > 0.3) s *= pressed((d - along(vestPanel, v)) * NARROW, 0.9);
    if (d < 0.23) s *= picked((v - 0.035 * (1 - (d / 0.23) ** 2) - 0.012) * 0.8, x * NARROW); // neck facing

    // Cinch strap, sewn into the side seams and gathered by a buckle at the centre.
    const reach = along(vestPanel, 0.665);
    const mid = 0.665 - 0.01 * smooth(0, 0.3, d);
    const half = 0.0155 - 0.0015 * smooth(0.03, 0.2, d);
    let metal = 0, cover = 0;
    if (d < reach) {
      const off = Math.abs(v - mid), below = v > mid;
      if (off < half) {
        s = 1.05 + 0.05 * smooth(half, -half, v - mid) - 0.1 * smooth(0.6, 1, off / half);
        s *= picked((off - half + 0.0042) * 0.8, x * NARROW);
        s *= 1 - 0.09 * Math.max(0, Math.sin(d * 230 + v * 40)) * bump(d, 0.062, 0.022); // eased into the buckle
      } else {
        s *= 1 - (below ? 0.34 : 0.12) * Math.exp(-(off - half) / (below ? 0.0055 : 0.003));
        // The cloth is drawn in towards the buckle above and below the strap.
        s *= 1 + 0.06 * Math.sin(d * 58 + 0.8) * Math.exp(-(off - half) / 0.035) * (1 - smooth(0.08, 0.24, d));
      }
      s *= 1 - 0.32 * bump(off, half, 0.0014);

      // A slim rectangular slider with rounded corners, lit from above.
      const frame = ((d / 0.034) ** 5 + (off / 0.0225) ** 5) ** 0.2;
      const bar = (frame - 0.76) / 0.24;
      if (bar > 0 && bar < 1) {
        cover = smooth(0, 0.18, bar) * (1 - smooth(0.82, 1, bar));
        metal = 0.55 + (below ? 0.45 : 1.05) * Math.sin(Math.PI * bar) ** 2;
      } else if (d < 0.0052 && off < 0.018) {
        cover = 1 - smooth(0.0034, 0.0052, d);
        metal = 0.6 + 0.8 * bump(x, -0.0012, 0.002);
      }
      if (frame >= 1) s *= 1 - 0.3 * Math.exp(-(frame - 1) / (below ? 0.16 : 0.07));
    }
    s *= 1 - 0.2 * bump(v, hem + 0.008, 0.005);
    return { shade: s, keep: 0, metal, cover };
  }

  if (template.piece === "shirt") {
    const collar = 0.1 - 1.15 * d * d;
    const neck = 1 - smooth(0.2, 0.24, v); // collar and yoke are rebuilt; the body keeps its real folds
    const across = 1 - smooth(0.3, 0.37, d);
    let s = 1.02 - 0.12 * (d / 0.4) ** 2;
    if (d < 0.15) {
      if (v < collar) s = 1.08 - 0.12 * smooth(0, collar, v) - 0.3 * smooth(0.09, 0.15, d);
      else s *= 1 - 0.34 * Math.exp(-(v - collar) / 0.011);
      s *= 1 - 0.34 * bump(v, collar, 0.0026);
    }
    return { shade: s, keep: 1 - neck * across };
  }

  // trousers: the seat is rebuilt, the legs keep their real drape and crease
  const x = d * side;
  const BAND = 0.043;
  let s = 1;
  s += 0.06 * bump(d, 0.22, 0.13) * bump(v, 0.16, 0.06); // fullness of the seat
  s -= 0.1 * bump(d, 0, 0.05) * smooth(0.06, 0.2, v);
  s -= 0.05 * bump(v, 0.255 + 0.05 * d, 0.016) * bump(d, 0.17, 0.12); // under the seat
  s *= pressed(x * NARROW, v > BAND ? 1.15 : 0.8);
  if (v > BAND) {
    s *= pressed((d - 0.235 - 0.05 * (v - BAND)) * NARROW, 0.9 * (1 - smooth(0.075, 0.108, v))); // dart, closing above the pocket
    s *= 1 - 0.28 * Math.exp(-(v - BAND) / 0.0022); // the waistband stands proud of the seat
  } else s *= 1.04 - 0.05 * smooth(0, BAND, v);
  s *= 1 - 0.24 * bump(v, BAND, 0.0011);

  // Double-jetted pocket: two narrow welts, the opening between them, and a bar tack at each end.
  let metal = 0, cover = 0;
  const pocket = v - 0.1285 - 0.004 * (d - 0.24), end = Math.abs(d - 0.24) - 0.108;
  if (end < 0.006 && Math.abs(pocket) < 0.02) {
    const along = 1 - smooth(-0.002, 0.003, end), off = Math.abs(pocket);
    s *= 1 - along * (0.5 * bump(pocket, 0, 0.0009) + 0.2 * bump(off, 0.0042, 0.0008));
    s *= 1 + along * 0.07 * bump(off, 0.0022, 0.0011);
    s *= 1 - along * 0.13 * (pocket > 0.0042 ? Math.exp(-(pocket - 0.0042) / 0.003) : 0);
    s *= 1 - 0.22 * bump(end, 0, 0.0022) * (off < 0.005 ? 1 : 0);
  }
  const bx = (d - 0.24) / 0.0125, by = (v - 0.1395) / 0.0041, button = Math.hypot(bx, by);
  if (button < 1) {
    cover = 1 - smooth(0.82, 1, button);
    metal = 0.62 - 0.22 * by + 0.18 * bump(button, 0.78, 0.14) - (Math.hypot(Math.abs(bx) - 0.22, Math.abs(by) - 0.22) < 0.13 ? 0.3 : 0);
  } else s *= 1 - 0.24 * Math.exp(-(button - 1) / 0.3) * (by > 0 ? 1 : 0.4);

  if (template.id !== "side-adjuster" && template.silhouette?.sourceId !== "side-adjuster" && v < 0.05) {
    for (const at of [0, 0.3]) {
      const off = Math.abs(d - at);
      if (off < 0.0125) s = (1.09 - 0.12 * smooth(0.6, 1, off / 0.0125)) * picked((off - 0.0085) * NARROW, v * 1.8);
      else s *= 1 - 0.2 * Math.exp(-(off - 0.0125) / 0.004);
      s *= 1 - 0.22 * bump(off, 0.0125, 0.0018);
    }
  }
  return { shade: s, keep: smooth(0.21, 0.33, v), metal, cover };
}

/** How to read a piece's photograph: where its cloth is plain enough to measure, and how a shirt's folds fall on it. */
type Study = {
  edge: Point[];
  /** Part of the height the light is measured over, and where the sides start to turn away from it. */
  to: number;
  turn: number;
  /** How far across the light is still broad enough to smooth freely. */
  broad: number;
  plain: (d: number, v: number) => boolean;
  /** A clean patch for the weave, on the wearer's plain side: a double-breasted front has its edge on the other. */
  weave: [d0: number, d1: number, v0: number, v1: number];
  /** Height on the shirt (v → v), how strongly its folds show, and where they fade in and out. */
  drape: { at: (v: number) => number; strength: number; from: number; full: number; until?: [number, number] };
};
const studies = (piece: "jacket" | "waistcoat" | "trousers", hem: number): Study => ({
  jacket: {
    edge: jacketBody, to: 1, turn: 0.36, broad: 0.7,
    plain: (d: number, v: number) => v > 0.17 && v < hem - 0.035 && d > 0.06 && !(d > 0.16 && v > 0.62 && v < 0.77) && !(d > 0.1 && v > 0.23 && v < 0.35),
    weave: [0.1, 0.27, 0.785, hem - 0.05] as Study["weave"],
    drape: { at: (v: number) => 0.02 + 0.87 * v, strength: 0.6, from: 0.17, full: 0.3 }, // suiting is heavier than shirting
  },
  waistcoat: {
    edge: vestBody, to: 1, turn: 0, broad: 0.7,
    plain: (d: number, v: number) => v > 0.1 && v < hem - 0.05 && d > 0.1 && !(d > 0.14 && v > 0.67 && v < 0.83),
    weave: [0.1, 0.3, 0.44, 0.58] as Study["weave"],
    drape: { at: (v: number) => 0.077 + 0.768 * v, strength: 0.6, from: 0.13, full: 0.3 },
  },
  trousers: {
    edge: [[0, 0.46], [0.1, 0.485], [0.2, 0.5], [1, 0.5]] as Point[], to: 0.34, turn: 0, broad: 0.9,
    plain: (d: number, v: number) => v > 0.06 && v < 0.3 && d > 0.1 + 0.5 * Math.max(0, v - 0.2),
    weave: [0.31, 0.395, 0.36, 0.47] as Study["weave"],
    drape: { at: (v: number) => 0.4 + 1.4 * v, strength: 0.42, from: 0.05, full: 0.13, until: [0.22, 0.33] as [number, number] },
  },
}[piece]);

// The side of the body in the shirt photograph the folds are borrowed from.
const shirtBody: Point[] = [[0.2, 0.35], [0.36, 0.293], [0.55, 0.267], [0.75, 0.28], [0.89, 0.31]];

/**
 * Real folds for the back of a garment, taken from a shirt photographed on the same figure. Only the drape is kept: the weave is
 * blurred away, the overall light divided out, and the button placket skipped so the two halves meet at the centre seam.
 */
function drapeFrom(shirt: PreparedGarment, { edge, drape }: Study) {
  const { w, h, bgAlpha, shadeMult } = shirt;
  const { left, right, top, bottom } = bounds(w, h, (i) => bgAlpha[i]);
  const bw = right - left, bh = bottom - top;
  const soft = Math.max(2, Math.round(bw * 0.006)), broad = Math.round(bw * 0.075);
  const folds = boxBlur(boxBlur(shadeMult, w, h, soft), w, h, soft);
  const light = boxBlur(boxBlur(shadeMult, w, h, broad), w, h, broad);
  return (d: number, v: number, side: number) => {
    const across = d / along(edge, v), down = drape.at(v);
    const amount = smooth(drape.from, drape.full, v) * (1 - smooth(0.78, 0.98, across)) * (drape.until ? 1 - smooth(...drape.until, v) : 1);
    if (amount <= 0) return 1;
    const placket = 0.036;
    const x = left + bw * (0.5 + side * (placket + across * (along(shirtBody, down) - placket))), y = top + bh * down;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * w + x0;
    const at = (k: number) => folds[k] / Math.max(0.1, light[k]);
    const fold = (at(i) * (1 - fx) + at(i + 1) * fx) * (1 - fy) + (at(i + w) * (1 - fx) + at(i + w + 1) * fx) * fy;
    return 1 + (Math.max(0.5, Math.min(1.5, fold)) - 1) * drape.strength * amount;
  };
}

/**
 * The studio light on the body of a photographed garment, and the grain of its cloth. The light is averaged over a grid from the
 * plain cloth only (no lapels, pockets, buttons or front edge); gaps are filled from the cloth above and below, then beside.
 */
function clothLight(front: PreparedGarment, left: number, top: number, bw: number, bh: number, study: Study, level: number, gloss: number) {
  const { w, h, shadeMult, ridgeSheen, clothAlpha, lapelAlpha, buttonAlpha } = front;
  const ACROSS = 28, DOWN = 16;
  const { edge: side, to, turn, weave } = study;
  const grid = [0, 1].map(() => ({ shade: new Float32Array(ACROSS * DOWN), sheen: new Float32Array(ACROSS * DOWN), count: new Float32Array(ACROSS * DOWN) }));
  const lapelNear = boxBlur(new Float32Array(lapelAlpha), w, h, Math.round(bw * 0.022));
  const buttonNear = boxBlur(new Float32Array(buttonAlpha), w, h, Math.round(bw * 0.012));
  const plain = (i: number, d: number, v: number) => clothAlpha[i] > 220 && !lapelNear[i] && !buttonNear[i] && study.plain(d, v);
  for (let y = top; y < top + bh * to; y++) {
    const v = (y - top) / bh, edge = along(side, v);
    for (let x = Math.max(0, Math.round(left + bw * (0.5 - edge))); x < w && x <= left + bw * (0.5 + edge); x++) {
      const u = (x - left) / bw - 0.5, d = Math.abs(u), i = y * w + x;
      if (!plain(i, d, v)) continue;
      const cell = Math.min(DOWN - 1, Math.floor((v / to) * DOWN)) * ACROSS + Math.min(ACROSS - 1, Math.floor((d / edge) * ACROSS));
      const g = grid[u < 0 ? 0 : 1];
      g.shade[cell] += shadeMult[i];
      g.sheen[cell] += ridgeSheen[i];
      g.count[cell]++;
    }
  }
  for (const g of grid) {
    for (const map of [g.shade, g.sheen]) {
      const ready = new Uint8Array(ACROSS);
      for (let a = 0; a < ACROSS; a++) {
        const known: number[] = [];
        for (let r = 0; r < DOWN; r++) if (g.count[r * ACROSS + a] > 12) known.push(r);
        if (!known.length) continue;
        ready[a] = 1;
        const values = known.map((r) => map[r * ACROSS + a] / g.count[r * ACROSS + a]);
        for (let r = 0; r < DOWN; r++) {
          let k = known.findIndex((at) => at >= r);
          if (k < 0) k = known.length;
          const t = k > 0 && k < known.length ? (r - known[k - 1]) / (known[k] - known[k - 1]) : 1;
          map[r * ACROSS + a] = (values[k - 1] ?? values[0]) * (1 - t) + (values[k] ?? values[known.length - 1]) * t;
        }
      }
      const from = Array.from(ready.keys()).filter((a) => ready[a]);
      for (let a = 0; a < ACROSS; a++) {
        if (ready[a]) continue;
        const nearest = from.reduce((best, at) => (Math.abs(at - a) < Math.abs(best - a) ? at : best), from[0] ?? a);
        for (let r = 0; r < DOWN; r++) map[r * ACROSS + a] = from.length ? map[r * ACROSS + nearest] : map === g.shade ? level : gloss;
      }
      // Ease the steps between cells: a lot down the cloth, a little across it, where the light turns quickly at the sides.
      for (let pass = 0; pass < (study.broad > 0.8 ? 24 : 10); pass++) {
        const old = map.slice();
        for (let r = 0; r < DOWN; r++) for (let a = 0; a < ACROSS; a++) {
          const up = old[Math.max(0, r - 1) * ACROSS + a], down = old[Math.min(DOWN - 1, r + 1) * ACROSS + a];
          const inner = old[r * ACROSS + Math.max(0, a - 1)], outer = old[r * ACROSS + Math.min(ACROSS - 1, a + 1)];
          const beside = a < ACROSS * study.broad || r < DOWN * turn ? 0.2 : 0.02; // a coat has no side to turn at above the armhole
          map[r * ACROSS + a] = (up + down) * 0.2 + (inner + outer) * beside + old[r * ACROSS + a] * (0.6 - 2 * beside);
        }
      }
    }
  }
  const read = (map: Float32Array, across: number, down: number) => {
    const a = Math.min(ACROSS - 1, Math.max(0, across * ACROSS - 0.5)), r = Math.min(DOWN - 1, Math.max(0, down * DOWN - 0.5));
    const a0 = Math.floor(a), r0 = Math.floor(r), a1 = Math.min(ACROSS - 1, a0 + 1), r1 = Math.min(DOWN - 1, r0 + 1);
    const fa = a - a0, fr = r - r0;
    return (map[r0 * ACROSS + a0] * (1 - fa) + map[r0 * ACROSS + a1] * fa) * (1 - fr) + (map[r1 * ACROSS + a0] * (1 - fa) + map[r1 * ACROSS + a1] * fa) * fr;
  };

  // The grain comes from one clean patch of cloth, reflected back and forth to cover the whole back without a join.
  const base = boxBlur(shadeMult, w, h, 5);
  const fold = (t: number, from: number, to: number) => {
    const span = to - from, m = (((t - from) % (2 * span)) + 2 * span) % (2 * span);
    return from + (m > span ? 2 * span - m : m);
  };
  return (d: number, v: number, half: number) => {
    const across = Math.min(1, d / along(side, v)), own = half < 0 ? 0 : 1;
    const mix = 0.5 + 0.5 * smooth(0, 0.6, across); // both halves meet at the centre seam
    const at = (key: "shade" | "sheen") => read(grid[own][key], across, v / to) * mix + read(grid[1 - own][key], across, v / to) * (1 - mix);
    const gx = Math.round(left + bw * (0.5 + fold(d, weave[0], weave[1]))), gy = Math.round(top + bh * fold(v, weave[2], weave[3]));
    const i = gy * w + gx;
    const grain = clothAlpha[i] > 220 && !buttonNear[i] ? Math.min(1.15, Math.max(0.85, shadeMult[i] / Math.max(0.05, base[i]))) : 1;
    return { shade: at("shade") * grain, sheen: at("sheen") };
  };
}

/** The box a garment fills in its photograph. */
function bounds(w: number, h: number, outline: (i: number) => number) {
  let left = w, right = 0, top = h, bottom = 0;
  for (let i = 0; i < w * h; i++) {
    if (outline(i) < 128) continue;
    const x = i % w, y = (i - x) / w;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return { left, right, top, bottom };
}

/** `length`: how far down the front's bounding box the back reaches. */
type Back = { prep: PreparedGarment; length: number };
const cache = new WeakMap<PreparedGarment, Back>();

/** `shirt`: a photographed shirt whose folds give the other garments their drape. */
export function prepareBack(front: PreparedGarment, template: GarmentTemplate, shirt?: PreparedGarment | null): Back {
  const cached = cache.get(front);
  if (cached) return cached;

  const { w, h } = front;
  const n = w * h;
  const { piece } = template;
  // Cut-outs carry their own outline; other uploads are isolated by the masks drawn in the editor.
  const cutout = template.builtin || template.silhouette;
  const outline = (i: number) => cutout
    ? front.bgAlpha[i]
    : Math.min(front.bgAlpha[i], Math.max(front.clothAlpha[i], front.buttonAlpha[i]));

  const box = bounds(w, h, outline);
  const { top, bottom } = box;
  let { left, right } = box;
  if (piece === "trousers" && bottom > top) {
    // Measure below the waistband, so a side adjuster doesn't push the centre line over.
    const from = Math.round(top + (bottom - top) * 0.08) * w;
    ({ left, right } = bounds(w, h, (i) => (i < from ? 0 : outline(i))));
  }
  if (right <= left || bottom <= top) return { prep: front, length: 1 };
  const bw = right - left, bh = bottom - top;

  // The back hem carries on from the side seams instead of following the cutaway or points of the front.
  let hem = 1;
  if (piece === "jacket" || piece === "waistcoat") {
    const column = Math.round(left + bw * (piece === "jacket" ? 0.215 : 0.07));
    let y = bottom;
    while (y > top && outline(y * w + column) < 128) y--;
    hem = (y - top) / bh;
  }

  // Front pocket flaps stick out at the hips: on the back the side runs straight from above them to below.
  const sideAt = (v: number) => {
    const row = Math.round(top + v * bh) * w, middle = (left + right) / 2;
    let reach = Math.round(bw * 0.22);
    while (reach < bw * 0.4 && outline(row + Math.round(middle - reach)) >= 128 && outline(row + Math.round(middle + reach)) >= 128) reach++;
    return reach;
  };
  const hips = piece === "jacket" ? [sideAt(0.62), sideAt(0.8)] : [0, 0];

  const back: PreparedGarment = {
    ...front,
    source: new Uint8ClampedArray(n * 4),
    bgAlpha: new Uint8ClampedArray(n),
    clothAlpha: new Uint8ClampedArray(n).fill(255), // cloth right past the outline, so its soft edge doesn't blend to black
    lapelAlpha: new Uint8ClampedArray(n),
    lapelAngle: new Float32Array(n),
    buttonAlpha: new Uint8ClampedArray(n),
    rawLum: new Float32Array(front.rawLum),
    shadeMult: new Float32Array(n).fill(0.6),
    ridgeSheen: new Float32Array(n),
    foldShiftX: new Float32Array(n),
  };

  // Match the rebuilt cloth to the brightness of the photographed cloth, so the two meet without a step.
  const lit: number[] = [];
  let glowSum = 0;
  for (let i = 0; i < n; i += 11) {
    if (front.clothAlpha[i] < 200 || front.buttonAlpha[i] || front.lapelAlpha[i]) continue;
    lit.push(front.shadeMult[i]);
    glowSum += front.ridgeSheen[i];
  }
  lit.sort((a, b) => a - b);
  const level = lit[Math.floor(lit.length * 0.68)] ?? 1;
  const gloss = lit.length ? (glowSum / lit.length) * 1.5 : 0;

  const study = piece === "shirt" ? null : studies(piece, hem);
  const studio = study && clothLight(front, left, top, bw, bh, study, level, gloss);
  const drape = study && shirt ? drapeFrom(shirt, study) : null;
  // Start a fresh repeat of the cloth at the centre seam, where the join is hidden.
  const centred = studio ? -((((left + right) / 2 / w / template.repeat) % 1) + 1) % 1 : 0;

  // A small average around a point, for filling cloth in without streaks.
  const near = (map: Float32Array, x: number, y: number) => {
    let sum = 0;
    for (let k = -3; k <= 3; k++) {
      const yy = Math.min(bottom, Math.max(top, y + k * 3));
      sum += map[yy * w + Math.min(w - 1, Math.max(0, Math.round(x + k)))];
    }
    return sum / 7;
  };

  for (let y = Math.max(0, top - 2); y <= Math.min(h - 1, bottom + 2); y++) {
    const v = (y - top) / bh;
    for (let x = Math.max(0, left - 2); x <= Math.min(w - 1, right + 2); x++) {
      const i = y * w + x;
      const u = (x - left) / bw;
      const d = Math.abs(u - 0.5);
      const side = u < 0.5 ? -1 : 1;
      // Garments keep their photographed side, so the studio light stays put when the figure turns round.
      const mirrored = studio ? x : left + right - x;
      const from = mirrored < 0 || mirrored >= w ? -1 : y * w + mirrored;

      let alpha = from < 0 ? 0 : outline(from);
      if (piece === "jacket") {
        // Close the front opening, from the collar down to the hem.
        if (d < 0.14 && v > 0.012 + 0.6 * d * d && v < 0.6) alpha = 255;
        if (d < 0.27 && v >= 0.5) alpha = 255;
        if (d > 0.22 && d < 0.34 && v > 0.62 && v < 0.8) {
          const reach = hips[0] + ((hips[1] - hips[0]) * (v - 0.62)) / 0.18;
          if (d * bw < reach + bw * 0.018) alpha = 255 * Math.min(1, Math.max(0, reach - d * bw + 0.5)); // beyond that is the sleeve
        }
        if (v > 0.92) alpha = Math.min(alpha, 255 * Math.min(1, Math.max(0, (hem + 0.008 * (1 - (d / 0.32) ** 2) - v) * bh + 0.5)));
      } else if (piece === "trousers") {
        // The side adjuster's tab belongs to one side of the front: both ends of the back waistband match.
        const across = left + right - x;
        if (v < 0.055 && across >= 0 && across < w) alpha = Math.min(alpha, outline(y * w + across));
      } else if (piece === "waistcoat") {
        const neck = 0.035 * (1 - (d / 0.23) ** 2);
        if (d < 0.23 && v < 0.6) alpha = Math.max(alpha, 255 * Math.min(1, Math.max(0, (v - neck) * bh + 0.5)));
        if (d < 0.3 && v >= 0.4) alpha = 255;
        if (v > 0.8) alpha = Math.min(alpha, 255 * Math.min(1, Math.max(0, (hem + 0.012 * (1 - (d / 0.5) ** 2) - v) * bh + 0.5)));
      }
      if (alpha <= 0) continue;
      back.bgAlpha[i] = alpha;

      const paint = light(template, d, v, side, hem);
      let shade = paint.shade * level, sheen = gloss * Math.max(0, paint.shade) ** 4, fold = 0;
      if (studio) {
        const lit = studio(d, v, side);
        const form = paint.shade * (drape ? drape(d, v, side) : 1);
        shade = form * lit.shade;
        sheen = lit.sheen * Math.min(1.2, form) ** 3;
      }
      if (paint.keep > 0 && from >= 0) {
        let photo = front.shadeMult[from];
        let glow = front.ridgeSheen[from];
        let shift = studio ? front.foldShiftX[from] : -front.foldShiftX[from];
        if (piece === "shirt") {
          // Heal the button placket from the cloth on either side of it, so folds run straight across.
          const reach = 0.062;
          const heal = 1 - smooth(0.042, reach, d);
          if (heal > 0) {
            const a = left + bw * (0.5 - reach), b = left + bw * (0.5 + reach);
            const t = (u - 0.5 + reach) / (2 * reach);
            photo += (near(front.shadeMult, b, y) * (1 - t) + near(front.shadeMult, a, y) * t - photo) * heal;
            glow += (near(front.ridgeSheen, b, y) * (1 - t) + near(front.ridgeSheen, a, y) * t - glow) * heal;
            shift *= 1 - heal;
          }
          // A chest pocket is only ever on one side: borrow the plain side of the body.
          const pocket = side < 0 ? smooth(0.06, 0.08, d) * (1 - smooth(0.31, 0.33, d)) * smooth(0.26, 0.29, v) * (1 - smooth(0.46, 0.49, v)) : 0;
          if (pocket > 0) {
            photo += (front.shadeMult[i] - photo) * pocket;
            glow += (front.ridgeSheen[i] - glow) * pocket;
            shift += (front.foldShiftX[i] - shift) * pocket;
          }
          const yoke = 0.205 - 0.12 * d * d;
          if (d < 0.36) photo *= 1 - (0.3 * bump(v, yoke, 0.0026) + 0.1 * bump(v, yoke + 0.007, 0.006)) * (1 - smooth(0.33, 0.36, d));
          if (v > yoke) {
            // box pleat under the yoke
            const fade = 1 - smooth(0.27, 0.42, v);
            photo *= 1 - fade * (0.3 * bump(d, 0.03, 0.0035) + 0.14 * bump(d, 0.022, 0.009));
          }
        }
        shade += (photo - shade) * paint.keep;
        sheen += (glow - sheen) * paint.keep;
        fold = shift * paint.keep;
        // Sleeve and cuff buttons show from behind as well.
        if ((piece === "jacket" || piece === "shirt") && d > 0.34) back.buttonAlpha[i] = front.buttonAlpha[from];
        const k = i * 4, f = from * 4;
        for (let c = 0; c < 3; c++) back.source[k + c] = front.source[f + c];
        back.rawLum[i] = front.rawLum[from];
      }
      if (paint.metal && paint.cover) {
        back.buttonAlpha[i] = 255 * paint.cover;
        back.rawLum[i] = (template.cutoutWhiteBg ? 52 : 85) * paint.metal;
        back.source.fill(150 * paint.metal, i * 4, i * 4 + 3);
      }
      back.shadeMult[i] = Math.max(0.14, Math.min(1.5, shade));
      back.ridgeSheen[i] = sheen;
      back.foldShiftX[i] = fold + centred;
    }
  }
  // Smooth the outline: the cut-outs have a stepped edge, which shows as ripples down the long sides.
  const wide = boxBlur(boxBlur(new Float32Array(back.bgAlpha), w, h, 4), w, h, 4);
  if (studio && piece !== "trousers") {
    // The shoulders and collar turn away from the light at the top, as in the photograph.
    for (let y = top; y < top + bh * 0.2; y++) for (let x = left; x <= right; x++) {
      back.shadeMult[y * w + x] *= 1 - 0.18 * (1 - smooth(0.5, 1, wide[y * w + x] / 255)) * (1 - smooth(0.13, 0.2, (y - top) / bh));
    }
  }
  const hard = back.bgAlpha;
  back.bgAlpha = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) {
    const soft = 255 * smooth(0.46, 0.66, wide[i] / 255);
    // Smoothing must not close the narrow top of the split between the legs, where there is no cloth to show.
    const split = piece === "trousers" && Math.abs((i % w) - (left + right) / 2) < bw * 0.05;
    back.bgAlpha[i] = split ? Math.min(soft, hard[i]) : soft;
  }

  const result = { prep: back, length: piece === "jacket" ? hem + 0.008 : piece === "waistcoat" ? hem + 0.012 : 1 };
  cache.set(front, result);
  return result;
}
