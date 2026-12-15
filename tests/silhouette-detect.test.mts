import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  adjustBrushSample,
  analyzeGarmentSilhouette,
  maskToFillStrokes,
  quickSelectGrow,
  traceMaskPolygons,
  type PixelBuffer,
} from "../lib/silhouette-detect.ts";

function createCanvas(width: number, height: number, bg: [number, number, number] = [248, 248, 248]): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = bg[0];
    data[i * 4 + 1] = bg[1];
    data[i * 4 + 2] = bg[2];
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function fillRect(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgb: [number, number, number]
) {
  const minX = Math.max(0, Math.floor(x0 * buf.width));
  const maxX = Math.min(buf.width - 1, Math.floor(x1 * buf.width));
  const minY = Math.max(0, Math.floor(y0 * buf.height));
  const maxY = Math.min(buf.height - 1, Math.floor(y1 * buf.height));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const k = (y * buf.width + x) * 4;
      buf.data[k] = rgb[0];
      buf.data[k + 1] = rgb[1];
      buf.data[k + 2] = rgb[2];
      buf.data[k + 3] = 255;
    }
  }
}

describe("silhouette-detect", () => {
  it("preserves shirt placement when detecting a long-sleeve silhouette", () => {
    const buf = createCanvas(200, 200);
    fillRect(buf, 0.28, 0.16, 0.72, 0.84, [160, 170, 180]);
    fillRect(buf, 0.14, 0.22, 0.28, 0.72, [160, 170, 180]);
    fillRect(buf, 0.72, 0.22, 0.86, 0.72, [160, 170, 180]);
    const analysis = analyzeGarmentSilhouette(buf, "shirt");
    assert.equal(analysis.detectedKind, "shirt");
    assert.equal(analysis.detectedLabel, "Shirt");
    assert.ok(analysis.contours.length > 0);
    assert.equal(adjustBrushSample(analysis, [0.5, 0.5], 48).accepted, true);
    assert.equal(adjustBrushSample(analysis, [0.04, 0.05], 48).accepted, false);
  });

  it("limits a smart erase to the clicked marked region even on identical adjacent fabric", () => {
    const image = createCanvas(100, 100);
    fillRect(image, 0.1, 0.1, 0.9, 0.9, [45, 50, 60]);
    const analysis = analyzeGarmentSilhouette(image);
    const { aw, ah } = analysis;
    const boundary = Uint8Array.from(analysis.fgMask, (fg, i) => Number(fg && i % aw < aw / 2));
    const { mask } = quickSelectGrow(analysis, [[0.47, 0.5]], 100, boundary);
    assert.ok(mask[Math.floor(ah / 2) * aw + Math.floor(aw * 0.35)]);
    assert.ok(mask.every((pixel, i) => !pixel || boundary[i]));
    assert.ok(quickSelectGrow(analysis, [[0.7, 0.5]], 100, boundary).mask.every(pixel => !pixel));
  });
  it("detects a coat/jacket silhouette and auto-adjusts edge brush markings inward", () => {
    const buf = createCanvas(200, 200);
    // Torso + sleeves
    fillRect(buf, 0.28, 0.16, 0.72, 0.84, [38, 46, 58]);
    fillRect(buf, 0.14, 0.22, 0.28, 0.72, [38, 46, 58]);
    fillRect(buf, 0.72, 0.22, 0.86, 0.72, [38, 46, 58]);

    const analysis = analyzeGarmentSilhouette(buf, "custom");
    assert.equal(analysis.detectedKind, "jacket");
    assert.ok(analysis.contours.length >= 1, "should extract coat silhouette contour");

    // Far outside the coat in background -> rejected
    const outside = adjustBrushSample(analysis, [0.04, 0.05], 48);
    assert.equal(outside.accepted, false);

    // Right at the left sleeve outer edge -> nudged inward so brush doesn't spill onto background
    const edgeSample = adjustBrushSample(analysis, [0.145, 0.45], 64);
    assert.equal(edgeSample.accepted, true);
    if (edgeSample.accepted) {
      assert.equal(edgeSample.adjusted, true);
      assert.ok(edgeSample.point[0] > 0.145, "should nudge brush center inward from left sleeve edge");
    }

    // Deep inside torso -> accepted without adjustment
    const center = adjustBrushSample(analysis, [0.5, 0.5], 48);
    assert.equal(center.accepted, true);
    if (center.accepted) {
      assert.equal(center.adjusted, false);
    }
  });

  it("detects trousers/pant silhouette with leg split and rejects gap between legs", () => {
    const buf = createCanvas(180, 240);
    // Waistband / hips
    fillRect(buf, 0.30, 0.10, 0.70, 0.38, [44, 52, 64]);
    // Left leg & right leg with clear center gap
    fillRect(buf, 0.30, 0.38, 0.45, 0.92, [44, 52, 64]);
    fillRect(buf, 0.55, 0.38, 0.70, 0.92, [44, 52, 64]);

    const analysis = analyzeGarmentSilhouette(buf, "custom");
    assert.equal(analysis.detectedKind, "trousers");

    // Center gap between trouser legs at bottom -> rejected
    const gap = adjustBrushSample(analysis, [0.50, 0.80], 16);
    assert.equal(gap.accepted, false);

    // On left trouser leg -> accepted
    const leftLeg = adjustBrushSample(analysis, [0.375, 0.70], 32);
    assert.equal(leftLeg.accepted, true);
  });

  it("detects waistcoat silhouette and narrows brush on slim shoulder straps", () => {
    const buf = createCanvas(180, 200);
    // Lower waistcoat body
    fillRect(buf, 0.28, 0.34, 0.72, 0.86, [58, 52, 48]);
    // Left & right sleeveless shoulder straps leaving V-neck center open
    fillRect(buf, 0.28, 0.14, 0.35, 0.34, [58, 52, 48]);
    fillRect(buf, 0.65, 0.14, 0.72, 0.34, [58, 52, 48]);

    const analysis = analyzeGarmentSilhouette(buf, "custom");
    assert.equal(analysis.detectedKind, "waistcoat");

    // Large brush (size 80 => baseWidth 0.10) on narrow strap (width 0.07) should shrink width
    const strap = adjustBrushSample(analysis, [0.315, 0.24], 80);
    assert.equal(strap.accepted, true);
    if (strap.accepted) {
      assert.equal(strap.adjusted, true);
      assert.ok(strap.width < 80 / 800, "should narrow brush width on waistcoat shoulder strap");
    }
  });

  it("quick-selects coat fabric without spilling into contrasting white shirt or background", () => {
    const buf = createCanvas(200, 200);
    // Dark navy coat body
    fillRect(buf, 0.25, 0.18, 0.75, 0.85, [32, 42, 60]);
    // Contrasting white shirt V-neck inside coat
    fillRect(buf, 0.43, 0.18, 0.57, 0.48, [242, 242, 244]);

    const analysis = analyzeGarmentSilhouette(buf, "jacket");
    // Seed a single brush tap on the left side of the navy coat
    const qs = quickSelectGrow(analysis, [[0.34, 0.52]], 36);
    assert.ok(qs.polygons.length >= 1, "should produce ordered closed polygon");
    assert.ok(qs.polygons[0].length >= 4 && qs.polygons[0].length <= 400);

    // Coat interior should be selected
    const coatIdx = Math.floor(0.66 * analysis.ah) * analysis.aw + Math.floor(0.65 * analysis.aw);
    assert.equal(qs.mask[coatIdx], 1, "should expand across connected navy coat fabric");

    // Contrasting white shirt V-neck should NOT be selected
    const shirtIdx = Math.floor(0.30 * analysis.ah) * analysis.aw + Math.floor(0.50 * analysis.aw);
    assert.equal(qs.mask[shirtIdx], 0, "should stop at contrasting shirt boundary");

    // Background outside coat should NOT be selected
    const bgIdx = Math.floor(0.10 * analysis.ah) * analysis.aw + Math.floor(0.10 * analysis.aw);
    assert.equal(qs.mask[bgIdx], 0, "should never spill into background");
  });

  it("traces silhouette polygons and secondary fill strokes within server limits", () => {
    const buf = createCanvas(180, 220);
    // Two separate trouser legs (disconnected components)
    fillRect(buf, 0.28, 0.20, 0.44, 0.90, [44, 52, 64]);
    fillRect(buf, 0.56, 0.20, 0.72, 0.90, [44, 52, 64]);

    const analysis = analyzeGarmentSilhouette(buf, "trousers");
    const polys = traceMaskPolygons(analysis.fgMask, analysis.aw, analysis.ah, 400);
    assert.equal(polys.length, 2, "should trace both trouser legs");
    assert.ok(polys[0].length >= 3 && polys[0].length <= 400);

    const strokes = maskToFillStrokes(analysis.fgMask, analysis.aw, analysis.ah, 140);
    assert.ok(strokes.length > 0 && strokes.length <= 200);
  });

  it("isolates suit without selecting face, car wheel, or trees on complex outdoor photos", () => {
    const buf = createCanvas(200, 260, [34, 48, 36]); // dark foliage
    // Outdoor pillars / car / bright sky spots on border
    fillRect(buf, 0.0, 0.0, 1.0, 0.25, [180, 170, 165]);
    fillRect(buf, 0.0, 0.55, 1.0, 0.85, [30, 26, 36]); // dark car
    fillRect(buf, 0.72, 0.65, 0.94, 0.88, [175, 175, 180]); // bright car wheel
    // Person's warm skin face/neck
    fillRect(buf, 0.43, 0.12, 0.57, 0.30, [196, 152, 126]);
    // White suit (jacket + trousers)
    fillRect(buf, 0.26, 0.30, 0.74, 0.78, [224, 228, 226]);
    fillRect(buf, 0.30, 0.78, 0.70, 0.98, [222, 226, 224]);

    const analysis = analyzeGarmentSilhouette(buf, "custom");
    assert.equal(analysis.isComplexBackground, true);

    // Suit center should be in fgMask
    const suitIdx = Math.floor(0.50 * analysis.ah) * analysis.aw + Math.floor(0.50 * analysis.aw);
    assert.equal(analysis.fgMask[suitIdx], 1, "suit should be selected");

    // Bright car wheel should NOT be in fgMask
    const wheelIdx = Math.floor(0.76 * analysis.ah) * analysis.aw + Math.floor(0.83 * analysis.aw);
    assert.equal(analysis.fgMask[wheelIdx], 0, "car wheel must not be selected");

    // Warm skin face should NOT be in fgMask
    const faceIdx = Math.floor(0.20 * analysis.ah) * analysis.aw + Math.floor(0.50 * analysis.aw);
    assert.equal(analysis.fgMask[faceIdx], 0, "face must not be selected");

    // Quick Select on the suit must not leak into face or car wheel
    const qs = quickSelectGrow(analysis, [[0.45, 0.50]], 40);
    assert.equal(qs.mask[suitIdx], 1);
    assert.equal(qs.mask[wheelIdx], 0);
    assert.equal(qs.mask[faceIdx], 0);
  });
});
