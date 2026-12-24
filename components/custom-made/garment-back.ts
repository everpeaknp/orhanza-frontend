import type { PieceKey } from "@/lib/custom-made";

/**
 * There are no back photographs, so the back of a garment is illustrated: its own outline (mirrored), filled with the chosen cloth,
 * shaded at the sides and finished with the usual back tailoring lines. Coordinates below are fractions of the garment's bounding box.
 */
const seams: Record<PieceKey, string[]> = {
  jacket: [
    "M.39 .035 Q.5 .075 .61 .035", // collar
    "M.5 .06 C.49 .3 .51 .55 .5 .76", // centre back
    "M.5 .76 L.53 .775 L.53 1", // vent
    "M.24 .1 C.21 .2 .24 .32 .26 .42", "M.76 .1 C.79 .2 .76 .32 .74 .42", // armholes
    "M.26 .42 C.3 .6 .29 .8 .28 1", "M.74 .42 C.7 .6 .71 .8 .72 1", // side panels
  ],
  waistcoat: [
    "M.34 .03 Q.5 .09 .66 .03",
    "M.5 .07 L.5 .98",
    "M.14 .7 L.42 .69", "M.58 .69 L.86 .7", // waist strap
    "M.42 .665 H.58 V.715 H.42 Z", // buckle
  ],
  shirt: [
    "M.39 .03 Q.5 .075 .61 .03",
    "M.2 .17 Q.5 .21 .8 .17", // yoke
    "M.4 .2 L.4 .26", "M.6 .2 L.6 .26", // pleats
    "M.23 .14 C.21 .25 .24 .36 .26 .45", "M.77 .14 C.79 .25 .76 .36 .74 .45",
  ],
  trousers: [
    "M.04 .045 Q.5 .06 .96 .045", // waistband
    "M.5 .05 C.5 .15 .5 .24 .5 .3", // seat seam
    "M.17 .13 L.39 .135", "M.61 .135 L.83 .13", // welt pockets
    "M.27 .33 L.24 .98", "M.73 .33 L.76 .98", // creases
  ],
};

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function paintBack(
  front: HTMLCanvasElement,
  box: { left: number; top: number; width: number; height: number },
  piece: PieceKey,
  cloth: { image: string; thumb: string; hex: string },
  tile: number,
) {
  const { left, top, width: w, height: h } = box;
  const back = document.createElement("canvas");
  back.width = w;
  back.height = h;
  const ctx = back.getContext("2d")!;

  // silhouette, mirrored (what is on the wearer's left is on our right from the front)
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(front, left, top, w, h, 0, 0, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // cloth
  ctx.globalCompositeOperation = "source-in";
  const img = await loadImage(cloth.image || cloth.thumb);
  const pattern = img && ctx.createPattern(img, "repeat");
  if (pattern) pattern.setTransform(new DOMMatrix().scale(tile / img.width));
  ctx.fillStyle = pattern || cloth.hex;
  ctx.fillRect(0, 0, w, h);

  // roundness: darker towards the sides
  ctx.globalCompositeOperation = "source-atop";
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  for (const [at, alpha] of [[0, 0.45], [0.2, 0.08], [0.35, 0], [0.5, 0.06], [0.65, 0], [0.8, 0.08], [1, 0.45]]) {
    shade.addColorStop(at, `rgba(0,0,0,${alpha})`);
  }
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  // each seam: a shadow line with a faint highlight beside it, so it reads on dark and light cloth
  const line = Math.max(1, w / 260);
  for (const d of seams[piece]) {
    const path = new Path2D();
    path.addPath(new Path2D(d), new DOMMatrix().scale(w, h));
    ctx.lineWidth = line;
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.stroke(path);
    ctx.translate(line, 0);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.stroke(path);
    ctx.translate(-line, 0);
  }
  return back;
}
