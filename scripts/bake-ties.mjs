// Bakes the tie light maps in public/custom-made/ties. Run: node scripts/bake-ties.mjs [shape] [preview folder]
//
// Each tie is modelled as a relief lying on the shirt, then lit from a large overhead softbox with
// real occlusion, so folds, collar and shirt shade each other. Units are pixels of the shirt photographs.
// A map holds three tiles side by side:
//   1. light, gloss, coverage   2. cloth offset u, offset v   3. shadow on the shirt, part (0 blade, 1 knot)
import sharp from "sharp";

const X0 = -150, X1 = 150, Y0 = -24, SS = 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
};
const bump = (x) => Math.exp(-x * x);
const inside = (x, y, poly) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

// Collar leaves, measured from the point where they meet: x is the distance from the centre.
const LEAVES = {
  spread: [[0, 6], [12, 9], [31, 21], [70, 44], [108, 65], [162, 95], [168, -60], [0, -60]],
  // After `paintTie` has eased the leaves apart around the knot.
  button: [[0, 5], [18, 8], [44, 22], [55, 41], [60, 75], [68, 99], [150, -10], [150, -60], [0, -60]],
};

/** A knotted long tie. Every part gives its coverage, height and cloth position. */
function longTie({ top, end, knot, blade, tilt, tip, symmetric }) {
  const half = (y) => {
    const t = clamp(y / knot);
    return mix(top, end, t ** 0.82) + 3 * Math.sin(Math.PI * t) * (symmetric ? 1.4 : 1);
  };
  const lean = (y) => (symmetric ? 0 : 2.5 - 5 * clamp(y / knot));
  const axis = (y) => lean(knot) + 3.2 * Math.sin((y - knot) / 210) + 0.7 * noise(y / 70, 3);
  const body = (y) => {
    const d = Math.max(0, y - knot + 6);
    return mix(end * 0.94, blade, 1 - Math.exp(-((d / (blade * 1.12)) ** 1.35))) + d * 0.008 + 0.8 * noise(y / 45, 9);
  };
  const point = (y) => (tip - y) * 0.98;
  const bladePart = {
    region: 0,
    centre: axis,
    cover: (x, y) => {
      if (y < knot - 16) return -9;
      const a = body(y), b = point(y);
      const w = Math.min(a, b) - 1.6 * bump((a - b) / 5);
      return Math.min(w - Math.abs(x - axis(y)), 99);
    },
    height: (x, y) => {
      const d = Math.max(0, y - knot);
      const w = Math.max(3, Math.min(body(y), point(y)));
      const u = clamp((x - axis(y)) / w, -1, 1);
      const gather = Math.exp(-d / (blade * 1.15));
      // Folds fan out of the knot, so they are straight lines through a point above its opening.
      const fan = (x - axis(y)) / (end * 0.75 + d * 0.55);
      const pillow = 7 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 9));
      const swell = (17 * gather + 5) * (1 - u * u);
      const dimple = 16 * Math.exp(-d / (blade * 1.05)) * bump((fan - 0.03) / 0.27);
      const folds = gather ** 0.8 * (3.6 * bump((fan + 0.52) / 0.17) - 3.2 * bump((fan + 0.86) / 0.15)
        + 3.2 * bump((fan - 0.6) / 0.2) - 3.4 * bump((fan - 0.95) / 0.16) + 0.8 * noise(fan * 4, 2 + d / 140));
      const drape = 1.7 * noise((x + y * 0.22) / 42, y / 150) + 0.9 * noise((x - y * 0.3) / 24 + 7, y / 80);
      // The mouth of the knot presses the cloth back.
      return 5 + pillow + swell - dimple + folds + drape - 9 * Math.exp(-d / 9);
    },
    cloth: (y) => 1 + 0.3 * Math.exp(-Math.max(0, y - knot) / 60),
  };
  const mouth = (x) => {
    const u = clamp((x - lean(knot)) / end, -1.3, 1.3);
    return knot + 4 - 6.5 * u * u + (symmetric ? 0 : 3.4 * u);
  };
  const knotPart = {
    region: 1,
    centre: lean,
    cover: (x, y) => Math.min(half(y) - Math.abs(x - lean(y)), mouth(x) - y),
    height: (x, y) => {
      const t = clamp(y / knot);
      const u = clamp((x - lean(y)) / half(y), -1, 1);
      const round = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.5));
      const lip = clamp((mouth(x) - y) / 8);
      const roll = 7 * Math.sqrt(1 - (1 - lip) ** 2);
      const dip = 5 * smooth(0.55, 1, t);
      // Tension lines run from the upper corners to the mouth, and the wrap overlaps on one side.
      const fan = (x - lean(y)) / (half(y) * 0.9);
      const pull = symmetric
        ? 2.2 * bump((fan + 0.5) / 0.2) + 2.2 * bump((fan - 0.5) / 0.2) - 3 * bump(fan / 0.16) * smooth(0.45, 1, t)
        : 2.6 * bump((fan + 0.42 - 0.3 * t) / 0.18) - 2.8 * bump((fan - 0.12 - 0.35 * t) / 0.13) * smooth(0.1, 0.7, t)
          + 2 * bump((fan - 0.62) / 0.2);
      const overlap = symmetric ? 0 : 1.8 * smooth(-3, 3, (x - lean(y)) + 0.42 * y - top * 0.98);
      const crease = 1.1 * noise((x - y * 0.5) / 40 + 4, (y + x * 0.35) / 19) + 0.5 * noise((x + y) / 17, (x - y) / 40);
      return 11 + 21 * round + roll - dip + pull - overlap + crease;
    },
    cloth: () => 1,
  };
  return { parts: [bladePart, knotPart], tucked: true, bottom: tip + 26 };
}

/** A self-tied bow: a flat end behind and a folded loop in front on each side, pinched by the centre. */
function bowTie({ length, tall, waist, knotW, knotH, curve }) {
  const cy = 27, turn = -0.022;
  const wing = (side, front) => {
    const L = length - (front ? 0 : -6), shift = front ? -2 * side : 5 * side;
    const local = (x, y) => {
      const a = side * x * Math.cos(turn) + side * (y - cy) * Math.sin(turn);
      const b = -x * Math.sin(turn) + (y - cy) * Math.cos(turn);
      const slope = front ? 0.03 * side : -0.05 * side;
      return [a, b - shift * clamp(a / L) - a * slope];
    };
    const half = (a) => {
      const s = clamp(a / L);
      const flare = curve ? smooth(0.02, 0.86, s) ** 0.9 - 0.07 * smooth(0.8, 1, s) : 0.35 + 0.65 * smooth(0, 0.5, s);
      return mix(waist, tall, flare) + 0.8 * noise(a / 20, side * 5 + (front ? 1 : 2));
    };
    const reach = (b) => {
      const v = b / tall;
      return L - (front ? 7 * v * v : curve ? 5 * Math.cos(v * 2.4) - 2 : 1);
    };
    return {
      region: 0,
      centre: () => 0,
      cover: (x, y) => {
        const [a, b] = local(x, y);
        if (a < 0) return -9;
        const p = half(a) - Math.abs(b), q = reach(b) - a, r = 9;
        // Rounded corners.
        return p < r && q < r ? r - Math.hypot(r - p, r - q) : Math.min(p, q);
      },
      height: (x, y) => {
        const [a, b] = local(x, y);
        const h = half(a), v = clamp(b / h, -1, 1), s = clamp(a / L);
        const edge = Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 5));
        const fold = Math.sqrt(clamp((reach(b) - a) / 12) * (2 - clamp((reach(b) - a) / 12)));
        const gather = Math.exp(-Math.max(0, a - knotW * 0.6) / (length * 0.4));
        const fan = b / (waist * 0.8 + Math.max(0, a) * (curve ? 0.42 : 0.24));
        const pleats = gather * (7 * bump((fan + 0.42) / 0.2) - 6.5 * bump((fan - 0.03) / 0.2)
          + 6 * bump((fan - 0.47) / 0.2) - 3.5 * bump((fan + 0.86) / 0.17) - 3 * bump((fan - 0.9) / 0.16)
          + 2 * noise(fan * 4.2, side * 3 + (front ? 0 : 9)));
        const drape = 1.7 * noise(a / 34 + side * 6, b / 17) * smooth(0.25, 0.8, s);
        return front
          ? 15 + edge * (5 + 13 * Math.sin(Math.PI * clamp(s * 0.8 + 0.12)) * (1 - 0.55 * v * v)) + 4 * fold + pleats + drape
          : 5 + 4 * edge + 2 * fold + pleats * 0.5 + drape * 0.8;
      },
      cloth: () => 1,
    };
  };
  const knot = {
    region: 1,
    centre: () => 0,
    cover: (x, y) => {
      const b = y - cy, w = knotW * (1 + 0.1 * (b / knotH) ** 2) + 1.2 * (b / knotH);
      const p = w - Math.abs(x - 0.05 * b), q = knotH - Math.abs(b) - 0.05 * x, r = 9;
      return p < r && q < r ? r - Math.hypot(r - p, r - q) : Math.min(p, q);
    },
    height: (x, y) => {
      const u = clamp(x / (knotW * 1.08), -1, 1), v = clamp((y - cy) / knotH, -1, 1);
      const round = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.8)) * Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 3.4));
      return 25 + 17 * round + 2.6 * bump((u + 0.45 + 0.15 * v) / 0.24) - 3.2 * bump((u - 0.08 + 0.2 * v) / 0.17)
        + 2 * bump((u - 0.52) / 0.24) + 0.8 * noise(x / 7, y / 26);
    },
    cloth: () => 1,
  };
  return { parts: [wing(1, false), wing(-1, false), wing(1, true), wing(-1, true), knot], tucked: false, bottom: cy + tall + 34 };
}

const LONG = {
  classic: { top: 64, end: 34, knot: 104, blade: 72, tip: 776 },
  slim: { top: 53, end: 27, knot: 90, blade: 53, tip: 776 },
  windsor: { top: 80, end: 38, knot: 103, blade: 77, tip: 776, symmetric: true },
};
const SHAPES = {
  ...Object.fromEntries(Object.entries(LONG).flatMap(([id, s]) =>
    Object.keys(LEAVES).map((leaf) => [`${id}-${leaf}`, () => ({
      ...longTie(leaf === "button" ? { ...s, top: Math.min(s.top, 66) } : s), leaf,
    })]))),
  butterfly: () => ({ ...bowTie({ length: 110, tall: 42, waist: 17, knotW: 19, knotH: 23, curve: true }), leaf: "spread" }),
  batwing: () => ({ ...bowTie({ length: 106, tall: 24, waist: 16, knotW: 17, knotH: 20, curve: false }), leaf: "spread" }),
};

// A wide softbox above the camera, a weaker fill all round.
const RAYS = [];
for (let i = 0; i < 150; i++) {
  const z = Math.sqrt((i + 0.5) / 150), r = Math.sqrt(1 - z * z), a = i * 2.399963;
  const d = [Math.cos(a) * r, Math.sin(a) * r, z];
  const box = Math.max(0, d[0] * 0.2 - d[1] * 0.56 + d[2] * 0.8);
  RAYS.push([...d, 0.3 + 2.6 * box ** 5]);
}

export async function bake(name, preview) {
  const { parts, tucked, bottom, leaf } = SHAPES[name]();
  const W = (X1 - X0) * SS, H = Math.ceil(bottom - Y0) * SS;
  const at = (px, py) => [X0 + (px + 0.5) / SS, Y0 + (py + 0.5) / SS];
  const part = new Int8Array(W * H).fill(-1), top = new Float32Array(W * H), bare = new Float32Array(W * H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const [x, y] = at(px, py), i = py * W + px;
    parts.forEach((p, n) => { if (p.cover(x, y) > 0) { part[i] = n; top[i] = Math.max(p.height(x, y), 1); } });
    const collar = inside(Math.abs(x), y, LEAVES[leaf]);
    if (collar && tucked) { top[i] += 4; part[i] = -2; }
    if (collar && !tucked) { bare[i] = 3; if (part[i] < 0) top[i] = 3; }
  }
  const light = (px, py, z, n) => {
    let sum = 0;
    for (const [dx, dy, dz, power] of RAYS) {
      const cos = n[0] * dx + n[1] * dy + n[2] * dz;
      if (cos <= 0) continue;
      const flat = Math.hypot(dx, dy) || 1e-6, rise = dz / flat / SS;
      let open = 1;
      for (let t = 1.6; t < 110; t *= 1.22) {
        const qx = Math.round(px + (dx / flat) * t), qy = Math.round(py + (dy / flat) * t);
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) break;
        const over = top[qy * W + qx] - (z + t * rise + 0.35);
        if (over > 0) { open = Math.min(open, 1 - clamp(over / 1.2)); if (!open) break; }
      }
      sum += (cos / dz) * power * open * dz;
    }
    return sum;
  };
  const plane = RAYS.reduce((s, r) => s + r[2] * r[3], 0);
  // Softboxes as the silk mirrors them: broad above, a narrow strip to each side.
  const gloss = (n) => {
    const rx = 2 * n[2] * n[0], ry = 2 * n[2] * n[1];
    return clamp(0.8 * bump(Math.hypot((rx - 0.16) / 0.62, (ry + 0.5) / 0.34)) + 0.28 * bump(Math.hypot((rx + 0.72) / 0.2, ry / 0.8))
      + 0.2 * bump(Math.hypot((rx - 0.78) / 0.17, ry / 0.8)));
  };
  const out = Array.from({ length: 7 }, () => new Float32Array(W * H));
  const [L, G, C, U, V, S, R] = out;
  for (let py = 0; py < H; py++) {
    const y = at(0, py)[1];
    // Cloth position follows the surface, so patterns bend into the folds. Short bows keep motifs intact.
    const run = parts.map((p) => {
      const c = p.centre(y), arc = new Float32Array(W);
      let before = 0;
      for (let px = 1; px < W; px++) {
        const x = at(px, py)[0], slope = p.cover(x, y) > 0.8 ? clamp(p.height(x, y) - p.height(x - 0.5, y), -0.7, 0.7) * 2 : 0;
        arc[px] = arc[px - 1] + Math.hypot(0.5, slope * 0.5) * p.cloth(y);
        if (x <= c) before = arc[px];
      }
      return arc.map((v, px) => (v - before - (at(px, 0)[0] - c)) * (tucked ? 1 : 0.35));
    });
    for (let px = 0; px < W; px++) {
      const i = py * W + px, x = at(px, py)[0], n = part[i];
      if (n >= 0) {
        const p = parts[n], e = 0.7, h = (a, b) => p.height(a, b);
        const gx = clamp((h(x + e, y) - h(x - e, y)) / (2 * e), -2.2, 2.2);
        const gy = clamp((h(x, y + e) - h(x, y - e)) / (2 * e), -2.2, 2.2);
        const m = Math.hypot(gx, gy, 1), normal = [-gx / m, -gy / m, 1 / m];
        L[i] = light(px, py, top[i], normal) / plane;
        G[i] = gloss(normal) * Math.min(1, L[i] * 1.1);
        C[i] = 1; R[i] = p.region; U[i] = run[n][px];
        V[i] = clamp((p.height(x, y) - p.height(x, y - 14)) * (tucked ? 0.35 : 0.12), -10, 10);
      }
      // Shadow continues under the edge of the tie, so soft edges never show a pale rim.
      S[i] = n === -2 ? 1 : n >= 0 && parts[n].cover(x, y) > 5 ? 0.6 : light(px, py, n >= 0 ? 0 : bare[i], [0, 0, 1]) / plane;
    }
  }
  // Average away the ray pattern in the shadow, but never across the collar edge.
  const soft = S.slice(), reach = 5;
  for (let py = reach; py < H - reach; py++) for (let px = reach; px < W - reach; px++) {
    const i = py * W + px;
    if (part[i] === -2) continue;
    let sum = 0, count = 0;
    for (let b = -reach; b <= reach; b += 2) for (let a = -reach; a <= reach; a += 2) {
      const j = i + b * W + a;
      if (part[j] !== -2 && bare[j] === bare[i]) { sum += S[j]; count++; }
    }
    if (count) soft[i] = sum / count;
  }
  S.set(soft);
  // Halve the size; positions and light average only over the covered samples.
  const w = W / SS, h = H / SS, data = Buffer.alloc(w * 3 * h * 3);
  const put = (x, y, tile, values) => values.forEach((v, c) => { data[(y * w * 3 + tile * w + x) * 3 + c] = clamp(Math.round(v * 255), 0, 255); });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = 0, l = 0, g = 0, u = 0, v = 0, s = 0, r = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = (y * SS + b) * W + x * SS + a;
      s += S[i] / 4;
      if (C[i]) { c++; l += L[i]; g += G[i]; if (R[i] >= r) { r = R[i]; u = U[i]; v = V[i]; } }
    }
    const k = c || 1;
    put(x, y, 0, [l / k / 1.4, g / k, c / 4]);
    if (c) put(x, y, 1, [u / 128 + 0.5, v / 128 + 0.5, 0]); else put(x, y, 1, [0.5, 0.5, 0]);
    put(x, y, 2, [s, r, 0]);
  }
  await sharp(data, { raw: { width: w * 3, height: h, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(`public/custom-made/ties/${name}.webp`);
  if (preview) await sharp(data, { raw: { width: w * 3, height: h, channels: 3 } }).png().toFile(`${preview}/map-${name}.png`);
  console.log(name, w, h);
}

const [only, preview] = process.argv.slice(2);
for (const name of Object.keys(SHAPES)) if (!only || only === "all" || only.split(",").includes(name)) await bake(name, preview);
