import type { GarmentTemplate } from "@/lib/garments";
import type { PreparedGarment } from "./GarmentCanvas";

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

/** A stitched seam: a fine groove, the soft dip around it and a lit edge beside it. `x` is the signed distance from the seam. */
const seam = (x: number, depth = 1) =>
  1 - depth * (0.42 * bump(x, 0, 0.0034) + 0.1 * bump(x, 0, 0.014)) + depth * 0.09 * bump(x, 0.008, 0.005);

// Where the body meets the sleeve, and the seams of the back panels.
const jacketBody: Point[] = [[0.1, 0.4], [0.2, 0.36], [0.36, 0.318], [0.5, 0.302], [0.7, 0.31], [1, 0.318]];
const jacketPanel: Point[] = [[0.25, 0.345], [0.33, 0.262], [0.5, 0.205], [0.75, 0.214], [1, 0.228]];
const VENT = 0.75;

type Paint = { shade: number; keep: number; metal?: number };

/** Modelled light at a point, and how much of the photograph's own light to keep there. `side` is -1 or 1. */
function light(template: GarmentTemplate, d: number, v: number, side: number, hem: number): Paint {
  if (template.piece === "jacket") {
    const edge = along(jacketBody, v);
    const keep = v < 0.1 ? 0 : smooth(edge - 0.008, edge + 0.008, d);
    const t = Math.min(1, d / Math.max(0.2, v < 0.1 ? 0.42 : edge));
    const x = d * side;
    let s = 1.03 - 0.34 * t ** 5;
    s += 0.1 * bump(d, 0.17, 0.09) * bump(v, 0.23, 0.12); // shoulder blades
    s -= 0.07 * bump(d, 0, 0.05) * bump(v, 0.3, 0.16);
    s -= 0.09 * bump(v, 0.5, 0.07); // waist
    s += 0.07 * bump(v, 0.68, 0.1) * bump(d, 0.1, 0.1); // seat
    s += 0.045 * Math.sin(x * 31 + v * 9) * bump(v, 0.5, 0.13) + 0.03 * Math.sin(x * 17 - v * 13); // cloth easing over the waist
    s *= 1 - 0.12 * smooth(0.8, 1, v);

    const collar = 0.082 - 0.95 * d * d;
    if (d < 0.175) {
      if (v < collar) s = 1.1 - 0.16 * smooth(0, collar, v) - 0.25 * smooth(0.1, 0.18, d);
      else s *= 1 - 0.42 * Math.exp(-(v - collar) / 0.012) * (1 - smooth(0.13, 0.172, d)); // shadow under the collar
      s *= 1 - 0.45 * bump(v, collar, 0.0028);
    }
    if (v > collar) s *= seam(x);
    if (v > 0.25) {
      const panel = along(jacketPanel, v);
      if (v < VENT) s *= seam(d - panel, 0.85);
      else {
        // double vents: the centre flap lies over the side panel and throws a shadow on it
        const out = d - panel;
        const open = smooth(VENT, VENT + 0.05, v);
        s *= 1 - 0.62 * bump(out, 0.001, 0.0045);
        if (out > 0) s *= 1 - 0.38 * open * Math.exp(-out / 0.016);
        else s *= 1 + 0.08 * open * bump(out, -0.008, 0.006);
      }
    }
    s *= 1 - 0.34 * bump(v, hem + 0.006, 0.005);
    return { shade: s, keep };
  }

  if (template.piece === "waistcoat") {
    const t = d / 0.48;
    const x = d * side;
    let s = 1.05 - 0.36 * t ** 3;
    s += 0.09 * bump(d, 0.22, 0.12) * bump(v, 0.27, 0.13);
    s -= 0.06 * bump(d, 0, 0.07) * bump(v, 0.3, 0.2);
    s -= 0.07 * bump(v, 0.64, 0.07);
    s += 0.04 * Math.sin(x * 23 + v * 8) * bump(v, 0.62, 0.15);
    s *= seam(x);
    if (v > 0.3) s *= seam(d - along([[0.3, 0.46], [0.45, 0.31], [0.66, 0.255], [1, 0.28]], v), 0.8);
    s *= 1 - 0.3 * bump(v, 0.035 * (1 - (d / 0.23) ** 2) + 0.014, 0.004) * (d < 0.23 ? 1 : 0); // neck facing stitch

    // cinch strap, gathered by a buckle at the centre
    const mid = 0.665 - 0.012 * smooth(0, 0.3, d);
    const half = 0.017;
    let metal = 0;
    if (d < 0.262) {
      const off = Math.abs(v - mid);
      if (off < half) s = s * 0.4 + 0.66 - 0.12 * bump(off, half, 0.004);
      else s *= 1 - 0.38 * Math.exp(-(off - half) / (v > mid ? 0.009 : 0.004));
      s *= 1 - 0.4 * bump(off, half, 0.0022);
      s *= 1 - 0.1 * Math.max(0, Math.sin(d * 190)) * bump(d, 0.07, 0.03);
      const bx = Math.abs(d - 0) / 0.043, by = off / 0.026;
      const ring = Math.max(bx, by);
      if (ring < 1 && ring > 0.72) metal = 1.15 - 0.35 * (v > mid ? 1 : 0);
      if (d < 0.0045 && off < 0.02) metal = 1;
    }
    s *= 1 - 0.34 * bump(v, hem + 0.01, 0.005);
    return { shade: s, keep: 0, metal };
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
  let s = 1.02 - 0.3 * (d / 0.48) ** 3.4;
  s += 0.13 * bump(d, 0.22, 0.13) * bump(v, 0.165, 0.065);
  s -= 0.15 * bump(d, 0, 0.06) * smooth(0.06, 0.2, v);
  s -= 0.1 * bump(v, 0.262 + 0.05 * d, 0.014) * bump(d, 0.15, 0.13); // under the seat
  if (v > 0.045) s *= seam(x, 1.15);
  if (v > 0.042 && v < 0.115) s *= seam(d - 0.235, 0.8 * (1 - smooth(0.08, 0.115, v))); // dart
  s *= 1 - 0.5 * bump(v, 0.042, 0.0016) - 0.16 * bump(v, 0.046, 0.005); // waistband
  let metal = 0;
  if (d > 0.125 && d < 0.355) {
    // jetted pocket with its button
    s *= 1 - 0.55 * bump(v, 0.128, 0.0014) + 0.1 * bump(v, 0.125, 0.0014) - 0.2 * bump(v, 0.1325, 0.002);
  }
  if (Math.hypot(d - 0.24, (v - 0.1395) * 3) < 0.0125) metal = 0.62;
  if (template.id !== "side-adjuster" && template.silhouette?.sourceId !== "side-adjuster" && v < 0.05) {
    for (const at of [0, 0.3]) {
      const off = Math.abs(d - at);
      if (off < 0.013) s = s * 0.3 + 0.8 - 0.3 * bump(off, 0.013, 0.004);
      else s *= 1 - 0.3 * Math.exp(-(off - 0.013) / 0.007);
    }
  }
  return { shade: s, keep: smooth(0.24, 0.33, v), metal };
}

/** `length`: how far down the front's bounding box the back reaches. */
type Back = { prep: PreparedGarment; length: number };
const cache = new WeakMap<PreparedGarment, Back>();

export function prepareBack(front: PreparedGarment, template: GarmentTemplate): Back {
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

  let left = w, right = 0, top = h, bottom = 0;
  for (let i = 0; i < n; i++) {
    if (outline(i) < 128) continue;
    const x = i % w, y = (i - x) / w;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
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
      const mirrored = left + right - x;
      const from = mirrored < 0 || mirrored >= w ? -1 : y * w + mirrored;

      let alpha = from < 0 ? 0 : outline(from);
      if (piece === "jacket") {
        // Close the front opening, from the collar down to the hem.
        if (d < 0.14 && v > 0.012 + 0.6 * d * d && v < 0.6) alpha = 255;
        if (d < 0.27 && v >= 0.5) alpha = 255;
        else if (d < 0.34 && v > 0.45 && v < 0.7) alpha = Math.min(alpha, outline(i)); // a pocket flap can stick out on one side
        if (v > 0.92) alpha = Math.min(alpha, 255 * Math.min(1, Math.max(0, (hem + 0.008 * (1 - (d / 0.32) ** 2) - v) * bh + 0.5)));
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
      if (paint.keep > 0 && from >= 0) {
        let photo = front.shadeMult[from];
        let glow = front.ridgeSheen[from];
        let shift = -front.foldShiftX[from];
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
      if (paint.metal) {
        back.buttonAlpha[i] = 255;
        back.rawLum[i] = (template.cutoutWhiteBg ? 52 : 85) * paint.metal;
        back.source.fill(150 * paint.metal, i * 4, i * 4 + 3);
      }
      back.shadeMult[i] = Math.max(0.14, Math.min(1.5, shade));
      back.ridgeSheen[i] = sheen;
      back.foldShiftX[i] = fold;
    }
  }
  // Soften the outline: the cut-outs have a hard, stepped edge.
  const hard = back.bgAlpha;
  const soft = new Uint8ClampedArray(hard);
  for (let y = Math.max(2, top - 2); y <= Math.min(h - 3, bottom + 2); y++) {
    for (let x = Math.max(2, left - 2); x <= Math.min(w - 3, right + 2); x++) {
      const i = y * w + x;
      if (hard[i] === hard[i - 2] && hard[i] === hard[i + 2] && hard[i] === hard[i - 2 * w] && hard[i] === hard[i + 2 * w]) continue;
      let sum = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) sum += hard[i + dy * w + dx];
      soft[i] = 255 * smooth(0.3, 0.9, sum / 25 / 255);
    }
  }
  back.bgAlpha = soft;

  const result = { prep: back, length: piece === "jacket" ? hem + 0.008 : piece === "waistcoat" ? hem + 0.012 : 1 };
  cache.set(front, result);
  return result;
}
