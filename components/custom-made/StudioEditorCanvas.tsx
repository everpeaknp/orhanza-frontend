"use client";

/**
 * Interactive Suit Studio Template Editor Canvas (`Paint`, `Erase`, `Outline`, draggable polygon vertices, and live `Preview fabric`).
 * Direct TypeScript/React port of `renderEditor()` and pointer handlers from `Suit_Studio_Source/suit-studio/public/studio.js`.
 */
import { ImagePlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Fabric, Gender, PieceKey } from "@/lib/custom-made";
import {
  GARMENTS,
  recordToGarmentTemplate,
  REGION_COLOURS,
  type GarmentRegion,
  type GarmentTemplate,
  type ProductSilhouette,
  type RegionKind,
  type TailoringDetails,
} from "@/lib/garments";
import { GarmentCanvas, loadStudioImage, paintRegionAlpha, polyPath, prepareGarment } from "./GarmentCanvas";
import {
  adjustBrushSample,
  analyzeGarmentSilhouette,
  maskToFillStrokes,
  quickSelectGrow,
  traceMaskPolygons,
  type DetectedGarmentKind,
  type SilhouetteAnalysis,
} from "@/lib/silhouette-detect";

export type EditorTool = "paint" | "erase" | "smart-paint" | "smart-erase" | "outline";

export type SilhouetteInfo = {
  kind: DetectedGarmentKind;
  label: string;
  hasContours: boolean;
  complexBackground: boolean;
  coverage: number;
};

export type DraftDesign = {
  id?: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  baseLuminance: number;
  protectWhite: boolean;
  piece: PieceKey | "custom";
  silhouette?: ProductSilhouette;
  detail?: string;
  regions: GarmentRegion[];
  revision?: number;
};

const DEFAULT_KIND_LABEL: Record<RegionKind, string> = {
  fabric: "Main fabric",
  lapel: "Lapel",
  exclude: "Keep original",
  button: "Buttons",
};

function cloneRegions(regions: GarmentRegion[]): GarmentRegion[] {
  return JSON.parse(JSON.stringify(regions)) as GarmentRegion[];
}

export function StudioEditorCanvas({
  gender,
  compare,
  draft,
  draftVersion,
  tool: editorTool,
  brushSize,
  regionKind,
  regionNameInput,
  selectedRegionId,
  drawingOutline,
  outlinePoints,
  livePreview,
  saving,
  fabric,
  details,
  autoSelectTrigger = 0,
  onPushHistory,
  onCommitRegions,
  onAddOutlinePoint,
  onFinishOutline,
  onBrushActiveChange,
  onPhotoReadyChange,
  onSilhouetteDetected,
  onAnalysisStateChange,
  onToast,
  onTriggerUpload,
}: {
  gender: Gender;
  compare: boolean;
  draft: DraftDesign;
  draftVersion: number;
  tool: EditorTool;
  brushSize: number;
  regionKind: RegionKind;
  regionNameInput: string;
  selectedRegionId: string | null;
  drawingOutline: boolean;
  outlinePoints: [number, number][];
  livePreview: boolean;
  saving: boolean;
  fabric: Fabric;
  details: TailoringDetails;
  autoSelectTrigger?: number;
  onPushHistory: () => void;
  onCommitRegions: (
    nextRegions: GarmentRegion[],
    nextSelectedId: string | null,
    clearRegionName?: boolean
  ) => void;
  onAddOutlinePoint: (pt: [number, number]) => void;
  onFinishOutline: () => void;
  onBrushActiveChange: (active: boolean) => void;
  onPhotoReadyChange: (ready: boolean) => void;
  onSilhouetteDetected?: (info: SilhouetteInfo | null) => void;
  onAnalysisStateChange?: (state: "idle" | "analyzing" | "ready" | "error") => void;
  onToast: (message: string) => void;
  onTriggerUpload?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const source = GARMENTS.find(g => g.id === draft.silhouette?.sourceId);
  const productMask = useRef<HTMLCanvasElement | null>(null);
  const autoFitSilhouette = editorTool === "smart-paint" || editorTool === "smart-erase";
  const tool = editorTool === "smart-paint" ? "paint" : editorTool === "smart-erase" ? "erase" : editorTool;
  const editorRef = useRef<HTMLDivElement>(null);
  const magnifierRef = useRef<HTMLDivElement>(null);
  const magnifierCanvasRef = useRef<HTMLCanvasElement>(null);
  const [magnifier, setMagnifier] = useState(false);
  const [magnification, setMagnification] = useState(4);
  const viewport = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(false);
  const panStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const eraseTarget = useRef<{ id: string; boundary: Uint8Array } | null>(null);
  useEffect(() => { setPan(false); }, [editorTool]);
  useEffect(() => {
    setZoom(1);
    setPan(false);
    panStart.current = null;
    cursorRef.current = null;
    if (magnifierRef.current) magnifierRef.current.style.display = "none";
  }, [draft.imageUrl]);
  const sourceImageDataRef = useRef<ImageData | null>(null);
  const silhouetteRef = useRef<SilhouetteAnalysis | null>(null);
  const regionLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCompositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseDirtyRef = useRef(true);
  const quickSelectDirtyRef = useRef(false);
  const liveRegionsRef = useRef<GarmentRegion[]>(draft.regions);
  const selectedIdRef = useRef<string | null>(selectedRegionId);
  const cursorRef = useRef<[number, number] | null>(null);
  const brushStrokeRef = useRef<{ regionId: string; strokeIndex: number; clearedName: boolean } | null>(null);
  const quickSelectRef = useRef<{
    seeds: [number, number][];
    mask: Uint8Array;
    polygons: [number, number][][];
  } | null>(null);
  const pendingAutoBrushRef = useRef<boolean>(false);
  const lastAutoSelectRef = useRef<number>(autoSelectTrigger);
  const vertexDragRef = useRef<{ regionId: string; pointIndex: number } | null>(null);
  const rafQueuedRef = useRef(false);
  const renderEditorRef = useRef<() => void>(() => {});

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [photoReady, setPhotoReady] = useState(false);
  const analysisCallbacks = useRef({ onSilhouetteDetected, onAnalysisStateChange, onToast });
  analysisCallbacks.current = { onSilhouetteDetected, onAnalysisStateChange, onToast };

  useEffect(() => {
    if (!brushStrokeRef.current && !quickSelectRef.current && !vertexDragRef.current) {
      liveRegionsRef.current = draft.regions;
      selectedIdRef.current = selectedRegionId;
    }
  }, [draft.regions, selectedRegionId]);

  const getCanvasBox = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return { left: 0, top: 0, width: 1, height: 1 };
    const rect = c.getBoundingClientRect();
    const cw = c.width || 1;
    const ch = c.height || 1;
    const scale = Math.min(rect.width / cw, rect.height / ch);
    const width = cw * scale;
    const height = ch * scale;
    return {
      left: rect.left + (rect.width - width) / 2,
      top: rect.top + (rect.height - height) / 2,
      width: Math.max(1, width),
      height: Math.max(1, height),
    };
  }, []);

  const toNormalizedPoint = useCallback(
    (clientX: number, clientY: number): [number, number] => {
      const box = getCanvasBox();
      return [
        Math.max(0, Math.min(1, (clientX - box.left) / box.width)),
        Math.max(0, Math.min(1, (clientY - box.top) / box.height)),
      ];
    },
    [getCanvasBox]
  );

  const screenDistance = useCallback(
    (a: [number, number], b: [number, number]) => {
      const box = getCanvasBox();
      return Math.hypot((a[0] - b[0]) * box.width, (a[1] - b[1]) * box.height);
    },
    [getCanvasBox]
  );

  const renderEditor = useCallback(() => {
    const c = canvasRef.current;
    const src = sourceImageDataRef.current;
    if (!c || !src) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const box = getCanvasBox();
    const px = w / (box.width || w);
    const sil = silhouetteRef.current;

    if (!baseCompositeCanvasRef.current) {
      baseCompositeCanvasRef.current = document.createElement("canvas");
    }
    const baseCanvas = baseCompositeCanvasRef.current;
    if (baseCanvas.width !== w || baseCanvas.height !== h) {
      baseCanvas.width = w;
      baseCanvas.height = h;
      baseDirtyRef.current = true;
    }

    if (baseDirtyRef.current) {
      baseDirtyRef.current = false;
      const bctx = baseCanvas.getContext("2d")!;
      bctx.putImageData(src, 0, 0);

      if (!regionLayerCanvasRef.current) {
        regionLayerCanvasRef.current = document.createElement("canvas");
      }
      const layerCanvas = regionLayerCanvasRef.current;
      if (layerCanvas.width !== w || layerCanvas.height !== h) {
        layerCanvas.width = w;
        layerCanvas.height = h;
      }
      const layerCtx = layerCanvas.getContext("2d")!;

      const regions = liveRegionsRef.current;
      const activeId = selectedIdRef.current;

      for (const r of regions) {
        const isSelected = r.id === activeId;
        const col = REGION_COLOURS[r.kind];
        paintRegionAlpha(layerCtx, r, w, h, col);
        if (productMask.current) {
          layerCtx.save();
          layerCtx.globalCompositeOperation = "destination-in";
          layerCtx.drawImage(productMask.current, 0, 0, w, h);
          layerCtx.restore();
        }
        bctx.save();
        bctx.globalAlpha = isSelected ? 0.36 : 0.17;
        bctx.drawImage(layerCanvas, 0, 0);
        bctx.restore();

        if (tool === "outline" && (r.points?.length ?? 0) >= 3) {
          const path = polyPath(r.points, w, h);
          bctx.strokeStyle = col;
          bctx.lineWidth = (isSelected ? 2 : 1.1) * px;
          bctx.setLineDash(r.kind === "exclude" ? [5 * px, 4 * px] : []);
          bctx.stroke(path);
          bctx.setLineDash([]);

          if (isSelected && !drawingOutline) {
            for (const [rx, ry] of r.points) {
              bctx.beginPath();
              bctx.arc(rx * w, ry * h, 4.5 * px, 0, Math.PI * 2);
              bctx.fillStyle = "#ffffff";
              bctx.fill();
              bctx.lineWidth = 1.6 * px;
              bctx.strokeStyle = col;
              bctx.stroke();
            }
          }
        }
      }

      // Draw detected garment silhouette guide when Auto-fit is active
      if (autoFitSilhouette && tool === "paint" && regionKind !== "exclude" && sil && sil.contours.length > 0) {
        bctx.save();
        bctx.strokeStyle = "rgba(40, 121, 73, 0.5)";
        bctx.lineWidth = 1.4 * px;
        bctx.setLineDash([4 * px, 4 * px]);
        for (const contour of sil.contours) {
          if (contour.length < 2) continue;
          bctx.beginPath();
          contour.forEach(([cx, cy], idx) => (idx ? bctx.lineTo(cx * w, cy * h) : bctx.moveTo(cx * w, cy * h)));
          bctx.closePath();
          bctx.stroke();
        }
        bctx.restore();
      }
    }

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(baseCanvas, 0, 0);

    if (outlinePoints.length > 0) {
      const col = REGION_COLOURS[regionKind];
      ctx.beginPath();
      outlinePoints.forEach(([ox, oy], idx) =>
        idx ? ctx.lineTo(ox * w, oy * h) : ctx.moveTo(ox * w, oy * h)
      );
      ctx.strokeStyle = col;
      ctx.lineWidth = 2 * px;
      ctx.stroke();

      outlinePoints.forEach(([ox, oy], idx) => {
        ctx.beginPath();
        ctx.arc(ox * w, oy * h, (idx === 0 ? 6 : 4) * px, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? col : "#ffffff";
        ctx.fill();
        ctx.lineWidth = 1.5 * px;
        ctx.strokeStyle = col;
        ctx.stroke();
      });
    }

    // Recompute Quick Selection at most once per animation frame
    const qs = quickSelectRef.current;
    if (qs && quickSelectDirtyRef.current && sil) {
      quickSelectDirtyRef.current = false;
      const grown = quickSelectGrow(sil, qs.seeds, brushSize, eraseTarget.current?.boundary);
      qs.mask = grown.mask;
      qs.polygons = grown.polygons;
    }

    // Draw Quick Selection live marching-ants preview
    if (qs && qs.polygons.length > 0) {
      ctx.save();
      ctx.fillStyle = tool === "erase" ? "rgba(185, 57, 46, 0.38)" : "rgba(49, 156, 114, 0.28)";
      for (const poly of qs.polygons) {
        if (poly.length < 3) continue;
        const p2d = polyPath(poly, w, h);
        ctx.fill(p2d);
        ctx.lineWidth = 1.6 * px;
        ctx.strokeStyle = "#ffffff";
        ctx.setLineDash([]);
        ctx.stroke(p2d);
        ctx.strokeStyle = "#1b1b1d";
        ctx.setLineDash([5 * px, 5 * px]);
        ctx.stroke(p2d);
      }
      ctx.restore();
    }

    const cursor = cursorRef.current;
    if (cursor && tool !== "outline") {
      let drawX = cursor[0] * w;
      let drawY = cursor[1] * h;
      let drawR = (brushSize * w) / 1600;
      let outsideSilhouette = false;

      if (
        autoFitSilhouette &&
        tool === "paint" &&
        regionKind !== "exclude" &&
        sil &&
        !sil.isComplexBackground &&
        sil.contours.length > 0
      ) {
        const sample = adjustBrushSample(sil, cursor, brushSize);
        if (sample.accepted) {
          drawX = sample.point[0] * w;
          drawY = sample.point[1] * h;
          drawR = (sample.width * w) / 2;
        } else {
          outsideSilhouette = true;
        }
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR, 0, Math.PI * 2);
      if (outsideSilhouette) {
        ctx.setLineDash([3 * px, 3 * px]);
        ctx.lineWidth = 1.4 * px;
        ctx.strokeStyle = "rgba(27, 27, 29, 0.35)";
        ctx.stroke();
      } else {
        ctx.lineWidth = 3 * px;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.lineWidth = 1.2 * px;
        ctx.strokeStyle = tool === "erase" ? "#ae594c" : "#287949";
        ctx.stroke();
      }
      ctx.restore();
    }
    // Sample the finished editor frame, including live masks, vertices and brush edges.
    const lens = magnifierCanvasRef.current;
    const panel = magnifierRef.current;
    const host = editorRef.current;
    if (panel) panel.style.display = magnifier && cursor && !pan && !livePreview ? "block" : "none";
    if (magnifier && cursor && lens && panel && host && !pan && !livePreview) {
      const hostBox = host.getBoundingClientRect();
      const pointerX = box.left + cursor[0] * box.width - hostBox.left;
      const onLeft = pointerX > hostBox.width / 2;
      panel.style.left = onLeft ? "8px" : "auto";
      panel.style.right = onLeft ? "auto" : "8px";
      const lx = lens.getContext("2d");
      if (lx) {
        const cropW = (lens.getBoundingClientRect().width / magnification) * w / box.width;
        const cropH = (lens.getBoundingClientRect().height / magnification) * h / box.height;
        lx.clearRect(0, 0, lens.width, lens.height);
        lx.fillStyle = "#f1f1f1";
        lx.fillRect(0, 0, lens.width, lens.height);
        lx.imageSmoothingEnabled = true;
        // Out-of-image areas stay blank instead of shifting the crosshair at an edge.
        lx.drawImage(c, cursor[0] * w - cropW / 2, cursor[1] * h - cropH / 2, cropW, cropH, 0, 0, lens.width, lens.height);
        lx.beginPath();
        const mid = lens.width / 2;
        lx.moveTo(mid - 16, mid); lx.lineTo(mid + 16, mid);
        lx.moveTo(mid, mid - 16); lx.lineTo(mid, mid + 16);
        lx.strokeStyle = "white"; lx.lineWidth = 5; lx.stroke();
        lx.strokeStyle = "#1b1b1d"; lx.lineWidth = 2; lx.stroke();
      }
    }
  }, [autoFitSilhouette, brushSize, drawingOutline, getCanvasBox, outlinePoints, regionKind, tool, magnifier, magnification, pan, livePreview]);

  renderEditorRef.current = renderEditor;
  const queueRender = useCallback(() => {
    if (rafQueuedRef.current) return;
    rafQueuedRef.current = true;
    requestAnimationFrame(() => {
      rafQueuedRef.current = false;
      renderEditorRef.current();
    });
  }, []);

  // Decode draft source photograph whenever `draft.imageUrl` changes
  useEffect(() => {
    let alive = true;
    if (!draft.imageUrl) {
      sourceImageDataRef.current = null;
      silhouetteRef.current = null;
      setPhotoReady(false);
      setLoading(false);
      setLoadError(null);
      onPhotoReadyChange(false);
      return;
    }

    setLoading(true);
    sourceImageDataRef.current = null;
    silhouetteRef.current = null;
    analysisCallbacks.current.onSilhouetteDetected?.(null);
    setLoadError(null);
    setPhotoReady(false);
    onPhotoReadyChange(false);

    productMask.current = null;
    Promise.all([loadStudioImage(draft.imageUrl), source ? prepareGarment(source) : null])
      .then(([img, product]) => {
        if (!alive) return;
        // Product templates use a full-frame fabric region. Clip the highlight
        // to the same cutout the customer sees, leaving the editable paths intact.
        if (product) {
          const mask = document.createElement("canvas");
          mask.width = product.w;
          mask.height = product.h;
          const ctx = mask.getContext("2d")!;
          const pixels = ctx.createImageData(product.w, product.h);
          for (let i = 0; i < product.bgAlpha.length; i++) pixels.data[i * 4 + 3] = product.bgAlpha[i];
          ctx.putImageData(pixels, 0, 0);
          productMask.current = mask;
        }
        const ratio = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * ratio));
        const h = Math.max(1, Math.round(img.naturalHeight * ratio));

        const off = document.createElement("canvas");
        off.width = w;
        off.height = h;
        const ox = off.getContext("2d", { willReadFrequently: true })!;
        ox.drawImage(img, 0, 0, w, h);
        const imgData = ox.getImageData(0, 0, w, h);
        sourceImageDataRef.current = imgData;
        baseDirtyRef.current = true;

        const c = canvasRef.current;
        if (c) {
          c.width = w;
          c.height = h;
        }
        setLoading(false);
        setPhotoReady(true);
        onPhotoReadyChange(true);
        requestAnimationFrame(() => renderEditorRef.current());
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setLoading(false);
        setPhotoReady(false);
        onPhotoReadyChange(false);
        const msg =
          err instanceof Error
            ? err.message
            : "Could not load this photograph. Reload or upload it again.";
        setLoadError(msg);
        onToast(msg);
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.imageUrl, source]);

  // Reuse decoded pixels when the category changes. Terminate obsolete jobs so
  // an older photo/category can never overwrite the current detection.
  useEffect(() => {
    silhouetteRef.current = null;
    analysisCallbacks.current.onSilhouetteDetected?.(null);
    const image = sourceImageDataRef.current;
    if (!photoReady || !image) {
      analysisCallbacks.current.onAnalysisStateChange?.("idle");
      return;
    }
    let cancelled = false;
    let worker: Worker | undefined;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    analysisCallbacks.current.onAnalysisStateChange?.("analyzing");
    const complete = (analysis: SilhouetteAnalysis) => {
      if (cancelled) return;
      silhouetteRef.current = analysis;
      analysisCallbacks.current.onSilhouetteDetected?.({
        kind: analysis.detectedKind,
        label: analysis.detectedLabel,
        hasContours: analysis.contours.length > 0,
        complexBackground: analysis.isComplexBackground,
        coverage: analysis.coverage,
      });
      analysisCallbacks.current.onAnalysisStateChange?.("ready");
      queueRender();
      worker?.terminate();
    };
    const fail = () => {
      if (cancelled) return;
      analysisCallbacks.current.onAnalysisStateChange?.("error");
      analysisCallbacks.current.onToast("Auto-fit is unavailable for this photo. Paint or outline the garment manually.");
      worker?.terminate();
    };
    const fallback = () => {
      worker?.terminate();
      // Yield once so the analyzing message can paint in browsers without workers.
      fallbackTimer = setTimeout(() => {
        if (cancelled) return;
        try { complete(analyzeGarmentSilhouette(image, draft.piece)); }
        catch { fail(); }
      }, 0);
    };
    try {
      worker = new Worker(new URL("../../lib/silhouette.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ analysis?: SilhouetteAnalysis; error?: string }>) => {
        if (event.data.analysis) complete(event.data.analysis);
        else fail();
      };
      worker.onerror = (event) => { event.preventDefault(); fallback(); };
      // Structured cloning preserves the editor's source buffer for rendering.
      worker.postMessage({ image: { width: image.width, height: image.height, data: image.data }, piece: draft.piece });
    } catch { fallback(); }
    return () => {
      cancelled = true;
      clearTimeout(fallbackTimer);
      worker?.terminate();
    };
    // queueRender changes with tools/overlays; it must not restart image analysis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoReady, draft.imageUrl, draft.piece]);

  // Re-render overlays whenever tool/selection/regions/points change
  useEffect(() => {
    if (photoReady && !livePreview) {
      baseDirtyRef.current = true;
      queueRender();
    }
  }, [
    photoReady,
    livePreview,
    draft.regions,
    draftVersion,
    selectedRegionId,
    tool,
    brushSize,
    drawingOutline,
    outlinePoints,
    regionKind,
    autoFitSilhouette,
    magnifier,
    magnification,
    pan,
    zoom,
    queueRender,
  ]);

  const applyMaskToTargetRegion = useCallback(
    (newMask: Uint8Array, sil: SilhouetteAnalysis) => {
      const cloned = cloneRegions(liveRegionsRef.current);
      let target = cloned.find((r) => r.id === selectedIdRef.current && r.kind === regionKind);
      if (!target && cloned.length >= 60) {
        onToast("Select an existing area to continue painting.");
        return;
      }

      let clearedName = false;
      if (!target) {
        target = {
          id: crypto.randomUUID(),
          name: regionNameInput.trim() || DEFAULT_KIND_LABEL[regionKind],
          kind: regionKind,
          rotation: 0,
          points: [],
          strokes: [],
        };
        cloned.push(target);
        clearedName = true;
      }

      const { aw, ah } = sil;
      const unionMask = new Uint8Array(newMask);

      // Union with any existing markings in the selected target region
      if ((target.points?.length ?? 0) >= 3 || (target.strokes?.length ?? 0) > 0) {
        const tmp = document.createElement("canvas");
        tmp.width = aw;
        tmp.height = ah;
        const tx = tmp.getContext("2d", { willReadFrequently: true })!;
        paintRegionAlpha(tx, target, aw, ah);
        const existingData = tx.getImageData(0, 0, aw, ah).data;
        for (let i = 0; i < aw * ah; i++) {
          if (existingData[i * 4 + 3] >= 96) unionMask[i] = 1;
        }
      }

      const polygons = traceMaskPolygons(unionMask, aw, ah, 400);
      if (polygons.length === 0) {
        onToast("No garment area found. Brush inside the garment or use Outline.");
        return false;
      }

      target.points = polygons[0];
      if (polygons.length > 1) {
        // Rasterize primary polygon to isolate secondary islands (e.g., second trouser leg)
        const pCanvas = document.createElement("canvas");
        pCanvas.width = aw;
        pCanvas.height = ah;
        const pxCtx = pCanvas.getContext("2d", { willReadFrequently: true })!;
        pxCtx.fillStyle = "#ffffff";
        pxCtx.fill(polyPath(polygons[0], aw, ah));
        const pData = pxCtx.getImageData(0, 0, aw, ah).data;
        const secondaryMask = new Uint8Array(aw * ah);
        for (let i = 0; i < aw * ah; i++) {
          if (unionMask[i] && pData[i * 4 + 3] < 96) secondaryMask[i] = 1;
        }
        target.strokes = maskToFillStrokes(secondaryMask, aw, ah, 140);
      } else {
        target.strokes = [];
      }

      onPushHistory();
      selectedIdRef.current = target.id;
      liveRegionsRef.current = cloned;
      onCommitRegions(cloned, target.id, clearedName);
      return true;
    },
    [onCommitRegions, onPushHistory, onToast, regionKind, regionNameInput]
  );

  useEffect(() => {
    if (autoSelectTrigger === lastAutoSelectRef.current) return;
    lastAutoSelectRef.current = autoSelectTrigger;
    if (saving || drawingOutline || livePreview || regionKind !== "fabric" || brushStrokeRef.current || quickSelectRef.current) return;
    const sil = silhouetteRef.current;
    if (!photoReady || !sil || sil.contours.length === 0) {
      onToast("Upload a garment photo with a clear background to auto-select.");
      return;
    }
    if (sil.isComplexBackground) {
      onToast("For busy backgrounds, brush inside the garment to select its fabric without selecting the surroundings.");
      return;
    }
    if (!applyMaskToTargetRegion(sil.fgMask, sil)) return;
    onToast(
      `Selected ${sil.detectedLabel.toLowerCase()}. Use Manual paint or Manual erase to refine the edges.`
    );
  }, [applyMaskToTargetRegion, autoSelectTrigger, onToast, photoReady, saving, drawingOutline, livePreview, tool, regionKind]);

  const resolveBrushSample = useCallback(
    (p: [number, number]) => {
      const sil = silhouetteRef.current;
      if (
        autoFitSilhouette &&
        tool === "paint" &&
        regionKind !== "exclude" &&
        sil &&
        !sil.isComplexBackground &&
        sil.contours.length > 0
      ) {
        return adjustBrushSample(sil, p, brushSize);
      }
      return {
        accepted: true as const,
        point: p,
        width: brushSize / 800,
        adjusted: false,
      };
    },
    [autoFitSilhouette, brushSize, regionKind, tool]
  );

  const beginBrushStroke = useCallback(
    (pt: [number, number], width: number): boolean => {
      const cloned = cloneRegions(liveRegionsRef.current);
      let target = cloned.find((r) => r.id === selectedIdRef.current);

      if (tool === "erase" && !target) {
        onToast("Select a marked area first, or paint an area before erasing.");
        return false;
      }
      if (!target && cloned.length >= 60) {
        onToast("Select an existing area to continue painting.");
        return false;
      }
      if (target && (target.strokes?.length ?? 0) >= 200) {
        onToast("Start a separate area to continue painting.");
        return false;
      }

      onPushHistory();
      let clearedName = false;
      if (!target) {
        target = {
          id: crypto.randomUUID(),
          name: regionNameInput.trim() || DEFAULT_KIND_LABEL[regionKind],
          kind: regionKind,
          rotation: 0,
          points: [],
          strokes: [],
        };
        cloned.push(target);
        selectedIdRef.current = target.id;
        clearedName = true;
      }
      if (!target.strokes) target.strokes = [];
      target.strokes.push({
        points: [pt],
        width,
        erase: tool === "erase",
      });

      liveRegionsRef.current = cloned;
      baseDirtyRef.current = true;
      brushStrokeRef.current = {
        regionId: target.id,
        strokeIndex: target.strokes.length - 1,
        clearedName,
      };
      return true;
    },
    [onPushHistory, onToast, regionKind, regionNameInput, tool]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (livePreview || !photoReady || saving || !e.isPrimary || e.button > 0) return;
    if (pan && zoom > 1 && viewport.current) {
      panStart.current = { x: e.clientX, y: e.clientY, left: viewport.current.scrollLeft, top: viewport.current.scrollTop };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const box = getCanvasBox();
    if (
      e.clientX < box.left ||
      e.clientX > box.left + box.width ||
      e.clientY < box.top ||
      e.clientY > box.top + box.height
    ) {
      return;
    }
    e.preventDefault();
    const p = toNormalizedPoint(e.clientX, e.clientY);
    cursorRef.current = p;

    if (tool !== "outline") {
      const sil = silhouetteRef.current;
      const useQuickSelect =
        autoFitSilhouette && (tool === "erase" || regionKind !== "exclude") && sil && sil.contours.length > 0;
      if (autoFitSilhouette && !useQuickSelect) {
        onToast("Smart selection is unavailable here. Choose a manual brush.");
        return;
      }

      eraseTarget.current = null;
      if (useQuickSelect && sil && tool === "erase") {
        const layer = document.createElement("canvas");
        layer.width = sil.aw;
        layer.height = sil.ah;
        const context = layer.getContext("2d", { willReadFrequently: true })!;
        const x = Math.min(sil.aw - 1, Math.floor(p[0] * sil.aw));
        const y = Math.min(sil.ah - 1, Math.floor(p[1] * sil.ah));
        const regions = [...liveRegionsRef.current].reverse();
        const selected = regions.find(r => r.id === selectedIdRef.current);
        for (const region of selected ? [selected, ...regions.filter(r => r !== selected)] : regions) {
          paintRegionAlpha(context, region, sil.aw, sil.ah);
          if (context.getImageData(x, y, 1, 1).data[3] < 96) continue;
          const pixels = context.getImageData(0, 0, sil.aw, sil.ah).data;
          const boundary = Uint8Array.from({ length: sil.aw * sil.ah }, (_, i) => Number(pixels[i * 4 + 3] >= 96));
          eraseTarget.current = { id: region.id, boundary };
          break;
        }
        if (!eraseTarget.current) {
          onToast("Click inside a marked area to erase matching fabric.");
          return;
        }
      }

      const sample = resolveBrushSample(p);
      if (!sample.accepted) {
        pendingAutoBrushRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        onBrushActiveChange(true);
        queueRender();
        return;
      }

      if (useQuickSelect && sil) {
        const grown = quickSelectGrow(sil, [sample.point], brushSize, eraseTarget.current?.boundary);
        quickSelectRef.current = {
          seeds: [sample.point],
          mask: grown.mask,
          polygons: grown.polygons,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        onBrushActiveChange(true);
        queueRender();
        return;
      }

      if (!beginBrushStroke(sample.point, sample.width)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      onBrushActiveChange(true);
      queueRender();
      return;
    }

    // Outline mode
    if (drawingOutline) {
      if (outlinePoints.length >= 3 && screenDistance(p, outlinePoints[0]) < 12) {
        onFinishOutline();
        return;
      }
      if (outlinePoints.length >= 500) {
        onToast("Finish this outline before adding more points.");
        return;
      }
      onAddOutlinePoint(p);
      return;
    }

    // Drag vertex of selected outlined region
    const cloned = cloneRegions(liveRegionsRef.current);
    const selected = cloned.find((r) => r.id === selectedIdRef.current);
    if (!selected || !selected.points?.length) return;
    const idx = selected.points.findIndex((pt) => screenDistance(pt, p) < 12);
    if (idx >= 0) {
      onPushHistory();
      liveRegionsRef.current = cloned;
      vertexDragRef.current = { regionId: selected.id, pointIndex: idx };
      e.currentTarget.setPointerCapture(e.pointerId);
      onBrushActiveChange(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary) return;
    if (panStart.current && viewport.current) {
      viewport.current.scrollLeft = panStart.current.left + panStart.current.x - e.clientX;
      viewport.current.scrollTop = panStart.current.top + panStart.current.y - e.clientY;
      return;
    }
    if (livePreview || !photoReady || (pan && zoom > 1)) return;
    const box = getCanvasBox();
    if (!e.currentTarget.hasPointerCapture(e.pointerId) &&
      (e.clientX < box.left || e.clientX > box.left + box.width || e.clientY < box.top || e.clientY > box.top + box.height)) {
      cursorRef.current = null;
      queueRender();
      return;
    }
    const p = toNormalizedPoint(e.clientX, e.clientY);
    cursorRef.current = p;

    if (pendingAutoBrushRef.current && !brushStrokeRef.current && !quickSelectRef.current) {
      const sample = resolveBrushSample(p);
      if (sample.accepted) {
        const sil = silhouetteRef.current;
        if (autoFitSilhouette && tool === "paint" && regionKind !== "exclude" && sil && sil.contours.length > 0) {
          const grown = quickSelectGrow(sil, [sample.point], brushSize);
          quickSelectRef.current = {
            seeds: [sample.point],
            mask: grown.mask,
            polygons: grown.polygons,
          };
          pendingAutoBrushRef.current = false;
        } else if (beginBrushStroke(sample.point, sample.width)) {
          pendingAutoBrushRef.current = false;
        }
      }
      queueRender();
      return;
    }

    if (quickSelectRef.current) {
      const sample = resolveBrushSample(p);
      if (sample.accepted) {
        const seeds = quickSelectRef.current.seeds;
        const lastSeed = seeds[seeds.length - 1];
        if (seeds.length < 70 && (!lastSeed || screenDistance(lastSeed, sample.point) > 5)) {
          seeds.push(sample.point);
          quickSelectDirtyRef.current = true;
        }
      }
      queueRender();
      return;
    }

    if (brushStrokeRef.current) {
      const r = liveRegionsRef.current.find((reg) => reg.id === brushStrokeRef.current!.regionId);
      const stroke = r?.strokes?.[brushStrokeRef.current.strokeIndex];
      if (r && stroke && stroke.points.length < 1500) {
        const sample = resolveBrushSample(p);
        if (sample.accepted) {
          const last = stroke.points[stroke.points.length - 1];
          const widthDiff = Math.abs(sample.width - stroke.width) / Math.max(1e-4, stroke.width);
          if (widthDiff > 0.25 && (r.strokes?.length ?? 0) < 185) {
            r.strokes = r.strokes ?? [];
            r.strokes.push({
              points: last ? [last, sample.point] : [sample.point],
              width: sample.width,
              erase: stroke.erase,
            });
            brushStrokeRef.current.strokeIndex = r.strokes.length - 1;
            baseDirtyRef.current = true;
          } else if (!last || screenDistance(last, sample.point) > 1.2) {
            stroke.points.push(sample.point);
            baseDirtyRef.current = true;
          }
        }
      }
      queueRender();
      return;
    }

    if (vertexDragRef.current) {
      const r = liveRegionsRef.current.find((reg) => reg.id === vertexDragRef.current!.regionId);
      if (r && r.points[vertexDragRef.current.pointIndex]) {
        r.points[vertexDragRef.current.pointIndex] = p;
        baseDirtyRef.current = true;
      }
      queueRender();
      return;
    }

    queueRender();
  };

  const finishInteraction = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary) return;
    if (panStart.current) { panStart.current = null; return; }
    if (quickSelectRef.current) {
      // Pointer-up may arrive before the queued frame processes the final seeds.
      // Commit the latest selection rather than dropping the end of a fast stroke.
      const selection = quickSelectRef.current;
      const sil = silhouetteRef.current;
      const mask = quickSelectDirtyRef.current && sil
        ? quickSelectGrow(sil, selection.seeds, brushSize, eraseTarget.current?.boundary).mask
        : selection.mask;
      quickSelectDirtyRef.current = false;
      quickSelectRef.current = null;
      pendingAutoBrushRef.current = false;
      onBrushActiveChange(false);
      if (sil && tool === "erase") {
        const regions = cloneRegions(liveRegionsRef.current);
        const target = regions.find((region) => region.id === eraseTarget.current?.id);
        eraseTarget.current = null;
        if (target) {
          const strokes = target.strokes ?? [];
          const erasers = maskToFillStrokes(mask, sil.aw, sil.ah).map((stroke) => ({ ...stroke, erase: true }));
          const pointCount = [...strokes, ...erasers].reduce((sum, stroke) => sum + stroke.points.length, 0);
          if (strokes.length + erasers.length > 200 || pointCount > 12000) {
            onToast("This area is too detailed for smart erase. Use Manual erase.");
          } else if (erasers.length) {
            onPushHistory();
            target.strokes = [...strokes, ...erasers];
            liveRegionsRef.current = regions;
            onCommitRegions(regions, target.id);
          }
        }
      } else if (silhouetteRef.current) {
        applyMaskToTargetRegion(mask, silhouetteRef.current);
      }
      queueRender();
      return;
    }
    if (pendingAutoBrushRef.current && !brushStrokeRef.current) {
      pendingAutoBrushRef.current = false;
      onBrushActiveChange(false);
      queueRender();
      return;
    }
    pendingAutoBrushRef.current = false;
    if (brushStrokeRef.current) {
      const { regionId, clearedName } = brushStrokeRef.current;
      brushStrokeRef.current = null;
      onBrushActiveChange(false);
      onCommitRegions(liveRegionsRef.current, regionId, clearedName);
      queueRender();
    } else if (vertexDragRef.current) {
      const { regionId } = vertexDragRef.current;
      vertexDragRef.current = null;
      onBrushActiveChange(false);
      onCommitRegions(liveRegionsRef.current, regionId, false);
      queueRender();
    }
  };

  const handlePointerLeave = () => {
    if (!brushStrokeRef.current && !quickSelectRef.current && !vertexDragRef.current && !pendingAutoBrushRef.current) {
      cursorRef.current = null;
      queueRender();
    }
  };

  const draftTemplate: GarmentTemplate = useMemo(
    () => recordToGarmentTemplate({
      ...draft,
      id: `draft-${draft.id || "new"}`,
      revision: draftVersion,
      name: draft.name || "Draft design",
    }),
    [draft, draftVersion]
  );

  if (!draft.imageUrl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center border border-dashed border-ink/20 p-3 text-center">
        <ImagePlus aria-hidden className="mb-3 hidden text-slate md:block" size={32} strokeWidth={1.3} />
        <h3 className="text-lg font-medium text-ink">
          {saving ? "Preparing photo…" : "Add a garment photo"}
        </h3>
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-slate">
          Drop a JPG, PNG or WebP here, or choose a file.
        </p>
        {onTriggerUpload && (
          <button
            type="button"
            disabled={saving}
            onClick={onTriggerUpload}
            className="mt-5 cursor-pointer border border-ink bg-ink px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-gold hover:border-gold hover:text-ink"
          >
            Upload garment photo
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={editorRef} className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {livePreview && photoReady && compare && source ? (
        <div className="grid h-full w-full grid-cols-2 gap-2 md:gap-4">
          {[source, draftTemplate].map((template, i) => (
            <figure key={template.id} className="flex min-h-0 min-w-0 flex-col">
              <div className="flex min-h-0 flex-1 items-center justify-center">
                <GarmentCanvas template={template} fabric={fabric} details={details} gender={gender}
                  ariaLabel={`${i ? "Edited" : "Original"} silhouette of ${source.name}`}
                  className="max-h-full max-w-full object-contain" />
              </div>
              <figcaption className="truncate py-2 text-center text-sm font-medium">
                {i ? "Your design" : `${source.name} original`}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : livePreview && photoReady ? (
        <GarmentCanvas
          template={draftTemplate}
          gender={gender}
          fabric={fabric}
          details={details}
          ariaLabel={`Live fabric preview of ${draft.name || "draft template"}`}
          className="max-h-full max-w-full object-contain"
        />
      ) : null}
      <div ref={viewport} data-lenis-prevent className={livePreview ? "hidden" : "h-full w-full overflow-auto overscroll-contain"}>
        <div className="grid place-items-center" style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
        <canvas
          ref={canvasRef}
          width={Math.max(1, draft.width || 1000)}
          height={Math.max(1, draft.height || 1000)}
          role="img"
          aria-label="Design template region editor"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishInteraction}
          onPointerCancel={finishInteraction}
          onLostPointerCapture={finishInteraction}
          onPointerLeave={handlePointerLeave}
          className={`h-full w-full min-h-0 min-w-0 touch-none object-contain ${
            photoReady ? "opacity-100" : "opacity-0"
          } ${pan && zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
        />
        </div>
      </div>
      {photoReady && !livePreview && (
        <div role="group" aria-label="Canvas zoom and magnifier" className="absolute right-2 top-2 z-10 flex max-w-[95%] flex-wrap items-center justify-end gap-1 rounded-md border border-ink/15 bg-white px-1 text-xs shadow-sm">
          <button type="button" aria-label="Magnifier" aria-pressed={magnifier}
            title="Show a magnified view at the pointer while masking"
            onClick={() => setMagnifier((value) => !value)}
            className="min-h-9 cursor-pointer border-r border-ink/15 px-2 aria-pressed:bg-ink aria-pressed:text-white">
            Magnifier
          </button>
          {magnifier && (
            <select aria-label="Magnification" value={magnification}
              onChange={(e) => setMagnification(Number(e.target.value))}
              className="h-9 cursor-pointer border-r border-ink/15 bg-white px-1">
              {[2, 4, 8].map((factor) => <option key={factor} value={factor}>{factor}×</option>)}
            </select>
          )}
          <button type="button" aria-label="Zoom out" disabled={zoom === 1} onClick={() => setZoom(z => z - 0.5)} className="size-9 disabled:opacity-35">−</button>
          <button type="button" aria-label="Reset zoom to fit" onClick={() => { setZoom(1); setPan(false); }} className="h-9 min-w-10">{zoom * 100}%</button>
          <button type="button" aria-label="Zoom in" disabled={zoom === 4} onClick={() => setZoom(z => z + 0.5)} className="size-9 disabled:opacity-35">+</button>
          {zoom > 1 && <button type="button" aria-pressed={pan} onClick={() => setPan(v => !v)} className="h-9 rounded px-2 aria-pressed:bg-ink aria-pressed:text-white">Pan</button>}
        </div>
      )}
      {photoReady && !livePreview && magnifier && (
        <div ref={magnifierRef} aria-hidden="true"
          style={{ display: "none", position: "absolute", bottom: 8, right: 8, width: "clamp(112px, 26vw, 180px)", maxWidth: "46%", pointerEvents: "none", border: "1px solid #1b1b1d", background: "white", boxShadow: "0 2px 12px #0003" }}>
          <canvas ref={magnifierCanvasRef} width={360} height={360} data-magnifier
            style={{ display: "block", width: "100%", aspectRatio: "1" }} />
          <div style={{ padding: "4px 8px", fontSize: 11, color: "#1b1b1d", borderTop: "1px solid #ddd" }}>{magnification}× · {tool === "outline" ? "Outline detail" : "Mask detail"}</div>
        </div>
      )}

      {(loading || loadError) && (
        <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 border border-ink/15 bg-white/95 px-5 py-4 text-center text-[13px] text-ink shadow-sm">
          {loadError || "Loading photograph…"}
        </div>
      )}
    </div>
  );
}
