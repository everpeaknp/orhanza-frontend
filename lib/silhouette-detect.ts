/**
 * Garment silhouette detection & brush auto-adjustment for Store Owner CMS.
 *
 * Pure pixel-buffer implementation (runs in browser Canvas2D and Node tests):
 *  1. Samples image borders to model the studio/photo background.
 *  2. Runs an edge-aware flood-fill from borders so light garments on light
 *     backdrops are preserved at their contour edges.
 *  3. Computes a 2-pass distance transform + inward normals so brush strokes
 *     automatically snap inside the coat, pant, or waistcoat silhouette and
 *     adapt width on narrow areas (lapels, trouser cuffs, waistcoat straps).
 *  4. Classifies the detected silhouette (Coat / Pant / Waistcoat / Garment)
 *     and extracts simplified contour polylines for visual overlay.
 */

export type PixelBuffer = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type DetectedGarmentKind = "jacket" | "trousers" | "waistcoat" | "custom";

export type SilhouetteAnalysis = {
  /** Analysis grid dimensions */
  aw: number;
  ah: number;
  /** Source image dimensions */
  srcWidth: number;
  srcHeight: number;
  /** Downsampled RGBA pixels on analysis grid */
  rgba: Uint8ClampedArray;
  /** Sobel edge magnitude on analysis grid */
  grad: Float32Array;
  /** 1 = garment foreground, 0 = background */
  fgMask: Uint8Array;
  /** True when the photo has a complex/non-uniform background (lifestyle/outdoor photo) */
  isComplexBackground: boolean;
  /** Distance from each pixel to nearest background pixel, in normalized width units (0..1) */
  distNorm: Float32Array;
  /** Unit inward normal X (points toward garment interior) */
  inwardX: Float32Array;
  /** Unit inward normal Y (points toward garment interior) */
  inwardY: Float32Array;
  /** Detected garment category */
  detectedKind: DetectedGarmentKind;
  /** Human-readable label for the detected silhouette */
  detectedLabel: string;
  /** Normalized bounding box of the detected garment */
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  /** Fraction of image area covered by foreground (0..1) */
  coverage: number;
  /** Simplified outer contour segments in normalized [0..1] coordinates */
  contours: [number, number][][];
};

export type AdjustedBrushSample =
  | { accepted: false }
  | {
      accepted: true;
      point: [number, number];
      /** Effective brush width in normalized width units (same scale as Stroke.width) */
      width: number;
      adjusted: boolean;
    };

const MAX_ANALYSIS_SIDE = 240;

const KIND_LABELS: Record<DetectedGarmentKind, string> = {
  jacket: "Coat / Jacket",
  trousers: "Pant / Trousers",
  waistcoat: "Waistcoat",
  custom: "Garment",
};

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Weighted perceptual Euclidean distance
  return Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);
}

/**
 * Chroma (hue/saturation) distance independent of overall brightness,
 * preventing neutral/white/navy cloth from leaking into warm skin or green foliage.
 */
function chromaDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rg1 = r1 - g1;
  const gb1 = g1 - b1;
  const rg2 = r2 - g2;
  const gb2 = g2 - b2;
  return Math.hypot(rg1 - rg2, gb1 - gb2) * 0.7;
}

/**
 * Filter out small/peripheral disconnected components (car wheels, background highlights,
 * detached head/props) when a dominant central garment component exists.
 */
function filterCentralComponents(mask: Uint8Array, aw: number, ah: number): Uint8Array {
  const n = aw * ah;
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  const comps: { pixels: number[]; area: number; cx: number; cy: number }[] = [];

  for (let i = 0; i < n; i++) {
    if (!mask[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    visited[i] = 1;
    queue[tail++] = i;
    const pixels: number[] = [];
    let sumX = 0;
    let sumY = 0;

    while (head < tail) {
      const curr = queue[head++];
      pixels.push(curr);
      const x = curr % aw;
      const y = (curr - x) / aw;
      sumX += x;
      sumY += y;
      const neighbors = [
        x > 0 ? curr - 1 : -1,
        x < aw - 1 ? curr + 1 : -1,
        y > 0 ? curr - aw : -1,
        y < ah - 1 ? curr + aw : -1,
      ];
      for (const ni of neighbors) {
        if (ni >= 0 && mask[ni] && !visited[ni]) {
          visited[ni] = 1;
          queue[tail++] = ni;
        }
      }
    }

    comps.push({
      pixels,
      area: pixels.length,
      cx: sumX / pixels.length / aw,
      cy: sumY / pixels.length / ah,
    });
  }

  if (comps.length <= 1) return mask;

  // Score each component by area * centrality (garments sit near center)
  comps.sort((a, b) => {
    const scoreA = a.area * Math.max(0.25, 1 - Math.hypot(a.cx - 0.5, a.cy - 0.55));
    const scoreB = b.area * Math.max(0.25, 1 - Math.hypot(b.cx - 0.5, b.cy - 0.55));
    return scoreB - scoreA;
  });

  const primary = comps[0];
  const out = new Uint8Array(n);
  for (const p of primary.pixels) out[p] = 1;

  // Keep secondary components only if they are substantial (>= 18% of primary)
  // AND reasonably close to center (e.g., two trouser legs).
  for (let i = 1; i < comps.length; i++) {
    const c = comps[i];
    const distFromCenter = Math.hypot(c.cx - 0.5, c.cy - 0.55);
    if (c.area >= primary.area * 0.18 && distFromCenter < 0.42) {
      for (const p of c.pixels) out[p] = 1;
    }
  }
  return out;
}

/**
 * Center-seeded garment segmentation for complex/lifestyle photos where the border
 * is not a uniform studio backdrop.
 */
function segmentComplexGarment(
  rgba: Uint8ClampedArray,
  grad: Float32Array,
  aw: number,
  ah: number
): Uint8Array {
  const n = aw * ah;
  const x0 = Math.floor(aw * 0.36);
  const x1 = Math.floor(aw * 0.64);
  const y0 = Math.floor(ah * 0.40);
  const y1 = Math.floor(ah * 0.66);

  // Sample central torso pixels (skip strong edges & warm skin-like hues if possible)
  const samples: { r: number; g: number; b: number; i: number }[] = [];
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const i = y * aw + x;
      if (grad[i] > 24) continue;
      const k = i * 4;
      samples.push({ r: rgba[k], g: rgba[k + 1], b: rgba[k + 2], i });
    }
  }

  const out = new Uint8Array(n);
  if (samples.length === 0) return out;

  // Find medoid color in the central torso zone
  let bestSample = samples[0];
  let bestScore = Infinity;
  for (let a = 0; a < samples.length; a += 2) {
    let total = 0;
    for (let b = 0; b < samples.length; b += 2) {
      total += colorDist(
        samples[a].r,
        samples[a].g,
        samples[a].b,
        samples[b].r,
        samples[b].g,
        samples[b].b
      );
    }
    if (total < bestScore) {
      bestScore = total;
      bestSample = samples[a];
    }
  }

  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (const s of samples) {
    if (
      colorDist(s.r, s.g, s.b, bestSample.r, bestSample.g, bestSample.b) <= 24 &&
      chromaDist(s.r, s.g, s.b, bestSample.r, bestSample.g, bestSample.b) <= 16
    ) {
      if (!out[s.i]) {
        out[s.i] = 1;
        queue[tail++] = s.i;
      }
    }
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % aw;
    const cy = (curr - cx) / aw;
    const ck = curr * 4;
    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < aw - 1 ? curr + 1 : -1,
      cy > 0 ? curr - aw : -1,
      cy < ah - 1 ? curr + aw : -1,
    ];
    for (const ni of neighbors) {
      if (ni < 0 || out[ni] || grad[ni] > 26) continue;
      const nk = ni * 4;
      const nr = rgba[nk];
      const ng = rgba[nk + 1];
      const nb = rgba[nk + 2];
      if (colorDist(nr, ng, nb, bestSample.r, bestSample.g, bestSample.b) > 42) continue;
      if (chromaDist(nr, ng, nb, bestSample.r, bestSample.g, bestSample.b) > 20) continue;
      if (colorDist(rgba[ck], rgba[ck + 1], rgba[ck + 2], nr, ng, nb) > 18) continue;
      out[ni] = 1;
      queue[tail++] = ni;
    }
  }

  return filterCentralComponents(out, aw, ah);
}

/**
 * Downsample an RGBA PixelBuffer to an analysis grid of at most MAX_ANALYSIS_SIDE.
 */
function downsampleImage(src: PixelBuffer): {
  aw: number;
  ah: number;
  rgba: Uint8ClampedArray;
} {
  const { width, height, data } = src;
  const scale = Math.min(1, MAX_ANALYSIS_SIDE / Math.max(1, width, height));
  const aw = Math.max(8, Math.round(width * scale));
  const ah = Math.max(8, Math.round(height * scale));
  const rgba = new Uint8ClampedArray(aw * ah * 4);

  for (let y = 0; y < ah; y++) {
    const sy = Math.min(height - 1, Math.floor(((y + 0.5) * height) / ah));
    for (let x = 0; x < aw; x++) {
      const sx = Math.min(width - 1, Math.floor(((x + 0.5) * width) / aw));
      const si = (sy * width + sx) * 4;
      const di = (y * aw + x) * 4;
      rgba[di] = data[si];
      rgba[di + 1] = data[si + 1];
      rgba[di + 2] = data[si + 2];
      rgba[di + 3] = data[si + 3];
    }
  }
  return { aw, ah, rgba };
}

/**
 * Estimate median background RGB and spread from a 2px border ring.
 */
function estimateBorderBackground(
  rgba: Uint8ClampedArray,
  aw: number,
  ah: number
): { r: number; g: number; b: number; spread: number; mostlyTransparent: boolean } {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  let transparentCount = 0;
  let totalBorder = 0;

  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      if (x >= 2 && x < aw - 2 && y >= 2 && y < ah - 2) continue;
      totalBorder++;
      const i = (y * aw + x) * 4;
      if (rgba[i + 3] < 32) {
        transparentCount++;
        continue;
      }
      rs.push(rgba[i]);
      gs.push(rgba[i + 1]);
      bs.push(rgba[i + 2]);
    }
  }

  if (rs.length === 0 || transparentCount > totalBorder * 0.7) {
    return { r: 255, g: 255, b: 255, spread: 10, mostlyTransparent: true };
  }

  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  const mr = rs[mid];
  const mg = gs[mid];
  const mb = bs[mid];

  const dists: number[] = [];
  for (let i = 0; i < rs.length; i++) {
    dists.push(colorDist(rs[i], gs[i], bs[i], mr, mg, mb));
  }
  dists.sort((a, b) => a - b);
  const spread = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.85))] || 6;

  return { r: mr, g: mg, b: mb, spread, mostlyTransparent: false };
}

/**
 * Classify garment silhouette into coat/jacket, pant/trousers, or waistcoat.
 */
function classifySilhouette(
  fgMask: Uint8Array,
  aw: number,
  ah: number,
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  pieceHint?: DetectedGarmentKind
): DetectedGarmentKind {
  if (pieceHint === "jacket" || pieceHint === "trousers" || pieceHint === "waistcoat") {
    return pieceHint;
  }

  const bw = Math.max(0.05, bbox.maxX - bbox.minX);
  const bh = Math.max(0.05, bbox.maxY - bbox.minY);
  const aspect = bh / bw;

  // Check for trouser leg split in the lower quarter (72%..92% of bbox height)
  let splitRows = 0;
  let checkedRows = 0;
  const yStart = Math.floor((bbox.minY + bh * 0.72) * ah);
  const yEnd = Math.min(ah - 1, Math.floor((bbox.minY + bh * 0.92) * ah));
  const xStart = Math.floor(bbox.minX * aw);
  const xEnd = Math.min(aw - 1, Math.floor(bbox.maxX * aw));

  for (let y = yStart; y <= yEnd; y++) {
    checkedRows++;
    // Count foreground runs along this row
    let runs = 0;
    let inRun = false;
    let minGap = 0;
    let curGap = 0;
    for (let x = xStart; x <= xEnd; x++) {
      const fg = fgMask[y * aw + x] === 1;
      if (fg) {
        if (!inRun) {
          if (runs > 0 && curGap >= 2) minGap = Math.max(minGap, curGap);
          runs++;
          inRun = true;
        }
        curGap = 0;
      } else {
        if (inRun) inRun = false;
        curGap++;
      }
    }
    if (runs >= 2 && minGap >= 2) splitRows++;
  }

  const hasLegSplit = checkedRows > 0 && splitRows / checkedRows >= 0.45;
  if (hasLegSplit && aspect >= 1.15) {
    return "trousers";
  }

  // Compare upper width (sleeves/chest at 30..45% height) vs lower width (65..80% height)
  const measureWidthAt = (frac: number) => {
    const y = Math.min(ah - 1, Math.max(0, Math.floor((bbox.minY + bh * frac) * ah)));
    let first = -1;
    let last = -1;
    for (let x = xStart; x <= xEnd; x++) {
      if (fgMask[y * aw + x] === 1) {
        if (first < 0) first = x;
        last = x;
      }
    }
    return first >= 0 ? (last - first + 1) / Math.max(1, xEnd - xStart + 1) : 0;
  };

  const upperW = measureWidthAt(0.35);
  const lowerW = measureWidthAt(0.72);

  // Waistcoats are typically sleeveless (uniform torso width + V-neck dip at top center)
  const topCenterX = Math.floor(((bbox.minX + bbox.maxX) * 0.5) * aw);
  const topDipY = Math.min(ah - 1, Math.floor((bbox.minY + bh * 0.14) * ah));
  const hasTopCenterDip = fgMask[topDipY * aw + topCenterX] === 0;

  if (aspect >= 0.95 && hasTopCenterDip && Math.abs(upperW - lowerW) <= 0.2) {
    return "waistcoat";
  }

  if (upperW >= 0.72 || aspect <= 1.25) {
    return "jacket";
  }

  return "custom";
}

/**
 * Extract simplified boundary contour polylines from `fgMask` for visual guide rendering.
 */
function extractContours(fgMask: Uint8Array, aw: number, ah: number): [number, number][][] {
  // Trace outer boundary pixels by scanning horizontal & vertical transitions
  // and chaining nearby boundary points into clean polylines (fast & robust).
  const isEdge = new Uint8Array(aw * ah);
  const edgePts: [number, number][] = [];

  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      const i = y * aw + x;
      if (fgMask[i] === 0) continue;
      const onBorder =
        x === 0 ||
        x === aw - 1 ||
        y === 0 ||
        y === ah - 1 ||
        fgMask[i - 1] === 0 ||
        fgMask[i + 1] === 0 ||
        fgMask[i - aw] === 0 ||
        fgMask[i + aw] === 0;
      if (onBorder) {
        isEdge[i] = 1;
        edgePts.push([x, y]);
      }
    }
  }

  if (edgePts.length < 6) return [];

  const visited = new Uint8Array(aw * ah);
  const contours: [number, number][][] = [];
  const dirs: [number, number][] = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];

  for (const [sx, sy] of edgePts) {
    const startIdx = sy * aw + sx;
    if (visited[startIdx]) continue;

    const chain: [number, number][] = [];
    let cx = sx;
    let cy = sy;
    let steps = 0;
    const maxSteps = aw * ah;

    while (steps++ < maxSteps) {
      visited[cy * aw + cx] = 1;
      chain.push([(cx + 0.5) / aw, (cy + 0.5) / ah]);

      let nextX = -1;
      let nextY = -1;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= aw || ny < 0 || ny >= ah) continue;
        const ni = ny * aw + nx;
        if (isEdge[ni] && !visited[ni]) {
          nextX = nx;
          nextY = ny;
          break;
        }
      }

      if (nextX < 0) break;
      cx = nextX;
      cy = nextY;
    }

    if (chain.length >= 10) {
      // Subsample to every 3rd point for lightweight rendering
      const simplified: [number, number][] = [];
      for (let i = 0; i < chain.length; i += 3) {
        simplified.push(chain[i]);
      }
      if (simplified.length >= 4) contours.push(simplified);
    }
  }

  return contours;
}

/**
 * Analyze a garment photograph to detect its coat / pant / waistcoat silhouette,
 * compute inward distance field, and extract boundary contours.
 */
export function analyzeGarmentSilhouette(
  image: PixelBuffer,
  pieceHint?: DetectedGarmentKind
): SilhouetteAnalysis {
  const { aw, ah, rgba } = downsampleImage(image);
  const n = aw * ah;
  const bg = estimateBorderBackground(rgba, aw, ah);

  // Luminance & Sobel gradient magnitude
  const lum = new Float32Array(n);
  const bgDist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const r = rgba[k];
    const g = rgba[k + 1];
    const b = rgba[k + 2];
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    bgDist[i] = colorDist(r, g, b, bg.r, bg.g, bg.b);
  }

  const grad = new Float32Array(n);
  for (let y = 1; y < ah - 1; y++) {
    const row = y * aw;
    for (let x = 1; x < aw - 1; x++) {
      const gx =
        -lum[row - aw + x - 1] +
        lum[row - aw + x + 1] -
        2 * lum[row + x - 1] +
        2 * lum[row + x + 1] -
        lum[row + aw + x - 1] +
        lum[row + aw + x + 1];
      const gy =
        -lum[row - aw + x - 1] -
        2 * lum[row - aw + x] -
        lum[row - aw + x + 1] +
        lum[row + aw + x - 1] +
        2 * lum[row + aw + x] +
        lum[row + aw + x + 1];
      grad[row + x] = Math.hypot(gx, gy) * 0.25;
    }
  }

  // Border-seeded edge-aware BFS flood-fill for background
  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  const bgColorTol = Math.max(18, Math.min(54, bg.spread * 2.1 + 16));
  const edgeStop = 28;

  const trySeed = (x: number, y: number) => {
    const i = y * aw + x;
    if (isBg[i]) return;
    const alpha = rgba[i * 4 + 3];
    if (alpha < 32 || (!bg.mostlyTransparent && bgDist[i] <= bgColorTol)) {
      isBg[i] = 1;
      queue[tail++] = i;
    }
  };

  for (let x = 0; x < aw; x++) {
    trySeed(x, 0);
    trySeed(x, ah - 1);
  }
  for (let y = 0; y < ah; y++) {
    trySeed(0, y);
    trySeed(aw - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % aw;
    const cy = (curr - cx) / aw;
    const ck = curr * 4;

    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < aw - 1 ? curr + 1 : -1,
      cy > 0 ? curr - aw : -1,
      cy < ah - 1 ? curr + aw : -1,
    ];

    for (const ni of neighbors) {
      if (ni < 0 || isBg[ni]) continue;
      const nk = ni * 4;
      const alpha = rgba[nk + 3];
      if (alpha < 32) {
        isBg[ni] = 1;
        queue[tail++] = ni;
        continue;
      }
      if (bg.mostlyTransparent) continue;
      if (grad[ni] > edgeStop) continue;
      if (bgDist[ni] > bgColorTol * 1.15) continue;
      const stepDiff = colorDist(
        rgba[ck],
        rgba[ck + 1],
        rgba[ck + 2],
        rgba[nk],
        rgba[nk + 1],
        rgba[nk + 2]
      );
      if (stepDiff > 24) continue;
      isBg[ni] = 1;
      queue[tail++] = ni;
    }
  }

  const isComplexBackground = !bg.mostlyTransparent && bg.spread > 18;

  let cleaned: Uint8Array;
  if (isComplexBackground) {
    cleaned = segmentComplexGarment(rgba, grad, aw, ah);
  } else {
    // Build foreground mask + close 1px pinholes inside garment
    const fgMask = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      fgMask[i] = isBg[i] ? 0 : 1;
    }

    cleaned = new Uint8Array(fgMask);
    for (let y = 1; y < ah - 1; y++) {
      const row = y * aw;
      for (let x = 1; x < aw - 1; x++) {
        const i = row + x;
        const sum =
          fgMask[i - 1] +
          fgMask[i + 1] +
          fgMask[i - aw] +
          fgMask[i + aw] +
          fgMask[i - aw - 1] +
          fgMask[i - aw + 1] +
          fgMask[i + aw - 1] +
          fgMask[i + aw + 1];
        if (fgMask[i] === 0 && sum >= 6) cleaned[i] = 1;
        else if (fgMask[i] === 1 && sum <= 1) cleaned[i] = 0;
      }
    }
    cleaned = filterCentralComponents(cleaned, aw, ah);
  }

  // Fallback: if background detection covered < 2% or > 98% of the image,
  // treat the whole frame as foreground so we never block user painting.
  let fgCount = 0;
  let minPx = aw;
  let minPy = ah;
  let maxPx = -1;
  let maxPy = -1;

  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      const i = y * aw + x;
      if (cleaned[i]) {
        fgCount++;
        if (x < minPx) minPx = x;
        if (x > maxPx) maxPx = x;
        if (y < minPy) minPy = y;
        if (y > maxPy) maxPy = y;
      }
    }
  }

  const coverage = fgCount / n;
  if (coverage < 0.02 || coverage > 0.995) {
    cleaned.fill(1);
    minPx = 0;
    minPy = 0;
    maxPx = aw - 1;
    maxPy = ah - 1;
  }

  // 2-pass Chamfer (1, 1.414) distance transform in grid pixels
  const distPx = new Float32Array(n);
  const INF = 1e6;
  for (let i = 0; i < n; i++) {
    distPx[i] = cleaned[i] ? INF : 0;
  }

  const SQRT2 = Math.SQRT2;
  for (let y = 0; y < ah; y++) {
    const row = y * aw;
    for (let x = 0; x < aw; x++) {
      const i = row + x;
      if (!cleaned[i]) continue;
      let d = distPx[i];
      if (x > 0) d = Math.min(d, distPx[i - 1] + 1);
      if (y > 0) d = Math.min(d, distPx[i - aw] + 1);
      if (x > 0 && y > 0) d = Math.min(d, distPx[i - aw - 1] + SQRT2);
      if (x < aw - 1 && y > 0) d = Math.min(d, distPx[i - aw + 1] + SQRT2);
      distPx[i] = d;
    }
  }

  for (let y = ah - 1; y >= 0; y--) {
    const row = y * aw;
    for (let x = aw - 1; x >= 0; x--) {
      const i = row + x;
      if (!cleaned[i]) continue;
      let d = distPx[i];
      if (x < aw - 1) d = Math.min(d, distPx[i + 1] + 1);
      if (y < ah - 1) d = Math.min(d, distPx[i + aw] + 1);
      if (x < aw - 1 && y < ah - 1) d = Math.min(d, distPx[i + aw + 1] + SQRT2);
      if (x > 0 && y < ah - 1) d = Math.min(d, distPx[i + aw - 1] + SQRT2);
      distPx[i] = d;
    }
  }

  // Convert distance to normalized width units & compute inward normals
  const distNorm = new Float32Array(n);
  const inwardX = new Float32Array(n);
  const inwardY = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    distNorm[i] = distPx[i] / aw;
  }

  for (let y = 1; y < ah - 1; y++) {
    const row = y * aw;
    for (let x = 1; x < aw - 1; x++) {
      const i = row + x;
      const gx = distNorm[i + 1] - distNorm[i - 1];
      const gy = distNorm[i + aw] - distNorm[i - aw];
      const mag = Math.hypot(gx, gy);
      if (mag > 1e-6) {
        inwardX[i] = gx / mag;
        inwardY[i] = gy / mag;
      }
    }
  }

  const bbox = {
    minX: minPx / aw,
    minY: minPy / ah,
    maxX: (maxPx + 1) / aw,
    maxY: (maxPy + 1) / ah,
  };

  const detectedKind = classifySilhouette(cleaned, aw, ah, bbox, pieceHint);
  const contours = coverage > 0.995 ? [] : extractContours(cleaned, aw, ah);

  return {
    aw,
    ah,
    srcWidth: image.width,
    srcHeight: image.height,
    rgba,
    grad,
    fgMask: cleaned,
    isComplexBackground,
    distNorm,
    inwardX,
    inwardY,
    detectedKind,
    detectedLabel: KIND_LABELS[detectedKind],
    bbox,
    coverage,
    contours,
  };
}

/**
 * Adjust a normalized brush pointer sample `[x, y]` so the brush marking stays
 * inside the detected garment silhouette and adapts its width for narrow parts
 * (trouser cuffs, lapels, waistcoat straps).
 */
export function adjustBrushSample(
  analysis: SilhouetteAnalysis,
  point: [number, number],
  brushSize: number
): AdjustedBrushSample {
  const { aw, ah, fgMask, distNorm, inwardX, inwardY } = analysis;
  const baseWidth = brushSize / 800;
  const brushRadius = brushSize / 1600;

  let gx = Math.max(0, Math.min(aw - 1, Math.floor(point[0] * aw)));
  let gy = Math.max(0, Math.min(ah - 1, Math.floor(point[1] * ah)));
  let idx = gy * aw + gx;

  let snappedFromOutside = false;

  // If pointer is outside the garment silhouette, search within brushRadius * 1.35
  // for the closest garment pixel so strokes near the edge snap cleanly onto the cloth.
  if (fgMask[idx] === 0) {
    const searchR = Math.max(2, Math.ceil(brushRadius * 1.35 * aw));
    let bestDistSq = Infinity;
    let bestX = -1;
    let bestY = -1;

    const x0 = Math.max(0, gx - searchR);
    const x1 = Math.min(aw - 1, gx + searchR);
    const y0 = Math.max(0, gy - searchR);
    const y1 = Math.min(ah - 1, gy + searchR);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (fgMask[y * aw + x] === 0) continue;
        const dSq = (x - gx) * (x - gx) + (y - gy) * (y - gy);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestX = x;
          bestY = y;
        }
      }
    }

    if (bestX < 0 || bestDistSq > searchR * searchR) {
      return { accepted: false };
    }

    gx = bestX;
    gy = bestY;
    idx = gy * aw + gx;
    snappedFromOutside = true;
  }

  let nx = snappedFromOutside ? (gx + 0.5) / aw : point[0];
  let ny = snappedFromOutside ? (gy + 0.5) / ah : point[1];
  const d = distNorm[idx];

  // If the brush circle overlaps the silhouette boundary, nudge center inward
  // along the distance-field gradient so the outer edge kisses the contour.
  let adjusted = snappedFromOutside;
  if (d < brushRadius) {
    const overlap = brushRadius - d;
    const shift = Math.min(overlap, brushRadius * 0.9);
    const ix = inwardX[idx];
    const iy = inwardY[idx];
    if (ix !== 0 || iy !== 0) {
      const candX = Math.max(0, Math.min(1, nx + ix * shift));
      const candY = Math.max(0, Math.min(1, ny + iy * shift));
      const cgx = Math.max(0, Math.min(aw - 1, Math.floor(candX * aw)));
      const cgy = Math.max(0, Math.min(ah - 1, Math.floor(candY * ah)));
      if (fgMask[cgy * aw + cgx] === 1) {
        nx = candX;
        ny = candY;
        adjusted = true;
      }
    }
  }

  // Re-evaluate local clearance after inward nudge; if the garment part is
  // narrower than the brush diameter (e.g. waistcoat strap / lapel / trouser cuff),
  // shrink the stroke width locally so it doesn't spill out the opposite side.
  const finalGx = Math.max(0, Math.min(aw - 1, Math.floor(nx * aw)));
  const finalGy = Math.max(0, Math.min(ah - 1, Math.floor(ny * ah)));
  const finalD = distNorm[finalGy * aw + finalGx];

  let effectiveWidth = baseWidth;
  if (finalD > 0 && finalD < brushRadius * 0.92) {
    effectiveWidth = Math.max(4 / 800, Math.min(baseWidth, finalD * 2.05));
    adjusted = true;
  }

  return {
    accepted: true,
    point: [nx, ny],
    width: effectiveWidth,
    adjusted,
  };
}

function perpendicularDist(
  p: [number, number],
  a: [number, number],
  b: [number, number]
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function rdpSimplify(pts: [number, number][], eps: number): [number, number][] {
  if (pts.length <= 3) return pts;
  let maxDist = 0;
  let maxIdx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDist(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, maxIdx + 1), eps);
    const right = rdpSimplify(pts.slice(maxIdx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

/**
 * Moore-Neighbor contour tracer on a 1px-padded binary component mask.
 * Produces an ordered, closed polygon in normalized [0..1] coordinates.
 */
function traceComponentBoundary(
  compMask: Uint8Array,
  aw: number,
  ah: number,
  startX: number,
  startY: number
): [number, number][] {
  const pw = aw + 2;
  const ph = ah + 2;
  const padded = new Uint8Array(pw * ph);
  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      if (compMask[y * aw + x]) padded[(y + 1) * pw + (x + 1)] = 1;
    }
  }

  // 8-neighbors clockwise starting from West
  const dx = [-1, -1, 0, 1, 1, 1, 0, -1];
  const dy = [0, -1, -1, -1, 0, 1, 1, 1];

  const sx = startX + 1;
  const sy = startY + 1;
  let cx = sx;
  let cy = sy;
  let enterDir = 0; // entered from West (which is guaranteed 0 since sx, sy is top-leftmost)

  const poly: [number, number][] = [];
  const maxSteps = pw * ph * 2;
  let steps = 0;

  do {
    poly.push([
      Math.max(0, Math.min(1, (cx - 0.5) / aw)),
      Math.max(0, Math.min(1, (cy - 0.5) / ah)),
    ]);

    let found = false;
    // Start searching clockwise from the neighbor after backtrack
    const startSearch = (enterDir + 1) % 8;
    for (let k = 0; k < 8; k++) {
      const dir = (startSearch + k) % 8;
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (padded[ny * pw + nx] === 1) {
        cx = nx;
        cy = ny;
        // Backtrack direction from new pixel to previous pixel
        enterDir = (dir + 4) % 8;
        found = true;
        break;
      }
    }
    if (!found) break;
    steps++;
  } while ((cx !== sx || cy !== sy) && steps < maxSteps);

  return poly;
}

/**
 * Extract ordered, simplified closed polygons for each connected component in `mask`.
 * Sorted largest-first; each polygon has 3..maxPoints vertices.
 */
export function traceMaskPolygons(
  mask: Uint8Array,
  aw: number,
  ah: number,
  maxPoints = 400
): [number, number][][] {
  const n = aw * ah;
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  const components: { area: number; mask: Uint8Array; startX: number; startY: number }[] = [];

  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      const start = y * aw + x;
      if (!mask[start] || visited[start]) continue;

      const compMask = new Uint8Array(n);
      let head = 0;
      let tail = 0;
      visited[start] = 1;
      compMask[start] = 1;
      queue[tail++] = start;

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % aw;
        const cy = (curr - cx) / aw;
        const neighbors = [
          cx > 0 ? curr - 1 : -1,
          cx < aw - 1 ? curr + 1 : -1,
          cy > 0 ? curr - aw : -1,
          cy < ah - 1 ? curr + aw : -1,
        ];
        for (const ni of neighbors) {
          if (ni >= 0 && mask[ni] && !visited[ni]) {
            visited[ni] = 1;
            compMask[ni] = 1;
            queue[tail++] = ni;
          }
        }
      }

      if (tail >= 12) {
        components.push({ area: tail, mask: compMask, startX: x, startY: y });
      }
    }
  }

  components.sort((a, b) => b.area - a.area);

  const polygons: [number, number][][] = [];
  for (const comp of components) {
    const raw = traceComponentBoundary(comp.mask, aw, ah, comp.startX, comp.startY);
    if (raw.length < 3) continue;

    // Close loop for RDP then drop duplicate end point
    let eps = 1.2 / Math.max(aw, ah);
    let simplified = rdpSimplify([...raw, raw[0]], eps).slice(0, -1);
    while (simplified.length > maxPoints && eps < 0.05) {
      eps *= 1.35;
      simplified = rdpSimplify([...raw, raw[0]], eps).slice(0, -1);
    }
    if (simplified.length >= 3) {
      polygons.push(simplified.slice(0, maxPoints));
    }
  }

  return polygons;
}

/**
 * Photoshop-style Quick Selection: given brush seed points, grows an edge-aware
 * region constrained inside the detected garment silhouette, stopping at strong
 * internal seams, contrasting lapels, shirts, or buttons.
 */
export function quickSelectGrow(
  analysis: SilhouetteAnalysis,
  seedPoints: [number, number][],
  brushSize: number,
  selectionBoundary?: Uint8Array
): { mask: Uint8Array; polygons: [number, number][][] } {
  const { aw, ah, rgba, grad, fgMask, isComplexBackground } = analysis;
  const n = aw * ah;
  const sel = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  const canEnter = (i: number) => selectionBoundary
    ? selectionBoundary[i] === 1
    : isComplexBackground || fgMask[i] === 1;

  const brushRGrid = Math.max(1, Math.round((brushSize / 1600) * aw));
  const brushRSq = brushRGrid * brushRGrid;

  const seedSamples: { r: number; g: number; b: number; tol: number }[] = [];

  for (const [nx, ny] of seedPoints) {
    const cx = Math.max(0, Math.min(aw - 1, Math.floor(nx * aw)));
    const cy = Math.max(0, Math.min(ah - 1, Math.floor(ny * ah)));
    const ci = cy * aw + cx;
    if (!canEnter(ci)) continue;

    // Sample local 3x3 average color + local variance
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let cnt = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = cy + dy;
      if (yy < 0 || yy >= ah) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = cx + dx;
        if (xx < 0 || xx >= aw) continue;
        const i = yy * aw + xx;
        if (!canEnter(i)) continue;
        const k = i * 4;
        sr += rgba[k];
        sg += rgba[k + 1];
        sb += rgba[k + 2];
        cnt++;
      }
    }
    if (cnt === 0) continue;
    const ar = sr / cnt;
    const ag = sg / cnt;
    const ab = sb / cnt;

    let maxVar = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = cy + dy;
      if (yy < 0 || yy >= ah) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = cx + dx;
        if (xx < 0 || xx >= aw) continue;
        const i = yy * aw + xx;
        if (!canEnter(i)) continue;
        const k = i * 4;
        maxVar = Math.max(maxVar, colorDist(rgba[k], rgba[k + 1], rgba[k + 2], ar, ag, ab));
      }
    }

    const tol = Math.max(18, Math.min(44, maxVar * 1.6 + 18));
    seedSamples.push({ r: ar, g: ag, b: ab, tol });

    // Seed direct brush circle (only pixels matching seed color/chroma when complex bg)
    for (let dy = -brushRGrid; dy <= brushRGrid; dy++) {
      const yy = cy + dy;
      if (yy < 0 || yy >= ah) continue;
      for (let dx = -brushRGrid; dx <= brushRGrid; dx++) {
        if (dx * dx + dy * dy > brushRSq) continue;
        const xx = cx + dx;
        if (xx < 0 || xx >= aw) continue;
        const i = yy * aw + xx;
        if (!canEnter(i) || sel[i]) continue;
        const k = i * 4;
        if (
          colorDist(rgba[k], rgba[k + 1], rgba[k + 2], ar, ag, ab) > tol * 1.2 ||
          chromaDist(rgba[k], rgba[k + 1], rgba[k + 2], ar, ag, ab) > 20
        ) {
          continue;
        }
        sel[i] = 1;
        queue[tail++] = i;
      }
    }
  }

  const edgeBarrier = 26;
  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % aw;
    const cy = (curr - cx) / aw;
    const ck = curr * 4;

    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < aw - 1 ? curr + 1 : -1,
      cy > 0 ? curr - aw : -1,
      cy < ah - 1 ? curr + aw : -1,
    ];

    for (const ni of neighbors) {
      if (ni < 0 || sel[ni] || !canEnter(ni)) continue;
      if (grad[ni] > edgeBarrier) continue;

      const nk = ni * 4;
      const stepDiff = colorDist(
        rgba[ck],
        rgba[ck + 1],
        rgba[ck + 2],
        rgba[nk],
        rgba[nk + 1],
        rgba[nk + 2]
      );
      if (stepDiff > 18) continue;

      // Must stay within both color & chroma tolerance of at least one brush seed
      let matchesSeed = false;
      for (const s of seedSamples) {
        if (
          colorDist(rgba[nk], rgba[nk + 1], rgba[nk + 2], s.r, s.g, s.b) <= s.tol &&
          chromaDist(rgba[nk], rgba[nk + 1], rgba[nk + 2], s.r, s.g, s.b) <= 18
        ) {
          matchesSeed = true;
          break;
        }
      }
      if (!matchesSeed) continue;

      sel[ni] = 1;
      queue[tail++] = ni;
    }
  }

  return {
    mask: sel,
    polygons: traceMaskPolygons(sel, aw, ah, 400),
  };
}

/**
 * Convert secondary disconnected mask islands into compact horizontal fill strokes
 * so multi-part selections (e.g. two trouser legs) render cleanly in `GarmentRegion`.
 */
export function maskToFillStrokes(
  mask: Uint8Array,
  aw: number,
  ah: number,
  maxStrokes = 140
): { points: [number, number][]; width: number; erase: boolean }[] {
  const strokes: { points: [number, number][]; width: number; erase: boolean }[] = [];
  const stepY = Math.max(1, Math.ceil(ah / maxStrokes));
  const width = Math.max(2 / 800, (stepY * 1.35) / aw);

  for (let y = 0; y < ah; y += stepY) {
    let x = 0;
    while (x < aw) {
      while (x < aw && !mask[y * aw + x]) x++;
      if (x >= aw) break;
      const startX = x;
      while (x < aw && mask[y * aw + x]) x++;
      const endX = x - 1;
      if (strokes.length < maxStrokes) {
        strokes.push({
          points: [
            [(startX + 0.5) / aw, (y + 0.5) / ah],
            [(endX + 0.5) / aw, (y + 0.5) / ah],
          ],
          width,
          erase: false,
        });
      }
    }
  }
  return strokes;
}

