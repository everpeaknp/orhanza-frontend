"use client";

import { X } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Gender, PieceChoices, PieceFabrics, PieceKey, Pieces } from "@/lib/custom-made";
import { getGarment, PIECE_TITLE, type GarmentTemplate, type Styles } from "@/lib/garments";
import { getLining } from "@/lib/linings";
import { liningGaps, openingFor } from "@/lib/open-jacket";
import { getTie, tieCollar, tieMap } from "@/lib/ties";
import { prepareBack } from "./garment-back";
import { paintLining, paintTie, prepareGarment, prepareTie, prepareTexture, renderScaledComposite, type GarmentCanvasHandle } from "./GarmentCanvas";

// All placements share a 400 × 1000 mannequin, centred on the shirt placket.
const layers: PieceKey[] = ["shirt", "trousers", "waistcoat", "jacket"];
const placement = {
  shirt: { top: 4, width: 356, height: 466 },
  trousers: { top: 316, width: 218, height: 678 },
  waistcoat: { top: 40, width: 222, height: 358 },
  jacket: { top: 24, width: 360, height: 464 },
};

// Align the fitted waist with the higher trouser waistband on the mannequin.
const womensPlacement = {
  shirt: { top: 4, width: 326, height: 450 },
  trousers: { top: 276, width: 224, height: 718 },
  waistcoat: { top: 40, width: 212, height: 352 },
  jacket: { top: 24, width: 336, height: 450 },
};

// Waistcoat neck openings traced on a 400 × 400 projection of each original photograph.
const necklines: Record<string, string> = {
  "peak-four": "M145 0 L145 35 C126 64 165 139 193 180 C222 136 258 64 241 35 L241 0Z",
  "notch-three": "M123 0 L123 26 C107 46 148 151 173 192 C201 148 242 46 224 26 L224 0Z",
  "double-breasted": "M132 0 L132 25 C112 52 152 148 185 184 C220 143 257 53 239 25 L239 0Z",
};

// Shirt collars traced in the 1122 × 1402 shirt photos. They are worn over the coat and waistcoat.
const collars: Record<string, string> = {
  "spread-collar": "M395 0 L404 120 L401 135 L401 200 L397 245 L394 256 Q396 261 402 257 L450 228 L500 196 Q530 178 552 170 L562 172 L572 171 Q600 182 626 197 L700 238 L722 258 Q728 260 727 253 L723 235 L722 160 L719 130 L715 120 L735 0Z",
  "button-down": "M395 0 L408 117 L410 133 L417 149 L450 196 L479 244 Q486 261 493 264 Q500 262 511 246 L527 214 L534 192 Q540 172 552 162 L563 168 L571 167 L582 187 L592 212 L604 237 L625 265 Q632 268 640 251 L665 209 L693 170 L707 149 L713 126 L712 114 L735 0Z",
  "mandarin-collar": "M395 0 L421 80 L420 95 L423 106 L443 134 L463 150 L499 171 L539 182 L542 187 L590 180 L624 167 L660 148 L685 124 L697 103 L699 84 L735 0Z",
};

type Props = {
  gender: Gender;
  pieces: Pieces;
  choices: PieceChoices;
  styles: Styles;
  fabrics: PieceFabrics;
  savedDesigns: GarmentTemplate[];
  currentPiece: PieceKey;
  onTarget: (key: PieceKey) => void;
  original: boolean;
  zoom: boolean;
  /** Upper body only, without labels, for choosing what is worn at the collar. */
  closeUp?: boolean;
};

type LayerInput = {
  gender: Gender;
  template: GarmentTemplate;
  fabric: PieceFabrics[PieceKey];
  choice: PieceChoices[PieceKey];
  original: boolean;
  pieces: Pieces;
  closeUp: boolean;
  back: boolean;
};

async function prepareLayer(input: LayerInput) {
  const { template, fabric, choice, pieces, closeUp, back } = input;
  const original = input.original && !back; // there is no photograph of the back
  const [front, texture] = await Promise.all([prepareGarment(template), prepareTexture(fabric.image)]);
  // The backs of the other garments borrow their drape from a photographed shirt.
  const drape = back && template.piece !== "shirt" ? await prepareGarment(getGarment("shirt", "spread-collar", [])).catch(() => null) : null;
  const rear = back ? prepareBack(front, template, drape) : null;
  const prep = rear?.prep ?? front;
  const key = template.piece;
  // Uploaded photos are masked pixel for pixel, so they keep their own size.
  const scale = closeUp && (template.builtin || template.silhouette) ? 1.6 : 1;
  const w = Math.round(prep.w * scale);
  const h = Math.round(prep.h * scale);
  const frame = renderScaledComposite(prep, template, fabric, texture, choice.details, original, w, h, input.gender);
  const lining = key === "jacket" && !original && !back && choice.details.lining ? getLining(choice.details.lining) : null;
  const opening = key === "jacket" ? openingFor(template) : null;
  if (lining && opening) paintLining(frame, opening, false, (await prepareTexture(lining.image))!, lining, fabric);

  const collar = key === "shirt" && !original && !back ? tieCollar(template) : null;
  const neckwear = collar && getTie(choice.details.tie);
  if (neckwear) {
    const [relief, silk] = await Promise.all([prepareTie(tieMap(neckwear.cut, collar)), prepareTexture(neckwear.tie.image)]);
    if (silk) paintTie(frame, collar, relief, silk, neckwear, input.gender);
  }

  // Trim uneven photographic margins. For CMS photos the editor's masks isolate
  // the garment from the rest of the photograph, including the backdrop.
  let left = w, right = 0, top = h, bottom = 0;
  for (let i = 0; i < w * h; i++) {
    const a = i * 4 + 3;
    if (!template.builtin && !template.silhouette) {
      frame.data[a] = Math.min(frame.data[a], Math.max(prep.clothAlpha[i], prep.buttonAlpha[i]));
    }
    if (frame.data[a] < 128) continue;
    const x = i % w, y = Math.floor(i / w);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right <= left || bottom <= top) throw new Error("Empty garment mask");

  const photo = document.createElement("canvas");
  photo.width = w;
  photo.height = h;
  const pen = photo.getContext("2d")!;
  pen.putImageData(frame, 0, 0);
  // Show the garments beneath instead of the inside of this one.
  if (!back) {
    pen.globalCompositeOperation = "destination-out";
    const neckline = necklines[template.silhouette?.sourceId ?? template.id];
    if (opening) {
      const gaps = liningGaps(opening);
      pen.scale(w / opening.w, h / opening.h);
      if (pieces.shirt || pieces.waistcoat) pen.fill(new Path2D(gaps.neck));
      if (pieces.trousers && gaps.vent) pen.fill(new Path2D(gaps.vent));
    } else if (neckline && pieces.shirt) {
      pen.scale(w / 400, h / 400);
      pen.fill(new Path2D(neckline));
    }
  }

  // Uploaded shirts have no traced collar and stay under the coat.
  const trace = key === "shirt" && !back && (pieces.jacket || pieces.waistcoat) && collars[template.silhouette?.sourceId ?? template.id];
  let collarPhoto: HTMLCanvasElement | null = null;
  if (trace) {
    collarPhoto = document.createElement("canvas");
    collarPhoto.width = w;
    collarPhoto.height = h;
    const cutter = collarPhoto.getContext("2d")!;
    cutter.scale(w / 1122, h / 1402);
    cutter.clip(new Path2D(trace));
    cutter.drawImage(photo, 0, 0, 1122, 1402);
  }

  return { ...input, photo, collarPhoto, left, top, width: right - left + 1, height: (bottom - top + 1) / (rear?.length ?? 1) };
}

type Layer = Awaited<ReturnType<typeof prepareLayer>>;

function drawLayer(ctx: CanvasRenderingContext2D, layer: Layer, trouserTop: number) {
  const { template, pieces, photo, left, top, width, height } = layer;
  const key = template.piece;
  const fitted = layer.gender === "women" && !layer.original && (template.builtin || template.silhouette);
  // Fit the inner layers inside the closed jacket and tuck the shirt into the waistband.
  const box = key === "waistcoat" && pieces.jacket
    ? { top: 30, width: 180, height: 290 }
    : (fitted ? womensPlacement : placement)[key];
  ctx.save();
  if ((key === "waistcoat" || key === "shirt") && pieces.jacket) {
    ctx.clip(new Path2D("M153 0 H247 V35 L254 55 V300 H146 V55 L153 35Z"));
  } else if (key === "shirt" && pieces.trousers) {
    const halfWidth = fitted ? 90 : 111;
    const tail = fitted ? 109 : 120; // in the gap between the flared shirt tail and the cuffs
    ctx.clip(new Path2D(`M0 0 H400 V490 H${200 + tail} V400 L${200 + halfWidth} ${trouserTop + 9} H${200 - halfWidth} L${200 - tail} 400 V490 H0Z`));
  } else if (key === "trousers" && pieces.jacket) {
    // Keep the waist tabs and hips under the jacket until its hem, instead of showing in the gap beside the sleeve.
    const coat = (fitted ? womensPlacement : placement).jacket;
    const hem = coat.top + coat.height - 8;
    ctx.clip(new Path2D(`M0 ${hem} H400 V1000 H0Z M115 0 H285 V${hem} H115Z`));
  }
  ctx.shadowColor = "rgba(0,0,0,0.22)";
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 9;
  ctx.drawImage(photo, left, top, width, height,
    (400 - box.width) / 2, box.top, box.width, box.height);
  ctx.restore();
}

function drawCollar(ctx: CanvasRenderingContext2D, { collarPhoto, gender, original, left, top, width, height }: Layer) {
  if (!collarPhoto) return;
  const box = (gender === "women" && !original ? womensPlacement : placement).shirt;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 6;
  ctx.drawImage(collarPhoto, left, top, width, height, (400 - box.width) / 2, box.top, box.width, box.height);
  ctx.restore();
}

/** Part of the mannequin shown in the side zoom, in mannequin units. */
const LENS = { width: 216, height: 288 };
type Side = "left" | "right";
type Spot = { key: PieceKey; x: number; y: number; side: Side };

// Where to look when a garment is picked by its label.
const focus: Record<PieceKey, { x: number; y: number }> = {
  shirt: { x: 200, y: 110 },
  waistcoat: { x: 200, y: 190 },
  jacket: { x: 200, y: 200 },
  trousers: { x: 200, y: 600 },
};

/** Lists the garment on top at each mannequin unit, for finding what is under the pointer. */
function mapGarments(loaded: Layer[], trouserTop: number, start: number, height: number) {
  const map = new Uint8Array(400 * height);
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const mark = (layer: Layer, draw: () => void) => {
    ctx.setTransform(1, 0, 0, 1, 0, -start);
    ctx.clearRect(0, start, 400, height);
    draw();
    const { data } = ctx.getImageData(0, 0, 400, height);
    const id = layers.indexOf(layer.template.piece) + 1;
    for (let i = 0; i < map.length; i++) if (data[i * 4 + 3] > 128) map[i] = id;
  };
  for (const layer of loaded) mark(layer, () => drawLayer(ctx, layer, trouserTop));
  for (const layer of loaded) if (layer.collarPhoto) mark(layer, () => drawCollar(ctx, layer));
  return map;
}

export const GhostModel = forwardRef<GarmentCanvasHandle, Props>(function GhostModel(props, ref) {
  const { gender, pieces, choices, styles, savedDesigns, fabrics, original, zoom, currentPiece, onTarget, closeUp = false } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [back, setBack] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const rendered = useRef<Layer[]>([]);
  const pending = useRef<Promise<HTMLCanvasElement | null> | null>(null);
  const [error, setError] = useState(false);
  const garmentMap = useRef<Uint8Array | null>(null);
  const lens = useRef<HTMLCanvasElement>(null);
  const usingMouse = useRef(false);
  const [version, setVersion] = useState(0);
  const [hovered, setHovered] = useState<Spot | null>(null);
  // Touch screens cannot hover, so a tap keeps the zoom open until the next tap elsewhere.
  const [pinned, setPinned] = useState<Spot | null>(null);
  const templates = useMemo(() => layers.filter((key) => pieces[key] && !(closeUp && key === "trousers"))
    .map((key) => getGarment(key, styles[key], savedDesigns)), [pieces, styles, savedDesigns, closeUp]);

  const legsOnly = !closeUp && pieces.trousers && templates.length === 1;
  const fittedTrousers = gender === "women" && !original && templates.some(t => t.piece === "trousers" && (t.builtin || t.silhouette));
  const trouserTop = (fittedTrousers ? womensPlacement : placement).trousers.top;
  const start = legsOnly ? trouserTop - 16 : 0;
  const density = closeUp ? 4 : 2;
  const height = closeUp ? 285 : (pieces.trousers ? 1000 : pieces.jacket || pieces.shirt ? 500 : 420) - start;
  useEffect(() => {
    const el = viewport.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [zoom]);
  useEffect(() => {
    const target = canvas.current;
    if (!target || !templates.length) return;
    let cancelled = false;
    setError(false);
    // Keep the other garments intact when a fabric or finish changes.
    const next = templates.map((template) => {
      const choice = choices[template.piece];
      const fabric = fabrics[template.piece];
      const cached = rendered.current.find((layer) =>
        layer.template === template && layer.fabric === fabric && layer.choice === choice &&
        layer.gender === gender && layer.original === original && layer.pieces === pieces && layer.closeUp === closeUp && layer.back === back
      );
      return cached ?? prepareLayer({ gender, template, fabric, choice, original, pieces, closeUp, back });
    });
    pending.current = Promise.all(next).then((loaded) => {
      if (cancelled) return null;
      rendered.current = loaded;
      const ctx = target.getContext("2d")!;
      ctx.setTransform(density, 0, 0, density, 0, -start * density);
      ctx.clearRect(0, start, 400, height);
      for (const layer of loaded) drawLayer(ctx, layer, trouserTop);
      for (const layer of loaded) drawCollar(ctx, layer);
      if (!closeUp) garmentMap.current = mapGarments(loaded, trouserTop, start, height);
      setVersion((v) => v + 1);
      return target;
    }).catch(() => {
      if (!cancelled) setError(true);
      return null;
    });
    return () => { cancelled = true; };
  }, [templates, gender, pieces, choices, fabrics, original, start, height, trouserTop, closeUp, density, back]);

  const spot = hovered ?? pinned;
  const lensTemplate = spot && !closeUp && !error ? templates.find((t) => t.piece === spot.key) : undefined;
  const lensX = spot ? Math.min(400 - LENS.width / 2, Math.max(LENS.width / 2, spot.x)) - LENS.width / 2 : 0;
  const lensY = spot ? Math.min(height - LENS.height / 2, Math.max(LENS.height / 2, spot.y - start)) - LENS.height / 2 : 0;
  const lensOpen = !!lensTemplate;
  useEffect(() => {
    const view = lens.current;
    if (!lensOpen || !view || !canvas.current) return;
    const ctx = view.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.drawImage(canvas.current, lensX * density, lensY * density, LENS.width * density, LENS.height * density, 0, 0, view.width, view.height);
  }, [lensOpen, spot?.side, lensX, lensY, density, version]);
  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPinned(null); };
    const onTap = (e: globalThis.MouseEvent) => {
      const tapped = e.target as Node;
      if (tapped !== canvas.current && !lens.current?.parentElement?.contains(tapped)) setPinned(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onTap);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onTap);
    };
  }, [pinned]);

  const spotAt = (e: MouseEvent<HTMLCanvasElement>, last: Spot | null): Spot | null => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.floor((e.clientX - box.left) / box.width * 400);
    const y = Math.floor((e.clientY - box.top) / box.height * height);
    if (x < 0 || x >= 400 || y < 0 || y >= height) return null;
    const key = layers[(garmentMap.current?.[y * 400 + x] ?? 0) - 1] ?? last?.key;
    // Open away from the pointer, and only change sides once it reaches the other edge.
    const side = x < 100 ? "right" : x > 300 ? "left" : last?.side ?? (x < 200 ? "right" : "left");
    return key ? { key, x, y: y + start, side } : null;
  };

  const showGarment = (key: PieceKey, side: Side) => {
    // From behind, the coat can hide a garment completely.
    if (garmentMap.current?.includes(layers.indexOf(key) + 1)) setHovered({ key, ...focus[key], side });
  };

  useImperativeHandle(ref, () => ({
    async downloadPng(filename) {
      const model = await pending.current;
      if (!model) return;
      const output = document.createElement("canvas");
      output.width = model.width;
      output.height = model.height;
      const ctx = output.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, output.width, output.height);
      ctx.drawImage(model, 0, 0);
      const link = document.createElement("a");
      link.download = filename;
      link.href = output.toDataURL("image/png");
      link.click();
    },
  }));

  if (!templates.length) {
    return <p className="text-center text-sm text-slate">Add a garment to see it on the ghost model.</p>;
  }

  const scale = zoom ? 1.6 : 1;
  const figureWidth = closeUp
    ? `min(${100 * scale}cqw, ${400 * 100 * scale / height}cqh)`
    : `min(${43 * scale}cqw, ${400 * 96 * scale / height}cqh)`;
  const labelWidth = "clamp(84px, 25cqw, 164px)";
  const contentWidth = closeUp ? (zoom ? `max(100%, ${figureWidth})` : "100%") : zoom ? `max(100%, calc(${figureWidth} + 2 * ${labelWidth} + 2cqw))` : "100%";
  const reach = `clamp(50% + ${labelWidth}, 48cqw, 50% + ${labelWidth} + 8cqw)`;
  const pins = {
    // Beside the knot when a tie is worn.
    shirt: { x: getTie(choices.shirt.details.tie) ? 174 : 200, y: 62, row: 16 },
    waistcoat: { x: pieces.jacket ? 198 : 155, y: pieces.jacket ? 184 : 236, row: pieces.trousers ? 46 : 64 },
    jacket: { x: 303, y: 141, row: pieces.trousers ? 20 : 32 },
    trousers: { x: 262, y: 605, row: legsOnly ? 46 : 68 },
  };
  return (
    <div className="relative h-full w-full" style={{ containerType: "size" }}>
    <div ref={viewport} data-ghost-model data-lenis-prevent={zoom || undefined} className="no-scrollbar h-full w-full overflow-auto">
      <div className="relative mx-auto flex min-h-full items-center justify-center"
        style={{ height: zoom ? "165%" : "100%", width: contentWidth }}>
        {error && <p role="alert" className="absolute text-sm text-slate">Couldn’t load the outfit. Try another style.</p>}
        <div className={error ? "invisible" : "relative"} style={{ width: figureWidth, aspectRatio: `400 / ${height}` }}>
          <canvas ref={canvas} width={400 * density} height={height * density} className={`block h-full w-full ${closeUp ? "" : "cursor-zoom-in"}`}
            onPointerDown={(e) => { usingMouse.current = e.pointerType === "mouse"; }}
            onPointerMove={closeUp ? undefined : (e) => {
              if (e.pointerType === "mouse") setHovered(spotAt(e, spot));
            }}
            onPointerLeave={() => setHovered(null)}
            onClick={closeUp ? undefined : (e) => {
              const at = spotAt(e, null);
              if (usingMouse.current) setHovered(at);
              else setPinned(at);
              if (at) onTarget(at.key);
            }}
            style={closeUp ? { maskImage: "linear-gradient(#000 86%, transparent)" } : undefined}
            aria-label={`${back ? "Back" : "Front"} of ghost model wearing ${templates.map(t => t.name + " " + PIECE_TITLE[t.piece]).join(", ")}`} />
          {lensTemplate && (
            <div aria-hidden className="pointer-events-none absolute border border-gold shadow-[0_0_0_1px_rgba(255,255,255,0.6)]"
              style={{ left: `${lensX / 4}%`, top: `${lensY / height * 100}%`, width: `${LENS.width / 4}%`, height: `${LENS.height / height * 100}%` }} />
          )}
          {!closeUp && templates.map((template) => {
            const key = template.piece;
            const pin = pins[key];
            const cloth = fabrics[key];
            const side = key === "shirt" || key === "waistcoat" ? "left" : "right";
            const active = key === currentPiece;
            const offset = Math.abs(pin.x - 200) / 4;
            const y = (pin.y - start) / height * 100;
            return (
              <div key={key} className="pointer-events-none absolute inset-0">
                {!back && <><svg aria-hidden className="absolute h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100"
                  style={{ [side === "left" ? "right" : "left"]: `${50 + offset}%`, width: `calc(${reach} - ${offset}% - ${labelWidth} + 1px)`, transform: side === "left" ? "scaleX(-1)" : undefined }}>
                  <path d={`M0 ${y} L64 ${pin.row} H100`} fill="none" stroke={active ? "#947035" : "#686868"} strokeWidth="1" vectorEffect="non-scaling-stroke" />
                </svg>
                <svg aria-hidden className="absolute -translate-x-1/2 -translate-y-1/2" width="14" height="14"
                  style={{ left: `${pin.x / 4}%`, top: `${y}%` }}>
                  <circle cx="7" cy="7" r="6" fill={active ? "#947035" : "#242424"} stroke="white" />
                  <circle cx="7" cy="7" r="2" fill="white" />
                </svg></>}
                <button type="button" onClick={() => onTarget(key)} aria-pressed={active}
                  onPointerEnter={(e) => { if (e.pointerType === "mouse") showGarment(key, side === "left" ? "right" : "left"); }}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) showGarment(key, side === "left" ? "right" : "left"); }}
                  onBlur={() => setHovered(null)}
                  aria-label={`Edit ${PIECE_TITLE[key]}, ${template.name}, ${cloth.name}`}
                  title={`${template.name} · ${cloth.name}`}
                  style={{ width: labelWidth, paddingBlock: "clamp(3px, 5cqh - 4px, 10px)", top: `${pin.row}%`, [side]: `calc(50% - ${reach})` }}
                  className={`pointer-events-auto absolute -translate-y-1/2 cursor-pointer border px-2 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-gold lg:px-3 ${active ? "border-ink bg-ink text-white" : "border-ink/25 bg-white text-ink hover:border-ink"}`}>
                  <span className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase lg:text-xs lg:tracking-wider">
                    {PIECE_TITLE[key]}
                    <span aria-hidden className="hidden size-3 shrink-0 border border-current/20 bg-cover sm:block" style={{ backgroundColor: cloth.hex, backgroundImage: `url("${cloth.thumb}")` }} />
                  </span>
                  <span className="mt-1 block truncate text-[11px] leading-tight lg:text-sm">{template.name}</span>
                  <span className="hidden truncate text-xs opacity-80 lg:block">{cloth.name}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
    {spot && lensTemplate && (
      <figure key={spot.side} aria-label={`Zoomed view of the ${PIECE_TITLE[spot.key].toLowerCase()}`}
        className={`absolute top-0 z-20 border border-ink/15 bg-white shadow-lg transition-opacity duration-200 starting:opacity-0 ${spot.side === "left" ? "left-0" : "right-0"} ${pinned ? "" : "pointer-events-none"}`}
        style={{ width: "min(22rem, max(42cqw, min(52cqw, 14rem)), 75cqh - 3rem)" }}>
        <canvas ref={lens} aria-hidden width={LENS.width * 3} height={LENS.height * 3} className="block w-full bg-card" />
        <figcaption className="border-t border-ink/10 px-3 py-2">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#947035]">{PIECE_TITLE[spot.key]}</span>
          <span className="block truncate text-sm">{lensTemplate.name} · {fabrics[spot.key].name}</span>
        </figcaption>
        {pinned && (
          <button type="button" aria-label="Close zoomed view" onClick={() => setPinned(null)}
            className="absolute right-0 top-0 grid size-11 cursor-pointer place-items-center bg-white/90 text-ink hover:bg-ink hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold">
            <X size={18} aria-hidden />
          </button>
        )}
      </figure>
    )}
    {!closeUp && (
      <div role="group" aria-label="Ghost model side" className="absolute bottom-0 left-2 z-10 flex flex-col gap-0.5 studio-wide:bottom-2 studio-wide:flex-row border border-ink/12 bg-white/90 p-0.5 backdrop-blur-sm studio-wide:left-6">
        {([["Front", false], ["Back", true]] as const).map(([label, value]) => (
          <button key={label} type="button" aria-pressed={back === value} onClick={() => setBack(value)}
            className={`min-h-9 cursor-pointer px-3 text-xs studio-wide:min-h-10 font-semibold uppercase tracking-[0.14em] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${back === value ? "bg-ink text-ivory" : "bg-white text-ink/80 hover:bg-ink/5 hover:text-ink"}`}>
            {label}
          </button>
        ))}
      </div>
    )}
    </div>
  );
});
