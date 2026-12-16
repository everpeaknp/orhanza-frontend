import assert from "node:assert/strict";
import test from "node:test";
import { garmentFit } from "../lib/garment-fit.ts";
import { GARMENTS, newSilhouette, SUIT_STUDIO_SAMPLE } from "../lib/garments.ts";

test("unlinked photos keep their original cut", () => {
  for (const template of GARMENTS) {
    assert.equal(garmentFit(template, "men"), null);
    assert.equal(garmentFit({ ...template, builtin: false }, "women"), null);
  }
  assert.equal(garmentFit(SUIT_STUDIO_SAMPLE, "women"), null);
});

test("a copy starts at the original cut and adjusts each width independently", () => {
  for (const source of GARMENTS) {
    const silhouette = newSilhouette(source.id);
    const copy = { ...source, builtin: false, id: "copy", silhouette };
    const heights = {
      jacket: [65, 147, 220, 315], shirt: [65, 160, 235, 330],
      waistcoat: [52, 155, 250, 340], trousers: [36, 101, 255, 375],
    }[source.piece];
    const sample = (fit: ReturnType<typeof garmentFit>) => heights.map(y => fit?.(y / 400)(0.66) ?? 0.66);
    for (const cut of ["women", "men"] as const) {
      const original = sample(garmentFit(source, cut));
      assert.deepEqual(sample(garmentFit(copy, cut)), original);
      for (let i = 0; i < heights.length; i++) {
        silhouette[cut][i] = 10;
        const changed = sample(garmentFit(copy, cut));
        assert.ok(changed[i] < original[i], source.id);
        if (source.piece === "trousers") {
          changed.forEach((x, j) => { if (j !== i) assert.equal(x, original[j]); });
        }
        const other = cut === "men" ? "women" : "men";
        assert.deepEqual(sample(garmentFit(copy, other)), sample(garmentFit(source, other)));
        silhouette[cut][i] = 0;
      }
    }
  }
});

test("the waist is taken in and the hip released on both sides of each cut", () => {
  for (const template of GARMENTS) {
    const fit = garmentFit(template, "women");
    assert.ok(fit, template.id);
    const waist = { jacket: 220, shirt: 235, waistcoat: 250, trousers: 35 }[template.piece];
    const hip = template.piece === "trousers" ? 101 : 330;
    // Sampling farther from the centre moves the visible seam inward.
    for (const x of [0.26, 0.66]) {
      const side = x < 0.5 ? -1 : 1;
      const intake = (fit(waist / 400)(x) - x) * side;
      assert.ok(intake > 0.01, template.id);
      assert.ok((fit(hip / 400)(x) - x) * side < intake, template.id);
    }
  }
});

test("sampling preserves the centre front and never folds a seam over itself", () => {
  for (const template of GARMENTS) {
    const fit = garmentFit(template, "women");
    assert.ok(fit);
    for (let y = 0; y <= 400; y += 5) {
      const row = fit(y / 400);
      assert.equal(row(0.45), 0.45, template.id);
      let previous = row(0);
      for (let x = 1; x <= 400; x++) {
        const next = row(x / 400);
        assert.ok(next > previous, template.id);
        previous = next;
      }
    }
  }
});
