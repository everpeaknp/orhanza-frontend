// Weaves the cloth swatches in public/custom-made/fabrics. Run: node scripts/bake-fabrics.mjs [slug ...]
//
// Every cloth is built yarn by yarn: warp and weft yarns with their own colours, thickness and slubs, interlaced in the cloth's
// real weave, then lit from the upper left. Flannels are brushed afterwards. Swatches repeat without a seam in both directions
// and stand for about 35 cm of cloth. `-sm` files are close-ups for the fabric cards.
import sharp from "sharp";

const OUT = new URL("../public/custom-made/fabrics/", import.meta.url);
const SIZE = 1024, SS = 3, FULL = SIZE * SS;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mod = (a, n) => ((a % n) + n) % n;

/** Repeatable random numbers, so a cloth always comes out the same. */
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Weaves: does warp yarn i lie over weft yarn j? `size` is the repeat. */
const twill = { size: 4, over: (i, j) => mod(i + j, 4) < 2 };
const plain = { size: 2, over: (i, j) => mod(i + j, 2) < 1 };
const barathea = { size: 8, over: (i, j) => mod(i + [0, 2, 5, 7, 4, 6, 1, 3][mod(j, 8)], 4) < 2 };
const herringbone = (half) => ({
  size: half * 2,
  over: (i, j) => { const c = mod(i, half * 2); return mod((c < half ? c : 2 * half - 1 - c + 2) + j, 4) < 2; },
});

/* Yarn orders: the colour of yarn number i. */
const solid = (colour) => () => colour;
const alternate = (a, b) => (i) => (i % 2 ? b : a);
/** `width` yarns of the line colour in the middle of every `gap` yarns, so no line falls on the join. */
const lines = (ground, line, gap, width = 1) => (i) => {
  const at = mod(i, gap) - Math.floor((gap - width) / 2);
  return at >= 0 && at < width ? line : ground;
};
/** Prince of Wales: blocks of four-and-four next to blocks of two-and-two. */
const glen = (light, dark, over) => (i) => {
  const c = mod(i, 96);
  if (over && (c === 27 || c === 28)) return over;
  return c < 56 ? (c % 8 < 4 ? dark : light) : ((c - 56) % 4 < 2 ? dark : light);
};

/*
 * yarns   yarns across the swatch (a multiple of the weave and colour repeats)
 * warp, weft   yarn colours
 * relief  how deeply the weave is shaded      uneven  differences between yarns
 * slub    thick and thin places along a yarn  melange  mixed light and dark fibres
 * brush   0 = clear worsted finish, 1 = full flannel nap
 * line    colour of a stripe or check line, so it stays unbroken where other yarns cross it
 * mean    finished colour                     close   part of the swatch shown on the fabric card
 */
const cloths = {
  "navy-pure-wool": { yarns: 400, weave: twill, warp: solid("#22335a"), weft: solid("#1b2949"), mean: "#1d2b4a", relief: 0.5, melange: 0.16 },
  "midnight-barathea": { yarns: 400, weave: barathea, warp: solid("#141b30"), weft: solid("#0d1220"), mean: "#0f1424", relief: 0.6, melange: 0.14 },
  "charcoal-herringbone": { yarns: 264, weave: herringbone(12), warp: solid("#666c77"), weft: solid("#24272d"), mean: "#3b3f45", relief: 0.42, melange: 0.22, brush: 0.12 },
  "mid-grey-sharkskin": { yarns: 400, weave: twill, warp: alternate("#a3a7ac", "#5f646b"), weft: alternate("#5f646b", "#a3a7ac"), mean: "#7f8388", relief: 0.32, melange: 0.12 },
  "light-grey-flannel": { yarns: 344, weave: twill, warp: solid("#adafb2"), weft: solid("#a0a2a5"), mean: "#a9abac", relief: 0.32, melange: 0.38, uneven: 0.008, brush: 0.95 },
  "navy-pinstripe": { yarns: 400, weave: twill, warp: lines("#1d294a", "#8f9cb8", 20), weft: solid("#172140"), line: "#8f9cb8", mean: "#1f2844", relief: 0.46, melange: 0.14 },
  "charcoal-chalk-stripe": { yarns: 384, weave: twill, warp: lines("#3b3e43", "#96999e", 24, 2), weft: solid("#33363b"), line: "#96999e", mean: "#373b40", relief: 0.4, melange: 0.24, brush: 0.55 },
  "grey-glen-check": { yarns: 480, weave: twill, warp: glen("#a3a6ab", "#6b6f76", "#7f90aa"), weft: glen("#a3a6ab", "#6b6f76", "#7f90aa"), mean: "#82868b", relief: 0.3, melange: 0.14, brush: 0.1 },
  "navy-check": { yarns: 384, weave: twill, warp: lines("#24345c", "#7488b0", 32), weft: lines("#1e2c50", "#7488b0", 32), line: "#7488b0", mean: "#273350", relief: 0.42, melange: 0.15 },
  "stone-windowpane": { yarns: 420, weave: twill, warp: lines("#c6b79c", "#94805f", 60, 2), weft: lines("#bcad92", "#94805f", 60, 2), line: "#94805f", mean: "#bcb09a", relief: 0.34, melange: 0.16, brush: 0.12 },
  "sand-linen": { yarns: 300, weave: plain, warp: solid("#d3bd97"), weft: solid("#c7af87"), mean: "#cab89a", relief: 0.5, melange: 0.16, uneven: 0.075, slub: 0.14 },
  "ivory-linen": { yarns: 300, weave: plain, warp: solid("#efe9da"), weft: solid("#e5ddca"), mean: "#e7e1d1", relief: 0.4, melange: 0.1, uneven: 0.045, slub: 0.09 },
  "sky-blue-cotton": { yarns: 480, weave: plain, warp: solid("#9dbbe0"), weft: solid("#c9d9ee"), mean: "#a2b8d0", relief: 0.26, melange: 0.06, uneven: 0.02 },
  "tobacco-wool-flannel": { yarns: 344, weave: twill, warp: solid("#74502f"), weft: solid("#623f25"), mean: "#6b4b33", relief: 0.32, melange: 0.4, uneven: 0.008, brush: 0.95 },
  "forest-green-twill": { yarns: 320, weave: twill, warp: solid("#254c3a"), weft: solid("#1b3a2c"), mean: "#1f4536", relief: 0.52, melange: 0.16 },
  "olive-herringbone": { yarns: 264, weave: herringbone(12), warp: solid("#757945"), weft: solid("#33361a"), mean: "#4c502f", relief: 0.42, melange: 0.24, brush: 0.15 },
  "burgundy-twill": { yarns: 320, weave: twill, warp: solid("#642630"), weft: solid("#4d1c25"), mean: "#5c1f27", relief: 0.52, melange: 0.16 },
  "black-wool": { yarns: 400, weave: twill, warp: solid("#1c1c1e"), weft: solid("#121214"), mean: "#141416", relief: 0.6, melange: 0.16 },
};
const CLOSE_UP = { "grey-glen-check": 0.42, "stone-windowpane": 0.3, "navy-check": 0.3, "navy-pinstripe": 0.28, "charcoal-chalk-stripe": 0.28 };

/** Where each yarn lies: for every pixel, its yarn and how far across it the pixel is. */
function layYarns(count, uneven, rand) {
  const width = Array.from({ length: count }, () => 1 + (rand() - 0.5) * uneven * 5);
  const total = width.reduce((a, b) => a + b, 0);
  const index = new Uint16Array(FULL), across = new Float32Array(FULL);
  let k = 0, start = 0, end = (width[0] / total) * FULL;
  for (let p = 0; p < FULL; p++) {
    while (p + 0.5 > end && k < count - 1) { start = end; end += (width[++k] / total) * FULL; }
    index[p] = k;
    across[p] = Math.min(1, (p + 0.5 - start) / (end - start));
  }
  return { index, across };
}

/** Smooth noise along a yarn that joins up with itself, `knots` changes per swatch. */
function along(count, knots, rand) {
  const table = Float32Array.from({ length: count * knots }, () => rand() * 2 - 1);
  return (yarn, t) => {
    const p = t * knots, a = Math.floor(p) % knots, f = p - Math.floor(p), s = f * f * (3 - 2 * f);
    return table[yarn * knots + a] * (1 - s) + table[yarn * knots + ((a + 1) % knots)] * s;
  };
}

/** For each crossing: how far along its float (0 to 1 before adding the pixel) and how long the float is. */
function floats({ size, over }) {
  const from = new Float32Array(size * size), length = new Float32Array(size * size), top = new Uint8Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const warp = over(i, j);
    const same = (k) => (warp ? over(i, mod(j + k, size)) === warp : over(mod(i + k, size), j) === warp);
    let back = 0, ahead = 1;
    while (back < 8 && same(-back - 1)) back++;
    while (ahead < 8 && same(ahead)) ahead++;
    top[j * size + i] = warp ? 1 : 0;
    from[j * size + i] = back;
    length[j * size + i] = back + ahead;
  }
  return { top, from, length };
}

function weave(spec, seed) {
  const { yarns, relief, melange = 0.15, uneven = 0.02, slub = 0.03 } = spec;
  const rand = random(seed);
  const xs = layYarns(yarns, uneven, rand), ys = layYarns(yarns, uneven, rand);
  const { top, from, length } = floats(spec.weave);
  const size = spec.weave.size;
  if (yarns % size) throw new Error("The weave does not fit the swatch");
  const colours = [spec.warp, spec.weft].map((order) => Array.from({ length: yarns }, (_, i) => rgb(order(i))));
  // The yarns of a line, and how strongly they show through where the other set lies on top.
  const line = spec.line && rgb(spec.line);
  const drawn = [spec.warp, spec.weft].map((order) => Array.from({ length: yarns }, (_, i) => !!line && order(i) === spec.line));
  const tone = [0, 1].map(() => Float32Array.from({ length: yarns }, () => 1 + (rand() - 0.5) * 2 * uneven));
  const thick = [along(yarns, 22, rand), along(yarns, 22, rand)];
  const fibre = Float32Array.from({ length: 1 << 16 }, () => rand() - 0.5);

  const out = new Float32Array(SIZE * SIZE * 3);
  for (let y = 0; y < FULL; y++) {
    const j = ys.index[y], fy = ys.across[y], cj = (j % size) * size, oy = Math.floor(y / SS) * SIZE;
    for (let x = 0; x < FULL; x++) {
      const i = xs.index[x], fx = xs.across[x], cell = cj + (i % size);
      const warp = top[cell] === 1;
      const yarn = warp ? i : j, side = warp ? 0 : 1;
      const across = warp ? fx : fy;
      const t = (from[cell] + (warp ? fy : fx)) / length[cell];
      // A yarn is round, and dives under its neighbours at both ends of a float.
      const round = Math.sqrt(Math.max(0, 1 - (2 * across - 1) ** 2));
      const arc = Math.sqrt(Math.sin(Math.PI * Math.min(1, Math.max(0, t))));
      const height = round * (0.4 + 0.6 * arc);
      const facing = (0.5 - across) * 0.5 + (0.5 - t) * 0.35;
      // Twisted fibres run slantwise along the yarn.
      const run = warp ? y : x, twist = Math.floor(run / 3 + across * 5);
      const fleck = fibre[(yarn * 7919 + side * 31337 + twist * 97 + Math.floor(across * 3) * 13) & 65535];
      const light = (1 - relief + relief * 1.45 * height + relief * facing) * tone[side][yarn]
        * (1 + slub * thick[side](yarn, run / FULL) + melange * fleck);
      const own = colours[side][yarn], under = !drawn[side][yarn] && drawn[1 - side][warp ? j : i];
      const c = under ? own.map((v, k) => v * 0.4 + line[k] * 0.6) : own;
      const o = (oy + Math.floor(x / SS)) * 3;
      out[o] += c[0] * light;
      out[o + 1] += c[1] * light;
      out[o + 2] += c[2] * light;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= SS * SS;
  return out;
}

/** Blur that wraps round the edges of the swatch. */
function blur(src, r) {
  let from = src;
  for (const [step, line] of [[3, SIZE * 3], [SIZE * 3, 3]]) {
    const to = new Float32Array(src.length);
    for (let l = 0; l < SIZE; l++) for (let c = 0; c < 3; c++) {
      const base = l * line + c;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += from[base + mod(k, SIZE) * step];
      for (let p = 0; p < SIZE; p++) {
        to[base + p * step] = sum / (2 * r + 1);
        sum += from[base + mod(p + r + 1, SIZE) * step] - from[base + mod(p - r, SIZE) * step];
      }
    }
    from = to;
  }
  return from;
}

/** Raises a nap: the weave softens and short curled fibres lie over it. */
function nap(cloth, amount, melange, seed) {
  const rand = random(seed);
  const soft = blur(blur(cloth, 1), 1);
  const softer = blur(soft, 2);
  const hairs = new Float32Array(SIZE * SIZE);
  for (let k = 0; k < 95000 * amount; k++) {
    let x = rand() * SIZE, y = rand() * SIZE, a = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * 0.5, tone = (rand() < 0.5 ? -1 : 1) * (0.4 + 0.6 * rand()), steps = 6 + rand() * 14;
    for (let s = 0; s < steps; s++) {
      hairs[mod(Math.floor(y), SIZE) * SIZE + mod(Math.floor(x), SIZE)] += tone * Math.sin((Math.PI * (s + 0.5)) / steps);
      x += Math.cos(a); y += Math.sin(a); a += bend * 0.4;
    }
  }
  const out = new Float32Array(cloth.length);
  for (let i = 0; i < hairs.length; i++) {
    const lay = 1 + Math.max(-1.6, Math.min(1.6, hairs[i])) * melange * 0.24 * amount;
    for (let c = 0; c < 3; c++) {
      const k = i * 3 + c;
      const base = cloth[k] * (1 - amount) + (soft[k] * 0.55 + softer[k] * 0.45) * amount;
      out[k] = base * lay;
    }
  }
  return out;
}

async function bake(slug, seed) {
  const spec = cloths[slug];
  let cloth = weave(spec, seed);
  if (spec.brush) cloth = nap(cloth, spec.brush, spec.melange, seed + 1);
  // Settle on the finished colour.
  const mean = [0, 0, 0];
  for (let i = 0; i < cloth.length; i++) mean[i % 3] += cloth[i] / (SIZE * SIZE);
  const aim = rgb(spec.mean);
  const pixels = Buffer.alloc(cloth.length);
  for (let i = 0; i < cloth.length; i++) {
    const v = (cloth[i] * aim[i % 3]) / mean[i % 3];
    pixels[i] = Math.max(0, Math.min(255, Math.round(v > 238 ? 238 + 17 * (1 - Math.exp((238 - v) / 17)) : v)));
  }
  const raw = { raw: { width: SIZE, height: SIZE, channels: 3 } };
  const crop = Math.round(SIZE * (CLOSE_UP[slug] ?? 0.2));
  await Promise.all([
    sharp(pixels, raw).webp({ quality: 84, smartSubsample: true }).toFile(new URL(`${slug}.webp`, OUT).pathname.replace(/^\/([A-Z]:)/i, "$1").replace(/%20/g, " ")),
    sharp(pixels, raw).extract({ left: 0, top: 0, width: crop, height: crop }).resize(240, 240, { kernel: "lanczos3" }).webp({ quality: 86 })
      .toFile(new URL(`${slug}-sm.webp`, OUT).pathname.replace(/^\/([A-Z]:)/i, "$1").replace(/%20/g, " ")),
  ]);
  return `${slug}  ${aim.map(Math.round).join(",")}`;
}

const wanted = process.argv.slice(2);
for (const [n, slug] of Object.keys(cloths).entries()) {
  if (wanted.length && !wanted.includes(slug)) continue;
  console.log(await bake(slug, 1000 + n * 17));
}
