"use client";

/**
 * Suit Studio Canvas 2D Compositor (`GarmentCanvas`).
 *
 * Renders both:
 *  1. Photographic fabric swatches (Orhanza luxury cloths & Store Owner CMS uploaded swatches) with trilinear mipmapping.
 *  2. Suit Studio procedural & custom solid-colour fabrics (`solid`, `stripe`, `check`, `custom-colour`).
 *  3. Both isolated studio cutouts (`cutoutWhiteBg: true`) and full garment photographs (`SUIT_STUDIO_SAMPLE` & CMS templates)
 *     with `baseLuminance`, `protectWhite`, `exclude` regions, `lapel` grain rotation / black satin contrast, and `button` finishes.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { WHITE_COTTON, type Fabric, type Gender } from "@/lib/custom-made";
import { garmentFit } from "@/lib/garment-fit";
import type { Lining } from "@/lib/linings";
import { openGarment, openingFor, type Opening } from "@/lib/open-jacket";
import { getTie, tieCollar, tieMap, type Tie, type TieCollar, type TieCut } from "@/lib/ties";
import {
  buttonFinish,
  DEFAULT_DETAILS,
  type GarmentRegion,
  type GarmentTemplate,
  type TailoringDetails,
} from "@/lib/garments";

const MASTER_MAX = 960;
const EXPORT_MAX = 1100;

export type PreparedGarment = {
  w: number;
  h: number;
  source: Uint8ClampedArray;
  bgAlpha: Uint8ClampedArray;
  clothAlpha: Uint8ClampedArray;
  lapelAlpha: Uint8ClampedArray;
  lapelAngle: Float32Array;
  buttonAlpha: Uint8ClampedArray;
  rawLum: Float32Array;
  shadeMult: Float32Array;
  ridgeSheen: Float32Array;
  foldShiftX: Float32Array;
  calibratedLuminance: number;
};

type MipLevel = {
  w: number;
  h: number;
  data: Float32Array;
};

type MipTexture = {
  levels: MipLevel[];
  aspect: number;
};

const garmentCache = new Map<string, Promise<PreparedGarment>>();
const textureCache = new Map<string, Promise<MipTexture | null>>();

export function loadStudioImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The image could not be opened. Use a JPG, PNG or WebP photograph."));
    img.src = url;
  });
}

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

const hexRgb = (hex: string): [number, number, number] => {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#344960";
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
};

const fract = (x: number) => x - Math.floor(x);
// Meet each swatch edge with its reflection so lighting differences don't create bands.
const mirrorRepeat = (t: number, inset: number) =>
  Math.max(inset, Math.min(1 - inset, 1 - Math.abs(2 * fract(t / 2) - 1)));
const noise = (x: number, y: number) => fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);

/** Keeps highlights inside the range without changing their hue: returns the factor for all three channels. */
const highlightRoom = (peak: number) => (peak <= 205 ? 1 : (205 + 46 * (1 - Math.exp(-(peak - 205) / 60))) / peak);

const softByte = (v: number) => {
  if (v <= 0) return 0;
  if (v <= 228) return v;
  return Math.min(255, 228 + 27 * (1 - Math.exp(-(v - 228) / 42)));
};

export function polyPath(points: [number, number][], w: number, h: number) {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x * w, y * h) : p.moveTo(x * w, y * h)));
  p.closePath();
  return p;
}

export function paintRegionAlpha(
  ctx: CanvasRenderingContext2D,
  r: GarmentRegion,
  w: number,
  h: number,
  colour = "#ffffff"
) {
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  if ((r.points?.length ?? 0) >= 3) ctx.fill(polyPath(r.points, w, h));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of r.strokes ?? []) {
    if (!s.points.length) continue;
    ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
    ctx.lineWidth = s.width * w;
    if (s.points.length === 1) {
      ctx.beginPath();
      ctx.arc(s.points[0][0] * w, s.points[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = "source-over";
}

export function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    let count = 0;
    for (let dx = 0; dx <= radius && dx < w; dx++) {
      sum += src[row + dx];
      count++;
    }
    for (let x = 0; x < w; x++) {
      if (x > 0) {
        const addX = x + radius;
        const remX = x - radius - 1;
        if (addX < w) {
          sum += src[row + addX];
          count++;
        }
        if (remX >= 0) {
          sum -= src[row + remX];
          count--;
        }
      }
      tmp[row + x] = sum / count;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    let count = 0;
    for (let dy = 0; dy <= radius && dy < h; dy++) {
      sum += tmp[dy * w + x];
      count++;
    }
    for (let y = 0; y < h; y++) {
      if (y > 0) {
        const addY = y + radius;
        const remY = y - radius - 1;
        if (addY < h) {
          sum += tmp[addY * w + x];
          count++;
        }
        if (remY >= 0) {
          sum -= tmp[remY * w + x];
          count--;
        }
      }
      out[y * w + x] = sum / count;
    }
  }
  return out;
}

function templateCacheKey(t: GarmentTemplate): string {
  return `${t.id}::${t.revision ?? 0}::${t.baseLuminance ?? "auto"}::${t.protectWhite ? 1 : 0}::${t.cacheKey ?? ""}`;
}

export function invalidateGarmentCache(idPrefix?: string) {
  if (!idPrefix) {
    garmentCache.clear();
    return;
  }
  for (const key of garmentCache.keys()) {
    if (key.startsWith(idPrefix)) garmentCache.delete(key);
  }
}

export function prepareGarment(template: GarmentTemplate): Promise<PreparedGarment> {
  const key = templateCacheKey(template);
  let cached = garmentCache.get(key);
  if (!cached) {
    if (garmentCache.size > 40) {
      for (const k of garmentCache.keys()) {
        if (k.startsWith("draft")) garmentCache.delete(k);
      }
    }
    cached = loadStudioImage(template.image).then((img) => {
      const ratio = Math.min(1, MASTER_MAX / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      const n = w * h;

      const sc = document.createElement("canvas");
      sc.width = w;
      sc.height = h;
      const sx = sc.getContext("2d", { willReadFrequently: true })!;
      sx.drawImage(img, 0, 0, w, h);
      const source = sx.getImageData(0, 0, w, h).data;

      const layer = document.createElement("canvas");
      layer.width = w;
      layer.height = h;
      const lx = layer.getContext("2d", { willReadFrequently: true })!;

      const accum = document.createElement("canvas");
      accum.width = w;
      accum.height = h;
      const ax = accum.getContext("2d", { willReadFrequently: true })!;

      // 1. Fabric + lapel union
      ax.clearRect(0, 0, w, h);
      for (const r of template.regions) {
        if (r.kind !== "fabric" && r.kind !== "lapel") continue;
        paintRegionAlpha(lx, r, w, h);
        ax.drawImage(layer, 0, 0);
      }
      const fabricData = ax.getImageData(0, 0, w, h).data;

      // 2. Exclude union (keeps original shirt, mannequin, lining & background untouched)
      ax.clearRect(0, 0, w, h);
      for (const r of template.regions) {
        if (r.kind !== "exclude") continue;
        paintRegionAlpha(lx, r, w, h);
        ax.drawImage(layer, 0, 0);
      }
      const excludeData = ax.getImageData(0, 0, w, h).data;

      // 3. Button union
      ax.clearRect(0, 0, w, h);
      for (const r of template.regions) {
        if (r.kind !== "button") continue;
        paintRegionAlpha(lx, r, w, h);
        ax.drawImage(layer, 0, 0);
      }
      const buttonData = ax.getImageData(0, 0, w, h).data;

      // 4. Lapel alpha + rotation (with 1px soft seam feathering for crisp silk-satin facing transitions)
      const rawLapelAlpha = new Float32Array(n);
      const lapelAngle = new Float32Array(n);
      for (const r of template.regions) {
        if (r.kind !== "lapel") continue;
        paintRegionAlpha(lx, r, w, h);
        const ld = lx.getImageData(0, 0, w, h).data;
        const rot = r.rotation || 0;
        for (let i = 0; i < n; i++) {
          const a = ld[i * 4 + 3];
          if (a >= rawLapelAlpha[i] && a > 0) {
            rawLapelAlpha[i] = a;
            lapelAngle[i] = rot;
          }
        }
      }
      const blurredLapel = boxBlur(rawLapelAlpha, w, h, 1);
      const lapelAlpha = new Uint8ClampedArray(n);
      for (let i = 0; i < n; i++) {
        lapelAlpha[i] = Math.round(blurredLapel[i]);
      }

      const rawLum = new Float32Array(n);
      const bgAlpha = new Uint8ClampedArray(n);
      const clothAlpha = new Uint8ClampedArray(n);
      const buttonAlpha = new Uint8ClampedArray(n);
      const hasLumCut = Array.isArray(template.lumCut);
      const [cutLo, cutHi] = template.lumCut ?? [232, 250];
      const cutoutBg = !!template.cutoutWhiteBg;
      const protectWhite = !!template.protectWhite;

      for (let i = 0; i < n; i++) {
        const k = i * 4;
        const l = 0.2126 * source[k] + 0.7152 * source[k + 1] + 0.0722 * source[k + 2];
        rawLum[i] = l;
        bgAlpha[i] = cutoutBg
          ? Math.round((source[k + 3] / 255) * (1 - smoothstep(236, 250, l)) * 255)
          : source[k + 3];

        const fCov = fabricData[k + 3] / 255;
        const exCov = excludeData[k + 3] / 255;
        let lumKeep = 1;
        if (hasLumCut) {
          lumKeep = 1 - smoothstep(cutLo, cutHi, l);
        } else if (protectWhite) {
          lumKeep = Math.max(0, Math.min(1, (250 - l) / 20));
        }
        clothAlpha[i] = Math.round(fCov * (1 - exCov) * lumKeep * 255);
        buttonAlpha[i] = Math.round((buttonData[k + 3] / 255) * (1 - exCov) * 255);
      }

      const baseLumMap = template.smoothShade
        ? boxBlur(rawLum, w, h, template.smoothShade)
        : new Float32Array(rawLum);

      // Calibrate baseLuminance from interior cloth pixels (or use explicit CMS value)
      const samples: number[] = [];
      const sampleCeil = hasLumCut ? cutLo * 0.85 : protectWhite ? 235 : 252;
      for (let i = 0; i < n; i += 7) {
        if (clothAlpha[i] > 200 && buttonAlpha[i] === 0 && rawLum[i] < sampleCeil) {
          samples.push(baseLumMap[i]);
        }
      }
      samples.sort((a, b) => a - b);
      const autoLum = Math.max(8, Math.round(samples[Math.floor(samples.length / 2)] || 120));
      const baseLuminance =
        typeof template.baseLuminance === "number" && Number.isFinite(template.baseLuminance)
          ? Math.max(8, template.baseLuminance)
          : autoLum;

      // Clamp luminance spikes on 2px anti-aliased transition edges touching lining or studio white
      const cleanLum = new Float32Array(baseLumMap);
      const boundaryThresh = hasLumCut ? cutLo : 242;
      for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - 2);
        const y1 = Math.min(h - 1, y + 2);
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (cleanLum[i] <= baseLuminance) continue;
          const x0 = Math.max(0, x - 2);
          const x1 = Math.min(w - 1, x + 2);
          let nearBoundary = false;
          for (let yy = y0; yy <= y1 && !nearBoundary; yy++) {
            const rOff = yy * w;
            for (let xx = x0; xx <= x1; xx++) {
              if (rawLum[rOff + xx] > boundaryThresh || clothAlpha[rOff + xx] < 180) {
                nearBoundary = true;
                break;
              }
            }
          }
          if (nearBoundary) cleanLum[i] = baseLuminance;
        }
      }

      const interiorNorm = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        interiorNorm[i] =
          clothAlpha[i] > 180 ? Math.min(1.8, Math.max(0.05, cleanLum[i] / baseLuminance)) : 1.0;
      }

      const blurR = Math.max(8, Math.round(w * 0.018));
      const macroNorm = boxBlur(boxBlur(interiorNorm, w, h, blurR), w, h, blurR);
      const shadeMult = new Float32Array(n);
      const ridgeSheen = new Float32Array(n);
      const isStudioPhoto = !hasLumCut;

      for (let i = 0; i < n; i++) {
        const norm = interiorNorm[i];
        if (isStudioPhoto) {
          // Suit Studio calibrated luminance curve with crisp seam & fold preservation
          const macro = Math.max(0.15, macroNorm[i]);
          const localRelief = Math.pow(Math.max(0.3, Math.min(1.55, norm / macro)), 1.18);
          const form = Math.pow(Math.max(0.02, norm), 0.96);
          shadeMult[i] = Math.max(0.14, Math.min(1.7, form * Math.pow(localRelief, 0.35)));
          const above = Math.max(0, norm - 1.02);
          ridgeSheen[i] = Math.min(26, Math.pow(above, 1.1) * 20);
        } else {
          const macro = Math.max(0.15, macroNorm[i]);
          const creaseDetail = Math.pow(Math.max(0.25, Math.min(1.6, norm / macro)), 1.42);
          const formShadow = Math.pow(macro, 1.08);
          shadeMult[i] = Math.max(0.14, Math.min(1.52, formShadow * creaseDetail));
          const above = Math.max(0, norm * creaseDetail - 0.96);
          ridgeSheen[i] = Math.min(34, Math.pow(above, 1.12) * 28);
        }
      }

      // Folds push the pattern sideways a little. Only cloth counts towards the blur, so outlines don't bend the stripes.
      const foldR = Math.max(6, Math.round(w * 0.016));
      const spreadFold = (map: Float32Array) => boxBlur(boxBlur(map, w, h, foldR), w, h, foldR);
      const inCloth = Float32Array.from(clothAlpha, (a) => (a > 180 ? 1 : 0));
      const foldWeight = spreadFold(inCloth);
      const smoothFold = spreadFold(interiorNorm.map((v, i) => v * inCloth[i]));
      for (let i = 0; i < n; i++) smoothFold[i] = foldWeight[i] > 0.01 ? smoothFold[i] / foldWeight[i] : 1;
      const foldShiftX = new Float32Array(n);
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const i = row + x;
          if (clothAlpha[i] < 180) continue;
          const gx = (smoothFold[i + 1] - smoothFold[i - 1]) * 0.5;
          foldShiftX[i] = Math.max(-0.014, Math.min(0.014, gx * 0.35));
        }
      }

      return {
        w,
        h,
        source,
        bgAlpha,
        clothAlpha,
        lapelAlpha,
        lapelAngle,
        buttonAlpha,
        rawLum,
        shadeMult,
        ridgeSheen,
        foldShiftX,
        calibratedLuminance: Math.max(template.builtin ? 8 : 30, Math.min(250, autoLum)),
      };
    });
    garmentCache.set(key, cached);
  }
  return cached;
}

/**
 * Computes median luminance across marked `fabric` regions (Suit Studio `Auto calibrate` button).
 */
export async function calibrateTemplateLuminance(
  imageUrl: string,
  regions: GarmentRegion[]
): Promise<number | null> {
  const img = await loadStudioImage(imageUrl);
  const ratio = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));

  const sc = document.createElement("canvas");
  sc.width = w;
  sc.height = h;
  const sx = sc.getContext("2d", { willReadFrequently: true })!;
  sx.drawImage(img, 0, 0, w, h);
  const src = sx.getImageData(0, 0, w, h).data;

  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  const lx = layer.getContext("2d", { willReadFrequently: true })!;

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mx = mask.getContext("2d", { willReadFrequently: true })!;

  for (const r of regions) {
    if (r.kind !== "fabric") continue;
    paintRegionAlpha(lx, r, w, h);
    mx.drawImage(layer, 0, 0);
  }
  mx.globalCompositeOperation = "destination-out";
  for (const r of regions) {
    if (r.kind !== "exclude") continue;
    paintRegionAlpha(lx, r, w, h);
    mx.drawImage(layer, 0, 0);
  }
  const maskData = mx.getImageData(0, 0, w, h).data;

  const samples: number[] = [];
  const total = w * h;
  for (let i = 0; i < total; i += 7) {
    const k = i * 4;
    if (maskData[k + 3] > 200) {
      samples.push(0.2126 * src[k] + 0.7152 * src[k + 1] + 0.0722 * src[k + 2]);
    }
  }
  if (!samples.length) return null;
  samples.sort((a, b) => a - b);
  return Math.max(30, Math.min(250, Math.round(samples[Math.floor(samples.length / 2)])));
}

/**
 * Swatch photographs are lit slightly unevenly, which shows as bands where the tiles meet. Fit a gentle quadratic surface to
 * the brightness and divide it out; it is far too smooth to touch a weave, stripe or check.
 */
function evenLight(data: Float32Array, w: number, h: number) {
  const terms = (x: number, y: number) => [1, x, y, x * x, y * y, x * y];
  const m = Array.from({ length: 6 }, () => new Float64Array(7));
  let mean = 0, count = 0;
  for (let y = 2; y < h; y += 4) {
    for (let x = 2; x < w; x += 4) {
      const i = (y * w + x) * 3;
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      const t = terms((x / w) * 2 - 1, (y / h) * 2 - 1);
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) m[r][c] += t[r] * t[c];
        m[r][6] += t[r] * l;
      }
      mean += l;
      count++;
    }
  }
  mean /= count;
  for (let p = 0; p < 6; p++) {
    for (let r = 0; r < 6; r++) {
      if (r === p) continue;
      const f = m[r][p] / m[p][p];
      for (let c = p; c < 7; c++) m[r][c] -= f * m[p][c];
    }
  }
  const k = m.map((row, r) => row[6] / row[r]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = terms((x / w) * 2 - 1, (y / h) * 2 - 1);
      let fit = 0;
      for (let r = 0; r < 6; r++) fit += k[r] * t[r];
      const gain = Math.max(0.7, Math.min(1.4, (mean + 2) / Math.max(1, fit + 2)));
      const i = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, data[i + c] * gain);
    }
  }
}

export function prepareTexture(url: string): Promise<MipTexture | null> {
  if (!url) return Promise.resolve(null);
  let cached = textureCache.get(url);
  if (!cached) {
    cached = loadStudioImage(url).then((img) => {
      const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
      const w0 = 512;
      const h0 = 512;
      const c = document.createElement("canvas");
      c.width = w0;
      c.height = h0;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w0, h0);
      ctx.drawImage(img, 0, 0, w0, h0);
      const rgba = ctx.getImageData(0, 0, w0, h0).data;

      const d0 = new Float32Array(w0 * h0 * 3);
      for (let i = 0; i < w0 * h0; i++) {
        d0[i * 3] = rgba[i * 4];
        d0[i * 3 + 1] = rgba[i * 4 + 1];
        d0[i * 3 + 2] = rgba[i * 4 + 2];
      }

      evenLight(d0, w0, h0);

      const levels: MipLevel[] = [{ w: w0, h: h0, data: d0 }];
      let pw = w0;
      let ph = h0;
      let prev = d0;
      while (pw > 16 && ph > 16) {
        const nw = pw >> 1;
        const nh = ph >> 1;
        const next = new Float32Array(nw * nh * 3);
        for (let y = 0; y < nh; y++) {
          const y0 = y * 2;
          const y1 = y0 + 1;
          for (let x = 0; x < nw; x++) {
            const x0 = x * 2;
            const x1 = x0 + 1;
            const i00 = (y0 * pw + x0) * 3;
            const i10 = (y0 * pw + x1) * 3;
            const i01 = (y1 * pw + x0) * 3;
            const i11 = (y1 * pw + x1) * 3;
            const dst = (y * nw + x) * 3;
            next[dst] = 0.25 * (prev[i00] + prev[i10] + prev[i01] + prev[i11]);
            next[dst + 1] = 0.25 * (prev[i00 + 1] + prev[i10 + 1] + prev[i01 + 1] + prev[i11 + 1]);
            next[dst + 2] = 0.25 * (prev[i00 + 2] + prev[i10 + 2] + prev[i01 + 2] + prev[i11 + 2]);
          }
        }
        levels.push({ w: nw, h: nh, data: next });
        pw = nw;
        ph = nh;
        prev = next;
      }

      return { levels, aspect };
    });
    textureCache.set(url, cached);
  }
  return cached;
}

export function warmGarmentAndFabric(template: GarmentTemplate, fabric: Fabric) {
  void prepareGarment(template);
  if (fabric.image) void prepareTexture(fabric.image);
}

function sampleMipBilinear(mip: MipLevel, uNorm: number, vNorm: number, out: [number, number, number]) {
  const { w, h, data } = mip;
  let fx = (uNorm - Math.floor(uNorm)) * w - 0.5;
  let fy = (vNorm - Math.floor(vNorm)) * h - 0.5;
  if (fx < 0) fx += w;
  if (fy < 0) fy += h;

  const x0 = Math.floor(fx) % w;
  const y0 = Math.floor(fy) % h;
  const x1 = (x0 + 1) % w;
  const y1 = (y0 + 1) % h;
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  const i00 = (y0 * w + x0) * 3;
  const i10 = (y0 * w + x1) * 3;
  const i01 = (y1 * w + x0) * 3;
  const i11 = (y1 * w + x1) * 3;

  out[0] = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11;
  out[1] = data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11;
  out[2] = data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11;
}

function sampleTrilinear(
  tex: MipTexture,
  uNorm: number,
  vNorm: number,
  lod: number,
  tmpA: [number, number, number],
  tmpB: [number, number, number]
) {
  const maxIdx = tex.levels.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, lod));
  const l0 = Math.floor(clamped);
  const l1 = Math.min(maxIdx, l0 + 1);
  const frac = clamped - l0;
  sampleMipBilinear(tex.levels[l0], uNorm, vNorm, tmpA);
  if (frac < 0.01 || l0 === l1) return;
  sampleMipBilinear(tex.levels[l1], uNorm, vNorm, tmpB);
  tmpA[0] = tmpA[0] * (1 - frac) + tmpB[0] * frac;
  tmpA[1] = tmpA[1] * (1 - frac) + tmpB[1] * frac;
  tmpA[2] = tmpA[2] * (1 - frac) + tmpB[2] * frac;
}

/** Weave and pattern of a drawn cloth: a fine twill with uneven yarns, and lines with soft, unbroken edges. `tile` is in pixels. */
function proceduralFactor(kind: Fabric["kind"], uNorm: number, vNorm: number, x: number, y: number, tile: number): number {
  const rib = Math.sin((x + y) * 1.85);
  const pattern = 1 + rib * 0.03 + (noise(x, y) - 0.5) * 0.05 + (noise(x, 7) - 0.5) * 0.025 + (noise(3, y) - 0.5) * 0.025;
  const line = (at: number) => Math.max(0, Math.min(1, tile * 0.02 + 0.55 - Math.abs(fract(at + 0.5) - 0.5) * tile));
  if (kind === "stripe") return pattern + line(uNorm) * (0.42 + 0.08 * rib);
  if (kind === "check") return pattern + Math.max(line(uNorm), line(vNorm)) * (0.28 + 0.06 * rib);
  return pattern;
}

/** Paints the chosen lining behind the jacket fronts of a finished frame. */
export function paintLining(
  frame: ImageData,
  opening: Opening,
  open: boolean,
  tex: MipTexture,
  lining: Lining,
  fabric: Fabric
) {
  const { width: w, height: h, data } = frame;
  const { edges, neck, hem, fold } = openGarment(opening, open);
  const tile = lining.repeat * w;
  const lod = Math.max(0, Math.log2(tex.levels[0].w / tile) - 0.35);
  const cloth = hexRgb(fabric.hex);
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [0, 0, 0];
  const strip = 0.011 * h;
  const hemY = hem * h;
  const shadow = (open ? 0.03 : 0.02) * w;

  for (let y = 0; y < h; y++) {
    if (y > hemY + 1) break;
    const v = (y + 0.5) / h;
    const [leftEdge, rightEdge] = edges(v);
    const left = leftEdge * w;
    const right = rightEdge * w;
    if (right - left < 0.5) continue;
    const mid = (fold * w + (left + right) / 2) / 2;
    for (let x = Math.max(0, Math.floor(left) - 1); x <= Math.min(w - 1, Math.ceil(right)); x++) {
      const top = neck((x + 0.5) / w) * h;
      const cover = Math.max(0, Math.min(1, x + 1 - left)) * Math.max(0, Math.min(1, right - x))
        * Math.max(0, Math.min(1, y + 1 - top)) * Math.max(0, Math.min(1, hemY - y));
      if (cover <= 0) continue;

      // The back curves away from the viewer, so the print tightens towards the sides.
      const half = 0.25 * w;
      const across = Math.max(-0.98, Math.min(0.98, (x + 0.5 - mid) / half));
      const drape = Math.sin(across * 9 + v * 2.2) * 0.5 + Math.sin(across * 4.3 - v * 3) * 0.5;
      const px = Math.asin(across * 0.92) * half + drape * 0.004 * w;
      const py = y - top + across * across * 0.02 * h;
      sampleTrilinear(tex, px / tile + 0.5, py / tile, lod, a, b);

      const pleat = (x + 0.5 - fold * w) / w;
      const seam = Math.exp(-((pleat / 0.0022) ** 2)) * 0.3 - Math.exp(-(((pleat - 0.007) / 0.005) ** 2)) * 0.1;
      const cast = 0.62 * Math.exp(-Math.max(0, x - left) / shadow) + 0.5 * Math.exp(-Math.max(0, right - x) / shadow);
      const collar = 0.5 * Math.exp(-Math.max(0, y - top) / (0.022 * h));
      const shade = Math.max(0.1, (0.97 - 0.26 * across * across + drape * 0.13) * (1 - Math.min(0.8, cast)) * (1 - collar) * (1 - seam) * (1 - 0.16 * v));
      const sheen = Math.max(0, drape) ** 2 * 22 * (1 - Math.min(1, cast * 1.4)) * (1 - collar);

      const hemCloth = y > hemY - strip;
      const k = (y * w + x) * 4;
      const base = data[k + 3] / 255 * (1 - cover);
      const alpha = cover + base;
      for (let c = 0; c < 3; c++) {
        const colour = hemCloth ? cloth[c] * 0.55 * shade : softByte(a[c] * shade + sheen);
        data[k + c] = (colour * cover + data[k + c] * base) / alpha;
      }
      data[k + 3] = alpha * 255;
    }
  }
}

export type TieRelief = { w: number; h: number; layers: Float32Array[] };
const TIE_ORIGIN = { x: 150, y: 24 };
const reliefCache = new Map<string, Promise<TieRelief>>();

/** Loads a tie light map: three tiles holding light/gloss/coverage, cloth offset, and shadow/part. */
export function prepareTie(url: string): Promise<TieRelief> {
  const cached = reliefCache.get(url);
  if (cached) return cached;
  const loading = loadStudioImage(url).then((img) => {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const w = canvas.width / 3, h = canvas.height;
    const read = (tile: number, channel: number, scale: number, offset = 0) => {
      const out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        out[y * w + x] = (data[(y * w * 3 + tile * w + x) * 4 + channel] / 255) * scale + offset;
      }
      return out;
    };
    return { w, h, layers: [read(0, 0, 1.4), read(0, 1, 1), read(0, 2, 1), read(1, 0, 128, -64), read(1, 1, 128, -64), read(2, 0, 1), read(2, 1, 1)] };
  });
  loading.catch(() => reliefCache.delete(url));
  reliefCache.set(url, loading);
  return loading;
}

/** Eases the button-down leaves apart, as a knot does, so they frame it instead of hiding behind it. */
function spreadLeaves(frame: ImageData, collar: TieCollar, k: number) {
  const { width: w, height: h, data } = frame;
  const steps = [[0, 0], [8, 4], [22, 17], [41, 25], [75, 18], [99, 3], [120, 0]];
  const from = Math.max(0, Math.floor(collar.top / k)), to = Math.min(h, Math.ceil((collar.top + 120) / k));
  const row = new Uint8ClampedArray(w * 4);
  for (let py = from; py < to; py++) {
    const y = (py + 0.5) * k - collar.top;
    const n = steps.findIndex(([at]) => at >= y);
    if (n < 1) continue;
    const [y0, p0] = steps[n - 1], [y1, p1] = steps[n];
    const push = p0 + ((p1 - p0) * (y - y0)) / (y1 - y0);
    row.set(data.subarray(py * w * 4, (py + 1) * w * 4));
    for (let px = Math.max(0, Math.floor((collar.x - 175) / k)); px < Math.min(w, (collar.x + 175) / k); px++) {
      const x = (px + 0.5) * k - collar.x, d = Math.abs(x);
      const ease = d < 20 ? d / 20 : 1 - smoothstep(60, 175, d);
      const source = Math.max(0, Math.min(w - 1.001, (collar.x + x - Math.sign(x) * push * ease) / k - 0.5));
      const i = Math.floor(source), f = source - i;
      for (let c = 0; c < 4; c++) data[(py * w + px) * 4 + c] = row[i * 4 + c] * (1 - f) + row[(i + 1) * 4 + c] * f;
    }
  }
}

/** Lays a tie or bow tie over a finished shirt frame, colouring its relief with the chosen silk. */
export function paintTie(
  frame: ImageData,
  collar: TieCollar,
  relief: TieRelief,
  tex: MipTexture,
  { tie, cut }: { tie: Tie; cut: TieCut },
  gender: Gender = "men"
) {
  const { width: w, height: h, data } = frame;
  const k = 1122 / w; // Work in pixels of the shirt photograph.
  const bow = cut.kind === "bow";
  if (!bow && collar.leaf === "button") spreadLeaves(frame, collar, k);
  const tile = tie.repeat * 1122;
  const lod = Math.max(0, Math.log2((tex.levels[0].w * k) / tile) - 0.5);
  // The point rests at the trouser waistband, which sits higher on the women's fit.
  const squeeze = !bow && gender === "women" ? 476 / 382 : 1;
  const turn = bow ? Math.PI / 2 : (cut.id === "windsor" ? -14 : -38) * (Math.PI / 180);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [0, 0, 0];
  const [light, gloss, cover, du, dv, shadow, part] = relief.layers;

  const x0 = Math.max(0, Math.floor((collar.x - TIE_ORIGIN.x) / k));
  const x1 = Math.min(w, Math.ceil((collar.x + relief.w - TIE_ORIGIN.x) / k));
  for (let py = Math.max(0, Math.floor((collar.top - TIE_ORIGIN.y) / k)); py < h; py++) {
    const y = (py + 0.5) * k - collar.top;
    const my = (y > 300 ? 300 + (y - 300) * squeeze : y) + TIE_ORIGIN.y - 0.5;
    if (my < 0 || my >= relief.h - 1) continue;
    for (let px = x0; px < x1; px++) {
      const i = (py * w + px) * 4;
      if (!data[i + 3]) continue;
      const x = (px + 0.5) * k - collar.x;
      const mx = x + TIE_ORIGIN.x - 0.5;
      if (mx < 0 || mx >= relief.w - 1) continue;
      const ix = Math.floor(mx), iy = Math.floor(my), fx = mx - ix, fy = my - iy;
      const j = iy * relief.w + ix;
      const at = (m: Float32Array) =>
        (m[j] * (1 - fx) + m[j + 1] * fx) * (1 - fy) + (m[j + relief.w] * (1 - fx) + m[j + relief.w + 1] * fx) * fy;
      // Fade the shadow out at the border of the map.
      const rim = Math.min(1, mx / 24, (relief.w - 1 - mx) / 24, (relief.h - 1 - my) / 16);
      const shade = 1 - (1 - Math.min(1, at(shadow))) * 0.8 * rim;
      const alpha = at(cover);
      if (alpha <= 0) {
        for (let c = 0; c < 3; c++) data[i + c] *= shade;
        continue;
      }
      // Average light over covered samples only, and never blend two separate parts of the cloth.
      const near = [j, j + 1, j + relief.w, j + relief.w + 1];
      const weight = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
      let best = 0, total = 0, l = 0, g = 0;
      for (let n = 0; n < 4; n++) {
        const share = weight[n] * cover[near[n]];
        total += share; l += share * light[near[n]]; g += share * gloss[near[n]];
        if (share > weight[best] * cover[near[best]]) best = n;
      }
      l /= total; g /= total;
      const lead = part[near[best]] > 0.5;
      let ou = 0, ov = 0, kept = 0;
      for (let n = 0; n < 4; n++) {
        if (!cover[near[n]] || part[near[n]] > 0.5 !== lead) continue;
        ou += weight[n] * du[near[n]]; ov += weight[n] * dv[near[n]]; kept += weight[n];
      }
      let u = x + ou / kept, v = y + ov / kept;
      if (lead) [u, v] = [u * cos - v * sin + 31, u * sin + v * cos + 17];
      sampleTrilinear(tex, u / tile, v / tile, lod, a, b);
      // Weave: fine twill ribs with slight irregularity, stronger on matt cloth.
      const weave = 1 + (Math.sin((u + v) * 1.45) * 0.03 + (noise(px, py) - 0.5) * 0.06) * (1.3 - tie.sheen * 0.7);
      const shine = g * (10 + 58 * tie.sheen);
      const lit = Math.pow(l, 1.12) * 1.02 * weave;
      for (let c = 0; c < 3; c++) {
        const cloth = softByte(a[c] * lit + shine * (0.55 + (0.45 * a[c]) / 255));
        data[i + c] = data[i + c] * shade * (1 - alpha) + cloth * alpha;
      }
    }
  }
}

/** Average brightness of a cloth, 0 to 255, from the smallest version of its swatch. */
function clothBrightness(tex: MipTexture | null, fallback: number) {
  if (!tex) return fallback;
  const { data } = tex.levels[tex.levels.length - 1];
  let sum = 0;
  for (let i = 0; i < data.length; i += 3) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return sum / (data.length / 3);
}

export function renderScaledComposite(
  prep: PreparedGarment,
  template: GarmentTemplate,
  fabric: Fabric,
  tex: MipTexture | null,
  details: TailoringDetails,
  original: boolean,
  outW: number,
  outH: number,
  gender: Gender = "men",
  opening: Opening | null = null
): ImageData {
  const {
    w: sw,
    h: sh,
    source,
    bgAlpha,
    clothAlpha,
    lapelAlpha,
    lapelAngle,
    buttonAlpha,
    rawLum,
    shadeMult,
    ridgeSheen,
    foldShiftX,
  } = prep;
  const out = new Uint8ClampedArray(outW * outH * 4);

  const btnSpec = buttonFinish(details.buttonFinish);
  const btnRgb = btnSpec.hex ? hexRgb(btnSpec.hex) : null;
  const baseRgb = hexRgb(fabric.hex);
  const clothLum = 0.2126 * baseRgb[0] + 0.7152 * baseRgb[1] + 0.0722 * baseRgb[2];
  const sheenScale = Math.max(0.22, 1 - clothLum / 290);
  // The trousers were photographed in dark cloth, whose deep shadows and shine look like satin on a pale one. Pale cloths get
  // a gentler version of the same light; anything darker than a mid grey is left exactly as photographed.
  const brightness = clothBrightness(tex, clothLum);
  const pale = template.piece === "trousers" ? smoothstep(110, 165, brightness) : 0;
  const contrast = 1 - 0.58 * pale;
  // Judged on the cloth as a whole, so its light and dark yarns keep their contrast in the highlights.
  const brightRatio = smoothstep(130, 230, brightness);

  const repeatVal = Math.max(4, details.repeatValue || fabric.repeat || 28);
  const repeatScale = repeatVal / 28;
  const isProcedural = !tex;
  const tileW = isProcedural
    ? Math.max(4, (repeatVal * outW) / 800)
    : Math.max(14, template.repeat * repeatScale * outW);
  const tileH = tileW * (tex ? tex.aspect : 1);
  const lod = tex ? Math.max(0, Math.log2(tex.levels[0].w / tileW) - 0.15) : 0;
  const mirrorShirt = template.piece === "shirt" && fabric.kind === "photo";
  const whiteShirt = template.piece === "shirt" && fabric.slug === WHITE_COTTON.slug;
  const inset = tex ? 0.5 / tex.levels[Math.min(tex.levels.length - 1, Math.ceil(lod))].w : 0;
  const buttonLuminance = template.piece === "shirt" && (template.builtin || template.silhouette) ? 190 : template.cutoutWhiteBg ? 52 : 85;

  const baseRad = (details.patternAngle * Math.PI) / 180;
  const baseCos = Math.cos(baseRad);
  const baseSin = Math.sin(baseRad);

  const sampA: [number, number, number] = [0, 0, 0];
  const sampB: [number, number, number] = [0, 0, 0];
  const sampLapel: [number, number, number] = [0, 0, 0];

  const fit = original ? null : garmentFit(template, gender);
  const spread = opening ? openGarment(opening, true).sourceAt : null;

  for (let y = 0; y < outH; y++) {
    const outV = (y + 0.5) / outH;
    const rowFit = fit?.(outV);
    const rowSpread = spread?.(outV);

    for (let x = 0; x < outW; x++) {
      let u = (x + 0.5) / outW;
      let v = outV;
      if (rowSpread) [u, v] = rowSpread(u);
      if (rowFit) u = rowFit(u);
      const sampleX = u * sw;
      const sy = Math.min(sh - 1.001, Math.max(0, v * sh - 0.5));
      const sy0 = Math.floor(sy);
      const sy1 = Math.min(sh - 1, sy0 + 1);
      const fy = sy - sy0;
      const sx = Math.min(sw - 1.001, Math.max(0, sampleX - 0.5));
      const sx0 = Math.floor(sx);
      const sx1 = Math.min(sw - 1, sx0 + 1);
      const fx = sx - sx0;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const p00 = sy0 * sw + sx0;
      const p10 = sy0 * sw + sx1;
      const p01 = sy1 * sw + sx0;
      const p11 = sy1 * sw + sx1;

      const bga = Math.round(bgAlpha[p00] * w00 + bgAlpha[p10] * w10 + bgAlpha[p01] * w01 + bgAlpha[p11] * w11);
      const dstK = (y * outW + x) * 4;
      if (bga === 0) continue;
      out[dstK + 3] = bga;

      const k00 = p00 * 4;
      const k10 = p10 * 4;
      const k01 = p01 * 4;
      const k11 = p11 * 4;
      const sr = source[k00] * w00 + source[k10] * w10 + source[k01] * w01 + source[k11] * w11;
      const sg = source[k00 + 1] * w00 + source[k10 + 1] * w10 + source[k01 + 1] * w01 + source[k11 + 1] * w11;
      const sb = source[k00 + 2] * w00 + source[k10 + 2] * w10 + source[k01 + 2] * w01 + source[k11 + 2] * w11;

      if (original) {
        out[dstK] = sr;
        out[dstK + 1] = sg;
        out[dstK + 2] = sb;
        continue;
      }

      const btnCov =
        (buttonAlpha[p00] * w00 + buttonAlpha[p10] * w10 + buttonAlpha[p01] * w01 + buttonAlpha[p11] * w11) / 255;
      const clothCov =
        (clothAlpha[p00] * w00 + clothAlpha[p10] * w10 + clothAlpha[p01] * w01 + clothAlpha[p11] * w11) / 255;
      const effectiveCloth = clothCov * (1 - btnCov);

      let curR = sr;
      let curG = sg;
      let curB = sb;

      if (effectiveCloth > 0.005) {
        const shade = shadeMult[p00] * w00 + shadeMult[p10] * w10 + shadeMult[p01] * w01 + shadeMult[p11] * w11;
        const sheen =
          (ridgeSheen[p00] * w00 + ridgeSheen[p10] * w10 + ridgeSheen[p01] * w01 + ridgeSheen[p11] * w11) *
          sheenScale;
        const fShift = foldShiftX[p00] * w00 + foldShiftX[p10] * w10 + foldShiftX[p01] * w01 + foldShiftX[p11] * w11;
        const lapCov =
          (lapelAlpha[p00] * w00 + lapelAlpha[p10] * w10 + lapelAlpha[p01] * w01 + lapelAlpha[p11] * w11) / 255;

        let cr = baseRgb[0];
        let cg = baseRgb[1];
        let cb = baseRgb[2];
        let mult = shade;
        let finalSheen = sheen;
        if (pale > 0) {
          mult = (0.92 + 0.08 * pale) * Math.pow(Math.max(0.02, shade) / 0.92, contrast); // lifted a little to match the coat
          finalSheen *= 1 - pale;
        }

        // Authentic deep jet-black silk satin facing with smooth roll luster
        const satForm = Math.max(0.18, Math.min(1.42, Math.pow(Math.max(0.05, shade), 1.15)));
        const satLuster = Math.min(18, Math.pow(Math.max(0, shade - 0.9), 1.3) * 24);
        const satR = 14 * satForm + satLuster;
        const satG = 15 * satForm + satLuster;
        const satB = 17.5 * satForm + satLuster * 1.05;

        if (tex) {
          if (lapCov < 0.995) {
            const u = (x * baseCos - y * baseSin) / tileW + fShift;
            const v = (x * baseSin + y * baseCos) / tileH;
            sampleTrilinear(tex, mirrorShirt ? mirrorRepeat(u, inset) : u, mirrorShirt ? mirrorRepeat(v, inset) : v, lod, sampA, sampB);
            cr = sampA[0];
            cg = sampA[1];
            cb = sampA[2];
          }

          if (lapCov > 0.005) {
            if (details.contrastLapel) {
              cr = (cr * mult + sheen) * (1 - lapCov) + satR * lapCov;
              cg = (cg * mult + sheen) * (1 - lapCov) + satG * lapCov;
              cb = (cb * mult + sheen) * (1 - lapCov) + satB * lapCov;
              mult = 1;
              finalSheen = 0;
            } else {
              const lapDeg = lapelAngle[p00];
              const rad = ((details.patternAngle + lapDeg) * Math.PI) / 180;
              const cs = Math.cos(rad);
              const sn = Math.sin(rad);
              const lu = (x * cs - y * sn) / tileW + fShift;
              const lv = (x * sn + y * cs) / tileH;
              sampleTrilinear(tex, lu, lv, lod, sampLapel, sampB);
              cr = cr * (1 - lapCov) + sampLapel[0] * lapCov;
              cg = cg * (1 - lapCov) + sampLapel[1] * lapCov;
              cb = cb * (1 - lapCov) + sampLapel[2] * lapCov;
            }
          }
        } else if (whiteShirt) {
          // Leave room for highlights on the white cloth and retain the shirt's own weave.
          const level = 208 * Math.sqrt(shade);
          cr = level;
          cg = level + 1;
          cb = level + 3;
          mult = 1;
          finalSheen = 0;
        } else {
          // Suit Studio procedural / solid-colour fabric rendering
          const wobble = Math.sin(y * 0.017) * (1.3 / tileW);
          const uBody = (x * baseCos - y * baseSin) / tileW + fShift + wobble;
          const vBody = (x * baseSin + y * baseCos) / tileH;
          const patBody = proceduralFactor(fabric.kind, uBody, vBody, x, y, tileW);
          cr = baseRgb[0] * patBody;
          cg = baseRgb[1] * patBody;
          cb = baseRgb[2] * patBody;

          if (lapCov > 0.005) {
            if (details.contrastLapel) {
              cr = (cr * mult + sheen) * (1 - lapCov) + satR * lapCov;
              cg = (cg * mult + sheen) * (1 - lapCov) + satG * lapCov;
              cb = (cb * mult + sheen) * (1 - lapCov) + satB * lapCov;
              mult = 1;
              finalSheen = 0;
            } else {
              const lapDeg = lapelAngle[p00];
              const rad = ((details.patternAngle + lapDeg) * Math.PI) / 180;
              const cs = Math.cos(rad);
              const sn = Math.sin(rad);
              const lu = (x * cs - y * sn) / tileW + fShift + wobble;
              const lv = (x * sn + y * cs) / tileH;
              const patLap = proceduralFactor(fabric.kind, lu, lv, x, y, tileW);
              cr = cr * (1 - lapCov) + baseRgb[0] * patLap * lapCov;
              cg = cg * (1 - lapCov) + baseRgb[1] * patLap * lapCov;
              cb = cb * (1 - lapCov) + baseRgb[2] * patLap * lapCov;
            }
          }
        }

        // Prevent highlight blowout on bright/ivory/pastel fabrics while preserving weave & fold depth
        if (mult > 1) {
          mult = 1 + (mult - 1) * (1 - 0.88 * brightRatio);
        }
        finalSheen *= 1 - brightRatio;

        const room = whiteShirt ? 1 : highlightRoom(Math.max(cr, cg, cb) * mult + finalSheen);
        curR = curR * (1 - effectiveCloth) + softByte((cr * mult + finalSheen) * room) * effectiveCloth;
        curG = curG * (1 - effectiveCloth) + softByte((cg * mult + finalSheen) * room) * effectiveCloth;
        curB = curB * (1 - effectiveCloth) + softByte((cb * mult + finalSheen) * room) * effectiveCloth;
      }

      if (btnCov > 0.005 && btnRgb) {
        const rl = rawLum[p00] * w00 + rawLum[p10] * w10 + rawLum[p01] * w01 + rawLum[p11] * w11;
        const btnShade = Math.max(0.24, Math.min(1.85, Math.pow(Math.max(0.05, rl / buttonLuminance), 0.78)));
        curR = curR * (1 - btnCov) + softByte(btnRgb[0] * btnShade) * btnCov;
        curG = curG * (1 - btnCov) + softByte(btnRgb[1] * btnShade) * btnCov;
        curB = curB * (1 - btnCov) + softByte(btnRgb[2] * btnShade) * btnCov;
      }

      out[dstK] = curR;
      out[dstK + 1] = curG;
      out[dstK + 2] = curB;
    }
  }

  return new ImageData(out, outW, outH);
}

export type GarmentCanvasHandle = {
  downloadPng: (filename: string) => void;
};

export const GarmentCanvas = forwardRef<
  GarmentCanvasHandle,
  {
    template: GarmentTemplate;
    gender?: Gender;
    fabric: Fabric;
    details?: TailoringDetails;
    original?: boolean;
    className?: string;
    ariaLabel?: string;
    lining?: Lining;
    /** Swings the fronts open to show the lining. */
    open?: boolean;
  }
>(function GarmentCanvas(
  { template, gender = "men", fabric, details = DEFAULT_DETAILS, original = false, className = "", ariaLabel, lining, open = false },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderToken = useRef(0);
  const [pixelHeight, setPixelHeight] = useState(0);

  const compose = useCallback(async () => {
    const opening = lining && !original ? openingFor(template) : null;
    const collar = original ? null : tieCollar(template);
    const neckwear = collar && getTie(details.tie);
    const [prep, tex, silk, tieSilk, relief] = await Promise.all([
      prepareGarment(template), prepareTexture(fabric.image),
      prepareTexture(opening ? lining!.image : ""), prepareTexture(neckwear ? neckwear.tie.image : ""),
      neckwear ? prepareTie(tieMap(neckwear.cut, collar)) : null,
    ]);
    return (w: number, h: number) => {
      const frame = renderScaledComposite(prep, template, fabric, tex, details, original, w, h, gender, open ? opening : null);
      if (opening && silk) paintLining(frame, opening, open, silk, lining!, fabric);
      if (neckwear && tieSilk && relief) paintTie(frame, collar, relief, tieSilk, neckwear, gender);
      return frame;
    };
  }, [template, gender, fabric, details, original, lining, open]);

  const measure = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    if (rect.height < 16) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const targetH = Math.min(760, Math.max(240, Math.round(rect.height * dpr)));
    setPixelHeight((prev) => (Math.abs(prev - targetH) > 12 ? targetH : prev));
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(c);
    return () => ro.disconnect();
  }, [measure, template.id, template.w, template.h]);

  useImperativeHandle(ref, () => ({
    downloadPng(filename: string) {
      compose()
        .then((render) => {
          const ratio = Math.min(1, EXPORT_MAX / Math.max(template.w, template.h));
          const ew = Math.max(1, Math.round(template.w * ratio));
          const eh = Math.max(1, Math.round(template.h * ratio));
          const frame = render(ew, eh);

          const tmp = document.createElement("canvas");
          tmp.width = ew;
          tmp.height = eh;
          tmp.getContext("2d")!.putImageData(frame, 0, 0);

          const out = document.createElement("canvas");
          out.width = ew;
          out.height = eh;
          const ox = out.getContext("2d")!;
          ox.fillStyle = "#FFFFFF";
          ox.fillRect(0, 0, ew, eh);
          ox.drawImage(tmp, 0, 0);

          const a = document.createElement("a");
          a.href = out.toDataURL("image/png");
          a.download = filename;
          a.click();
        })
        .catch(() => {});
    },
  }));

  useEffect(() => {
    const token = ++renderToken.current;
    const safeH = Math.max(1, template.h || 800);
    const safeW = Math.max(1, template.w || 800);
    const targetH = pixelHeight || 640;
    const targetW = Math.max(1, Math.round((targetH * safeW) / safeH));

    let rafId = 0;
    compose()
      .then((render) => {
        if (token !== renderToken.current) return;
        rafId = requestAnimationFrame(() => {
          const c = canvasRef.current;
          if (!c || token !== renderToken.current) return;
          const frame = render(targetW, targetH);
          if (c.width !== targetW || c.height !== targetH) {
            c.width = targetW;
            c.height = targetH;
          }
          c.getContext("2d")!.putImageData(frame, 0, 0);
        });
      })
      .catch(() => {});

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [compose, template.w, template.h, pixelHeight]);

  const safeH = Math.max(1, template.h || 800);
  const safeW = Math.max(1, template.w || 800);

  return (
    <canvas
      ref={canvasRef}
      width={Math.max(1, Math.round((680 * safeW) / safeH))}
      height={680}
      style={{ aspectRatio: `${safeW} / ${safeH}` }}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={className}
    />
  );
});
