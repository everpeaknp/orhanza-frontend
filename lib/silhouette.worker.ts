import { analyzeGarmentSilhouette, type DetectedGarmentKind, type PixelBuffer } from "./silhouette-detect.ts";

// Keep image analysis off the editor's pointer/paint thread.
self.onmessage = (event: MessageEvent<{ image: PixelBuffer; piece: DetectedGarmentKind }>) => {
  try {
    const analysis = analyzeGarmentSilhouette(event.data.image, event.data.piece);
    self.postMessage({ analysis });
  } catch {
    self.postMessage({ error: "Could not detect this garment. You can still paint or outline it manually." });
  }
};
