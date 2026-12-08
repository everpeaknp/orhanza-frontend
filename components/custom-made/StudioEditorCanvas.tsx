"use client";

/**
 * Interactive Suit Studio Template Editor Canvas (`Paint`, `Erase`, `Outline`, draggable polygon vertices, and live `Preview fabric`).
 * Direct TypeScript/React port of `renderEditor()` and pointer handlers from `Suit_Studio_Source/suit-studio/public/studio.js`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Fabric, PieceKey } from "@/lib/custom-made";
import {
  DEFAULT_CUSTOM_SVG,
  REGION_COLOURS,
  type GarmentRegion,
  type GarmentTemplate,
  type RegionKind,
  type TailoringDetails,
} from "@/lib/garments";
import { GarmentCanvas, loadStudioImage, paintRegionAlpha, polyPath } from "./GarmentCanvas";

export type EditorTool = "paint" | "erase" | "outline";

export type DraftDesign = {
  id?: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  baseLuminance: number;
  protectWhite: boolean;
  piece: PieceKey | "custom";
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
  draft,
  draftVersion,
  tool,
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
  onPushHistory,
  onCommitRegions,
  onAddOutlinePoint,
  onFinishOutline,
  onBrushActiveChange,
  onPhotoReadyChange,
  onToast,
  onTriggerUpload,
}: {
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
  onToast: (message: string) => void;
  onTriggerUpload?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceImageDataRef = useRef<ImageData | null>(null);
  const regionLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveRegionsRef = useRef<GarmentRegion[]>(draft.regions);
  const selectedIdRef = useRef<string | null>(selectedRegionId);
  const cursorRef = useRef<[number, number] | null>(null);
  const brushStrokeRef = useRef<{ regionId: string; strokeIndex: number; clearedName: boolean } | null>(null);
  const vertexDragRef = useRef<{ regionId: string; pointIndex: number } | null>(null);
  const rafQueuedRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [photoReady, setPhotoReady] = useState(false);

  useEffect(() => {
    if (!brushStrokeRef.current && !vertexDragRef.current) {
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
    ctx.putImageData(src, 0, 0);

    if (!regionLayerCanvasRef.current) {
      regionLayerCanvasRef.current = document.createElement("canvas");
    }
    const layerCanvas = regionLayerCanvasRef.current;
    if (layerCanvas.width !== w || layerCanvas.height !== h) {
      layerCanvas.width = w;
      layerCanvas.height = h;
    }
    const layerCtx = layerCanvas.getContext("2d")!;

    const box = getCanvasBox();
    const px = w / (box.width || w);
    const regions = liveRegionsRef.current;
    const activeId = selectedIdRef.current;

    for (const r of regions) {
      const isSelected = r.id === activeId;
      const col = REGION_COLOURS[r.kind];
      paintRegionAlpha(layerCtx, r, w, h, col);
      ctx.save();
      ctx.globalAlpha = isSelected ? 0.36 : 0.17;
      ctx.drawImage(layerCanvas, 0, 0);
      ctx.restore();

      if (tool === "outline" && (r.points?.length ?? 0) >= 3) {
        const path = polyPath(r.points, w, h);
        ctx.strokeStyle = col;
        ctx.lineWidth = (isSelected ? 2 : 1.1) * px;
        ctx.setLineDash(r.kind === "exclude" ? [5 * px, 4 * px] : []);
        ctx.stroke(path);
        ctx.setLineDash([]);

        if (isSelected && !drawingOutline) {
          for (const [rx, ry] of r.points) {
            ctx.beginPath();
            ctx.arc(rx * w, ry * h, 4.5 * px, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.6 * px;
            ctx.strokeStyle = col;
            ctx.stroke();
          }
        }
      }
    }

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

    const cursor = cursorRef.current;
    if (cursor && tool !== "outline") {
      ctx.beginPath();
      ctx.arc(cursor[0] * w, cursor[1] * h, (brushSize * w) / 1600, 0, Math.PI * 2);
      ctx.lineWidth = 3 * px;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.lineWidth = 1.2 * px;
      ctx.strokeStyle = tool === "erase" ? "#ae594c" : "#287949";
      ctx.stroke();
    }
  }, [brushSize, drawingOutline, getCanvasBox, outlinePoints, regionKind, tool]);

  const queueRender = useCallback(() => {
    if (rafQueuedRef.current) return;
    rafQueuedRef.current = true;
    requestAnimationFrame(() => {
      rafQueuedRef.current = false;
      renderEditor();
    });
  }, [renderEditor]);

  // Decode draft source photograph whenever `draft.imageUrl` changes
  useEffect(() => {
    let alive = true;
    if (!draft.imageUrl) {
      sourceImageDataRef.current = null;
      setPhotoReady(false);
      setLoading(false);
      setLoadError(null);
      onPhotoReadyChange(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setPhotoReady(false);
    onPhotoReadyChange(false);

    loadStudioImage(draft.imageUrl)
      .then((img) => {
        if (!alive) return;
        const ratio = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * ratio));
        const h = Math.max(1, Math.round(img.naturalHeight * ratio));

        const off = document.createElement("canvas");
        off.width = w;
        off.height = h;
        const ox = off.getContext("2d", { willReadFrequently: true })!;
        ox.drawImage(img, 0, 0, w, h);
        sourceImageDataRef.current = ox.getImageData(0, 0, w, h);

        const c = canvasRef.current;
        if (c) {
          c.width = w;
          c.height = h;
        }
        setLoading(false);
        setPhotoReady(true);
        onPhotoReadyChange(true);
        requestAnimationFrame(() => renderEditor());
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
  }, [draft.imageUrl]);

  // Re-render overlays whenever tool/selection/regions/points change
  useEffect(() => {
    if (photoReady && !livePreview) {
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
    queueRender,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (livePreview || !photoReady || saving || e.button > 0) return;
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
      const cloned = cloneRegions(liveRegionsRef.current);
      let target = cloned.find((r) => r.id === selectedIdRef.current);

      if (tool === "erase" && !target) {
        onToast("Select a marked area first, or paint an area before erasing.");
        return;
      }
      if (!target && cloned.length >= 60) {
        onToast("Select an existing area to continue painting.");
        return;
      }
      if (target && (target.strokes?.length ?? 0) >= 200) {
        onToast("Start a separate area to continue painting.");
        return;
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
        points: [p],
        width: brushSize / 800,
        erase: tool === "erase",
      });

      liveRegionsRef.current = cloned;
      brushStrokeRef.current = {
        regionId: target.id,
        strokeIndex: target.strokes.length - 1,
        clearedName,
      };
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
    if (livePreview || !photoReady) return;
    const p = toNormalizedPoint(e.clientX, e.clientY);
    cursorRef.current = p;

    if (brushStrokeRef.current) {
      const r = liveRegionsRef.current.find((reg) => reg.id === brushStrokeRef.current!.regionId);
      const stroke = r?.strokes?.[brushStrokeRef.current.strokeIndex];
      if (stroke && stroke.points.length < 1500) {
        const last = stroke.points[stroke.points.length - 1];
        if (!last || screenDistance(last, p) > 1.2) {
          stroke.points.push(p);
        }
      }
      queueRender();
      return;
    }

    if (vertexDragRef.current) {
      const r = liveRegionsRef.current.find((reg) => reg.id === vertexDragRef.current!.regionId);
      if (r && r.points[vertexDragRef.current.pointIndex]) {
        r.points[vertexDragRef.current.pointIndex] = p;
      }
      queueRender();
      return;
    }

    queueRender();
  };

  const finishInteraction = () => {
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
    if (!brushStrokeRef.current && !vertexDragRef.current) {
      cursorRef.current = null;
      queueRender();
    }
  };

  const draftTemplate: GarmentTemplate = useMemo(
    () => ({
      id: `draft-${draft.id || "new"}`,
      piece: draft.piece === "custom" ? "jacket" : draft.piece,
      standalone: draft.piece === "custom",
      name: draft.name || "Draft design",
      detail: draft.detail || "Draft preview",
      image: draft.imageUrl,
      w: draft.width || 1000,
      h: draft.height || 1000,
      repeat: 0.35,
      cutoutWhiteBg: false,
      baseLuminance: draft.baseLuminance,
      protectWhite: draft.protectWhite,
      silhouetteSvg: DEFAULT_CUSTOM_SVG,
      regions: draft.regions,
      cacheKey: `v${draftVersion}`,
    }),
    [draft, draftVersion]
  );

  if (!draft.imageUrl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 text-4xl text-ink/30" aria-hidden>
          ▧
        </div>
        <h3 className="text-[20px] font-light tracking-[-0.01em] text-ink">
          Start with your garment photograph.
        </h3>
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-slate">
          Upload a flat, evenly lit garment photograph in the design editor, or load the sample template to mark fabric areas.
        </p>
        {onTriggerUpload && (
          <button
            type="button"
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
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {livePreview && photoReady ? (
        <GarmentCanvas
          template={draftTemplate}
          fabric={fabric}
          details={details}
          ariaLabel={`Live fabric preview of ${draft.name || "draft template"}`}
          className="max-h-full max-w-full object-contain"
        />
      ) : (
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
          onPointerLeave={handlePointerLeave}
          className={`max-h-full max-w-full touch-none object-contain ${
            photoReady ? "opacity-100" : "opacity-0"
          } ${tool === "outline" && !drawingOutline ? "cursor-default" : "cursor-crosshair"}`}
        />
      )}

      {(loading || loadError) && (
        <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 border border-ink/15 bg-white/95 px-5 py-4 text-center text-[13px] text-ink shadow-sm">
          {loadError || "Loading photograph…"}
        </div>
      )}
    </div>
  );
}
