import assert from "node:assert/strict";
import { it } from "node:test";
import { analyzeGarmentSilhouette, type SilhouetteAnalysis } from "../lib/silhouette-detect.ts";

it("worker returns the same mask as direct analysis and reports failures without throwing", async () => {
  let result: { analysis?: SilhouetteAnalysis; error?: string } = {};
  const scope = {
    onmessage: undefined as undefined | ((event: { data: unknown }) => void),
    postMessage: (value: typeof result) => { result = value; },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "self");
  Object.defineProperty(globalThis, "self", { value: scope, configurable: true });
  try {
    await import("../lib/silhouette.worker.ts");
    const data = new Uint8ClampedArray(80 * 100 * 4).fill(255);
    for (let y = 15; y < 85; y++) {
      for (let x = 20; x < 60; x++) {
        const i = (y * 80 + x) * 4;
        data[i] = 30; data[i + 1] = 40; data[i + 2] = 50;
      }
    }
    const image = { width: 80, height: 100, data };
    scope.onmessage!({ data: { image, piece: "jacket" } });
    assert.ok(result.analysis);
    assert.deepEqual(result.analysis.fgMask, analyzeGarmentSilhouette(image, "jacket").fgMask);
    assert.equal(result.analysis.detectedKind, "jacket");
    scope.onmessage!({ data: { image: null, piece: "jacket" } });
    assert.equal(result.analysis, undefined);
    assert.match(result.error!, /manually/);
  } finally {
    if (previous) Object.defineProperty(globalThis, "self", previous);
    else Reflect.deleteProperty(globalThis, "self");
  }
});
