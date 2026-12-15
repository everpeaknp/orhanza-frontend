"use client";

/**
 * Custom Made & Suit Studio Stage:
 *  - Top-left icon selector bar: tailored SVG icons for All (Ensemble), Jacket, Waistcoat, Trousers, and Studio Photo.
 *  - Focused piece & Studio Photo views display real studio photograph thumbnails for every Jacket, Waistcoat, and Trouser.
 *  - Store Owner CMS Editor mode: hosts `StudioEditorCanvas` + `Paint` / `Erase` / `Outline` toolbars.
 */
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Fabric, PieceKey, Pieces, PieceChoices, PieceFabrics } from "@/lib/custom-made";
import {
  GARMENTS,
  garmentsFor,
  getGarment,
  PIECE_ORDER,
  PIECE_TITLE,
  SUIT_STUDIO_SAMPLE,
  type GarmentRegion,
  type GarmentTemplate,
  type RegionKind,
  type Styles,
  type TailoringDetails,
} from "@/lib/garments";
import { GarmentCanvas, warmGarmentAndFabric, type GarmentCanvasHandle } from "./GarmentCanvas";
import { PieceGarmentIcon } from "./GarmentIcons";
import { StudioEditorCanvas, type DraftDesign, type EditorTool, type SilhouetteInfo } from "./StudioEditorCanvas";

export type StageView = "ensemble" | PieceKey | "design";

/** Display order matching user request: Jacket -> Waistcoat -> Trousers */
const ICON_PIECE_ORDER: PieceKey[] = ["jacket", "waistcoat", "trousers", "shirt"];

const SOFT = [0.22, 1, 0.36, 1] as const;

export function Stage({
  fabric,
  choices,
  pieceFabrics,
  currentPiece,
  onTarget,
  pieces,
  styles,
  details,
  view,
  onView,
  onTogglePiece,
  onSelectStyle,
  onSelectStandaloneDesign,
  reduce,
  savedDesigns,
  standaloneDesign,
  editing = false,
  draft = null,
  draftVersion = 0,
  tool = "paint",
  onToolChange,
  brushSize = 48,
  onBrushSizeChange,
  regionKind = "fabric",
  regionNameInput = "",
  selectedRegionId = null,
  drawingOutline = false,
  outlinePoints = [],
  livePreview = false,
  onToggleLivePreview,
  historyCount = 0,
  onUndoStroke,
  onFinishOutline,
  onUndoOutlinePoint,
  onCancelOutline,
  saving = false,
  brushActive = false,
  onBrushActiveChange,
  photoReady = false,
  onPhotoReadyChange,
  onPushHistory,
  onCommitRegions,
  onAddOutlinePoint,
  onToast,
  onTriggerUpload,
  onPreviewColour,
}: {
  fabric: Fabric;
  choices: PieceChoices;
  pieceFabrics: PieceFabrics;
  currentPiece: PieceKey;
  onTarget: (piece: PieceKey) => void;
  pieces: Pieces;
  styles: Styles;
  details: TailoringDetails;
  view: StageView;
  onView: (v: StageView) => void;
  onTogglePiece?: (k: PieceKey) => void;
  onSelectStyle?: (piece: PieceKey, styleId: string, keepAll?: boolean) => void;
  onSelectStandaloneDesign?: (template: GarmentTemplate) => void;
  reduce: boolean;
  savedDesigns: GarmentTemplate[];
  standaloneDesign: GarmentTemplate;
  editing?: boolean;
  draft?: DraftDesign | null;
  draftVersion?: number;
  tool?: EditorTool;
  onToolChange?: (t: EditorTool) => void;
  brushSize?: number;
  onBrushSizeChange?: (size: number) => void;
  regionKind?: RegionKind;
  regionNameInput?: string;
  selectedRegionId?: string | null;
  drawingOutline?: boolean;
  outlinePoints?: [number, number][];
  livePreview?: boolean;
  onToggleLivePreview?: () => void;
  historyCount?: number;
  onUndoStroke?: () => void;
  onFinishOutline?: () => void;
  onUndoOutlinePoint?: () => void;
  onCancelOutline?: () => void;
  saving?: boolean;
  brushActive?: boolean;
  onBrushActiveChange?: (active: boolean) => void;
  photoReady?: boolean;
  onPhotoReadyChange?: (ready: boolean) => void;
  onPushHistory?: () => void;
  onCommitRegions?: (
    nextRegions: GarmentRegion[],
    nextSelectedId: string | null,
    clearRegionName?: boolean
  ) => void;
  onAddOutlinePoint?: (pt: [number, number]) => void;
  onToast?: (msg: string) => void;
  onTriggerUpload?: () => void;
  onPreviewColour?: (hex: string) => void;
}) {
  const [zoom, setZoom] = useState(false);
  const [original, setOriginal] = useState(false);
  const [studioFilter, setStudioFilter] = useState<"all" | PieceKey>("all");
  const [autoFitSilhouette, setAutoFitSilhouette] = useState(true);
  const [autoSelectTrigger, setAutoSelectTrigger] = useState(0);
  const [detectedSilhouette, setDetectedSilhouette] = useState<SilhouetteInfo | null>(null);
  const [analysisState, setAnalysisState] = useState<"idle" | "analyzing" | "ready" | "error">("idle");
  const primaryRef = useRef<GarmentCanvasHandle>(null);

  const activePieces = PIECE_ORDER.filter((k) => pieces[k]);
  const effectiveView: StageView = view;

  // Complete Studio Photo catalogue: every Jacket, Waistcoat, Trouser + Classic patch-pocket sample + saved CMS templates
  const allStudioTemplates = useMemo<GarmentTemplate[]>(() => {
    const jackets = garmentsFor("jacket", savedDesigns);
    const waistcoats = garmentsFor("waistcoat", savedDesigns);
    const trousers = garmentsFor("trousers", savedDesigns);
    const shirts = garmentsFor("shirt", savedDesigns);
    const standaloneSaved = savedDesigns.filter((d) => d.standalone);
    return [SUIT_STUDIO_SAMPLE, ...jackets, ...waistcoats, ...trousers, ...shirts, ...standaloneSaved];
  }, [savedDesigns]);

  const filteredStudioTemplates = useMemo(() => {
    if (studioFilter === "all") return allStudioTemplates;
    return allStudioTemplates.filter((t) => t.piece === studioFilter);
  }, [allStudioTemplates, studioFilter]);

  // Warm built-in silhouettes & sample template on idle
  useEffect(() => {
    const timer = setTimeout(() => {
      [SUIT_STUDIO_SAMPLE, ...GARMENTS].forEach((g) => warmGarmentAndFabric(g, fabric));
    }, 200);
    return () => clearTimeout(timer);
  }, [fabric]);

  useEffect(() => {
    setZoom(false);
  }, [effectiveView, standaloneDesign.id, editing]);

  useEffect(() => {
    setOriginal(false);
  }, [effectiveView, standaloneDesign.id, editing, fabric.slug, details.buttonFinish]);

  const focusedTemplate = effectiveView === "design"
    ? standaloneDesign
    : getGarment(currentPiece, styles[currentPiece], savedDesigns);

  const pillClass = (on: boolean) =>
    `cursor-pointer px-1.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.04em] lg:px-3 lg:text-xs lg:tracking-[0.14em] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-45 ${
      on ? "bg-ink text-ivory" : "bg-white text-ink/80 hover:bg-ink/5 hover:text-ink"
    }`;

  // ── EDITOR MODE STAGE ──
  if (editing && draft) {
    const selectedRegion = draft.regions.find((r) => r.id === selectedRegionId);
    const kindWord =
      regionKind === "exclude"
        ? "keep original"
        : regionKind === "lapel"
        ? "lapel fabric"
        : regionKind === "button"
        ? "button"
        : "main fabric";

    const helpText = livePreview
      ? "Material preview of your draft. Click Return to editor to adjust your selection."
      : !photoReady
      ? "Upload a garment photograph or choose Use sample template to begin."
      : drawingOutline
      ? `Click around the area. ${outlinePoints.length} point${outlinePoints.length === 1 ? "" : "s"} placed; click the first point or Finish region to close.`
      : tool === "outline"
      ? "Choose Start an outline in the panel, or select an existing outlined area to drag its corner points."
      : tool === "erase"
      ? "Click or drag inside a marked area to erase matching fabric. Turn Auto-fit off for a manual brush."
      : autoFitSilhouette && regionKind !== "exclude" && detectedSilhouette?.hasContours
      ? `Brush inside ${selectedRegion ? selectedRegion.name : kindWord} to follow its edges, or choose Select garment.`
      : `Paint ${selectedRegion ? selectedRegion.name : kindWord} directly on the photo. Use a smaller brush near edges.`;

    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden border-b border-ink/10 bg-white select-none md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-2.5 md:px-7 md:py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-medium text-ink md:text-[15px]">
              {draft.name || "New design template"}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-sm text-slate">
              {livePreview ? "Preview" : "Editor"}
            </span>
          </div>
        </div>

        <div className="min-h-0 flex-1 px-3 py-2 md:px-6 md:py-4">
          <StudioEditorCanvas
            draft={draft}
            draftVersion={draftVersion}
            tool={tool}
            brushSize={brushSize}
            regionKind={regionKind}
            regionNameInput={regionNameInput}
            selectedRegionId={selectedRegionId}
            drawingOutline={drawingOutline}
            outlinePoints={outlinePoints}
            livePreview={livePreview}
            saving={saving}
            fabric={fabric}
            details={details}
            autoFitSilhouette={autoFitSilhouette}
            autoSelectTrigger={autoSelectTrigger}
            onPushHistory={() => onPushHistory?.()}
            onCommitRegions={(regs, selId, clearName) => onCommitRegions?.(regs, selId, clearName)}
            onAddOutlinePoint={(pt) => onAddOutlinePoint?.(pt)}
            onFinishOutline={() => onFinishOutline?.()}
            onBrushActiveChange={(act) => onBrushActiveChange?.(act)}
            onPhotoReadyChange={(rdy) => {
              if (!rdy) setDetectedSilhouette(null);
              onPhotoReadyChange?.(rdy);
            }}
            onSilhouetteDetected={setDetectedSilhouette}
            onAnalysisStateChange={setAnalysisState}
            onToast={(m) => onToast?.(m)}
            onTriggerUpload={onTriggerUpload}
          />
        </div>

        <div className="border-t border-ink/10 bg-white px-3 py-3 md:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3">
            <div role="group" aria-label="Selection tool" className="flex rounded-lg bg-ink/[0.04] p-1">
              {(["paint", "erase", "outline"] as EditorTool[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tool === t}
                  disabled={livePreview || brushActive}
                  onClick={() => onToolChange?.(t)}
                  className={`min-h-11 cursor-pointer rounded-md px-3 text-sm capitalize transition-colors focus-visible:outline-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-40 ${tool === t ? "bg-white font-medium text-ink shadow-sm" : "text-slate hover:text-ink"}`}
                >
                  {t}
                </button>
              ))}
            </div>

            <details className="relative">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-slate hover:text-ink focus-visible:outline-2 focus-visible:outline-gold">Brush settings</summary>
              <div className="absolute bottom-full left-0 z-30 mb-2 w-60 rounded-lg border border-ink/10 bg-white p-4 shadow-lg">
            <label className="flex items-center gap-2 text-sm text-slate">
              <span>Size</span>
              <input
                type="range"
                min={8}
                max={120}
                value={brushSize}
                disabled={tool === "outline" || livePreview}
                onChange={(e) => onBrushSizeChange?.(Number(e.target.value))}
                className="min-w-0 flex-1 accent-[#1B1B1D]"
              />
              <output className="w-6 text-right text-sm font-medium text-ink">{brushSize}</output>
            </label>

            <button
              type="button"
              aria-pressed={autoFitSilhouette}
              disabled={tool === "outline" || livePreview || !photoReady || brushActive || saving || drawingOutline || (tool === "paint" && regionKind === "exclude") || !detectedSilhouette?.hasContours}
              onClick={() => setAutoFitSilhouette((v) => !v)}
              title="Keep your brush inside detected garment edges"
              className={`mt-3 min-h-11 w-full cursor-pointer rounded-md border px-3 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                autoFitSilhouette
                  ? "border-ink bg-ink text-white"
                  : "border-ink/20 bg-white text-slate hover:text-ink"
              }`}
            >
              Auto-fit {autoFitSilhouette ? "on" : "off"}
            </button>
            <form key={fabric.hex} className="mt-3" onSubmit={(event) => {
              event.preventDefault();
              const input = event.currentTarget.elements.namedItem("colour") as HTMLInputElement;
              const value = input.value.trim();
              const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value);
              let hex = value.replace(/^#/, "");
              if (rgb && rgb.slice(1).every((channel) => Number(channel) <= 255)) {
                hex = rgb.slice(1).map((channel) => Number(channel).toString(16).padStart(2, "0")).join("");
              }
              if (/^[\da-f]{3}$/i.test(hex)) hex = [...hex].map((digit) => digit + digit).join("");
              if (!/^[\da-f]{6}$/i.test(hex)) {
                input.setCustomValidity("Enter #000, #000000 or rgb(0, 0, 0).");
                input.reportValidity();
                return;
              }
              onPreviewColour?.("#" + hex);
            }}>
              <label className="block text-sm">Preview colour
                <input name="colour" defaultValue={fabric.hex} placeholder="#000000 or rgb(0, 0, 0)" onInput={(event) => event.currentTarget.setCustomValidity("")} className="mt-1 w-full border border-ink/20 px-2 py-2" />
              </label>
              <button className="mt-1 py-1 text-sm underline" type="submit">Apply colour</button>
            </form>
              </div>
            </details>

            <button
              type="button"
              disabled={livePreview || !photoReady || brushActive || saving || drawingOutline || tool !== "paint" || regionKind !== "fabric" || !detectedSilhouette?.hasContours || detectedSilhouette.complexBackground}
              onClick={() => setAutoSelectTrigger((n) => n + 1)}
              title="Automatically select the entire detected coat, pant, or waistcoat silhouette"
              className="min-h-11 cursor-pointer rounded-md bg-ink px-4 text-sm font-medium text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Select garment
            </button>

            <button
              type="button"
              disabled={historyCount === 0 || livePreview || brushActive}
              onClick={() => onUndoStroke?.()}
              className="min-h-11 cursor-pointer px-3 text-sm text-slate hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Undo
            </button>

            <button
              type="button"
              aria-pressed={livePreview}
              disabled={!photoReady || drawingOutline}
              onClick={() => onToggleLivePreview?.()}
              className={`min-h-11 cursor-pointer rounded-md border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                livePreview
                  ? "border-ink bg-ink text-ivory"
                  : "border-ink/25 bg-white text-ink hover:border-ink"
              }`}
            >
              {livePreview ? "Edit" : "Preview"}
            </button>
          </div>

          <div className="mt-2 text-center text-sm leading-relaxed text-slate" aria-live="polite" role="status" aria-busy={analysisState === "analyzing"}>
            <p>
              {livePreview ? "Fabric preview" : analysisState === "analyzing" ? "Detecting edges…" : analysisState === "error" ? "Auto-fit unavailable. Use Paint or Outline." : detectedSilhouette?.complexBackground ? "Busy background — brush inside the fabric to select it." : detectedSilhouette?.hasContours ? `${detectedSilhouette.label} ready` : "Upload a garment photo to begin."}
            </p>
          </div>

          {tool === "outline" && !livePreview && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={!drawingOutline || outlinePoints.length < 3}
                onClick={() => onFinishOutline?.()}
                className="cursor-pointer bg-ink px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-ivory hover:bg-gold hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                Finish region
              </button>
              <button
                type="button"
                disabled={!drawingOutline || outlinePoints.length === 0}
                onClick={() => onUndoOutlinePoint?.()}
                className="cursor-pointer border border-ink/20 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Undo point
              </button>
              <button
                type="button"
                disabled={!drawingOutline}
                onClick={() => onCancelOutline?.()}
                className="cursor-pointer border border-ink/20 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Cancel drawing
              </button>
            </div>
          )}

          <details className="mt-1 text-center text-sm text-slate">
            <summary className="mx-auto w-fit cursor-pointer px-3 py-2 hover:text-ink">How to select</summary>
            <p className="mx-auto max-w-lg pb-2 leading-relaxed">{helpText}</p>
          </details>
        </div>
      </div>
    );
  }

  // Piece options when inspecting a specific garment (`jacket` | `waistcoat` | `trousers`)
  const activePieceOptions =
    effectiveView !== "ensemble" && effectiveView !== "design"
      ? garmentsFor(effectiveView, savedDesigns)
      : [];

  // ── CUSTOMER PREVIEW STAGE ──
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden border-b border-ink/10 bg-[#F4F4F4] select-none md:border-b-0 md:border-r">
      {/* Top bar: responsive flex container prevents tablist & tools from overlapping on mobile */}
      <div className="pointer-events-none relative z-20 mx-3 mt-2.5 flex flex-wrap items-start justify-between gap-1.5 md:mx-6 md:mt-5 md:gap-3">
        {/* Top-left: Text tab bar — always includes ALL + Jacket, Waistcoat, Trousers, Studio Photo */}
        <div
          role="tablist"
          aria-label="Select garment view"
          className="pointer-events-auto flex max-w-full flex-wrap items-center gap-0.5 border border-ink/12 bg-white/90 p-0.5 backdrop-blur-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveView === "ensemble"}
            onClick={() => onView("ensemble")}
            className={pillClass(effectiveView === "ensemble")}
          >
            All ({activePieces.length})
          </button>

          {ICON_PIECE_ORDER.map((k) => {
            const on = effectiveView === k;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => onView(k)}
                className={pillClass(on)}
              >
                {PIECE_TITLE[k]}
                {!pieces[k] && <span className="ml-1 opacity-45">·</span>}
              </button>
            );
          })}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveView === "design"}
            onClick={() => onView("design")}
            className={pillClass(effectiveView === "design")}
          >
            Studio<span className="hidden sm:inline"> Photo</span>
          </button>
        </div>

        {/* Top-right: Suit Studio inspection tools (View original photo, Zoom details, Download preview) */}
        <div className="pointer-events-auto ml-auto flex items-center gap-0.5 border border-ink/12 bg-white/90 p-0.5 backdrop-blur-sm">
        <button
          type="button"
          aria-pressed={original}
          onClick={() => setOriginal((o) => !o)}
          className={pillClass(original)}
          title={original ? "Return to fabric preview" : "View original photo"}
        >
          <span className="hidden lg:inline">{original ? "Return to preview" : "Original photo"}</span>
          <span className="lg:hidden">{original ? "Fabric" : "Original"}</span>
        </button>
        <button
          type="button"
          aria-pressed={zoom}
          onClick={() => setZoom((z) => !z)}
          className={pillClass(zoom)}
          title={zoom ? "Show full garment" : "Zoom details"}
        >
          {zoom ? "100%" : "Zoom"}
        </button>
        <button
          type="button"
          onClick={() =>
            primaryRef.current?.downloadPng(
              `orhanza-${focusedTemplate.id}-${fabric.slug}.png`
            )
          }
          className={pillClass(false)}
          title={`Download ${focusedTemplate.name} as PNG`}
          disabled={effectiveView === "ensemble" && !activePieces.length}
        >
          PNG ↓
        </button>
        </div>
      </div>

      {/* Center Canvas Stage */}
      <div
        className={`flex min-h-0 flex-1 items-center justify-center px-3 pt-2 md:px-6 md:pt-4 ${
          effectiveView === "ensemble" ? "pb-3 md:pb-20" : effectiveView === "design" ? "pb-28 md:pb-36" : "pb-28 md:pb-44"
        }`}
      >
        {effectiveView === "ensemble" ? (
          <motion.div
            key="ensemble"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduce ? 0 : 0.45, ease: SOFT }}
            role="group"
            aria-label="Selected garments"
            className={`grid h-full w-full max-w-6xl gap-2 md:gap-4 ${
              activePieces.length === 4 ? "grid-cols-2 grid-rows-2 xl:grid-cols-4 xl:grid-rows-1"
                : activePieces.length === 3 ? "grid-cols-3"
                : activePieces.length === 2 ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {!activePieces.length && (
              <p className="self-center text-center text-sm text-slate">Choose a garment above to start your outfit.</p>
            )}
            {activePieces.map((k) => {
              const tmpl = getGarment(k, styles[k], savedDesigns);
              const cloth = pieceFabrics[k];
              return (
                <div key={k} className="flex min-h-0 min-w-0 flex-col items-center justify-center">
                  <button
                    type="button"
                    onClick={() => onView(k)}
                    title={`Inspect ${tmpl.name} ${PIECE_TITLE[k].toLowerCase()}`}
                    className="group flex min-h-0 w-full flex-1 cursor-pointer items-center justify-center overflow-hidden focus-visible:outline-2 focus-visible:outline-gold"
                  >
                    <GarmentCanvas
                      ref={k === currentPiece ? primaryRef : undefined}
                      template={tmpl}
                      fabric={cloth}
                      details={choices[k].details}
                      original={original}
                      ariaLabel={`${tmpl.name} ${PIECE_TITLE[k].toLowerCase()} in ${cloth.name}`}
                      className={`max-h-full max-w-full object-contain transition-transform duration-300 ${zoom ? "scale-150" : "group-hover:scale-[1.03]"}`}
                    />
                  </button>
                  <div className={`mt-1 w-full max-w-56 border-t pt-1 text-center md:mt-3 md:pt-2 ${currentPiece === k ? "border-ink" : "border-ink/15"}`}>
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate md:text-xs">{PIECE_TITLE[k]}</span>
                    <select
                      aria-label={`${PIECE_TITLE[k]} style`}
                      value={tmpl.id}
                      onChange={(e) => onSelectStyle?.(k, e.target.value, true)}
                      className="max-w-full cursor-pointer truncate bg-transparent text-center text-xs font-medium text-ink md:my-1 md:text-base"
                    >
                      {garmentsFor(k, savedDesigns).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                    <button
                      type="button"
                      aria-label={`Edit ${PIECE_TITLE[k]} fabric, ${cloth.name}`}
                      aria-pressed={k === currentPiece}
                      onClick={() => onTarget(k)}
                      className="mx-auto flex max-w-full cursor-pointer items-center justify-center gap-1.5 text-[11px] text-slate hover:underline md:text-sm"
                    >
                      <span aria-hidden className="size-3 shrink-0 border border-ink/10 bg-cover md:size-4" style={{ backgroundColor: cloth.hex, backgroundImage: `url("${cloth.thumb}")` }} />
                      <span className="truncate">{cloth.name}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key={`${effectiveView}-${focusedTemplate.id}-${focusedTemplate.revision ?? 0}`}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0, scale: zoom ? 1.55 : 1 }}
            transition={{ duration: reduce ? 0 : 0.4, ease: SOFT }}
            style={{ transformOrigin: "50% 38%" }}
            className="flex h-full w-full items-center justify-center"
          >
            <GarmentCanvas
              ref={primaryRef}
              template={focusedTemplate}
              fabric={fabric}
              details={details}
              original={original}
              ariaLabel={`${focusedTemplate.name} in ${fabric.name}`}
              className="max-h-full max-w-full object-contain"
            />
          </motion.div>
        )}
      </div>

      {/* Bottom-center floating Studio Photo strip:
          - In `design` (Studio Photo) mode: shows studio photos for EVERY Jacket, Waistcoat, and Trouser (with icon filter).
          - In `jacket` | `waistcoat` | `trousers` mode: shows studio photo thumbnails for that piece + Include toggle. */}
      {effectiveView === "design" && (
        <div className="absolute bottom-2.5 left-1/2 z-20 flex max-w-[95%] -translate-x-1/2 items-center gap-2.5 border border-ink/15 bg-white/95 p-2.5 shadow-sm backdrop-blur-sm md:bottom-6 md:max-w-[680px] xl:max-w-[760px]">
          {/* Garment icon filter inside Studio Photo strip */}
          <div className="flex shrink-0 flex-col gap-1 border-r border-ink/12 pr-2.5 sm:flex-row">
            <button
              type="button"
              aria-pressed={studioFilter === "all"}
              title="All studio photos"
              onClick={() => setStudioFilter("all")}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center text-[10.5px] font-semibold uppercase tracking-[0.08em] transition-colors md:h-10 md:w-10 ${
                studioFilter === "all" ? "bg-ink text-ivory" : "text-ink/70 hover:bg-ink/5"
              }`}
            >
              All
            </button>
            {ICON_PIECE_ORDER.map((pk) => (
              <button
                key={pk}
                type="button"
                aria-pressed={studioFilter === pk}
                aria-label={`Filter ${PIECE_TITLE[pk]} studio photos`}
                title={`${PIECE_TITLE[pk]} studio photos`}
                onClick={() => setStudioFilter(pk)}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center transition-colors md:h-10 md:w-10 ${
                  studioFilter === pk ? "bg-ink text-ivory" : "text-ink/70 hover:bg-ink/5"
                }`}
              >
                <PieceGarmentIcon piece={pk} size={19} />
              </button>
            ))}
          </div>

          {/* Scrollable studio photograph thumbnails for every Jacket, Waistcoat & Trouser */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            {filteredStudioTemplates.map((tmpl) => {
              const isSel = standaloneDesign.id === tmpl.id;
              return (
                <button
                  key={tmpl.id}
                  type="button"
                  aria-pressed={isSel}
                  title={`${PIECE_TITLE[tmpl.piece]} — ${tmpl.name}`}
                  onClick={() => onSelectStandaloneDesign?.(tmpl)}
                  className={`group flex shrink-0 cursor-pointer items-center gap-2.5 border px-2.5 py-1.5 text-left transition-colors ${
                    isSel
                      ? "border-ink bg-ink/[0.04]"
                      : "border-ink/12 bg-white hover:border-ink/45"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tmpl.image}
                    alt={tmpl.name}
                    loading="lazy"
                    className="h-12 w-10 shrink-0 bg-[#f7f7f7] object-contain md:h-14 md:w-11"
                  />
                  <span className="hidden max-w-[105px] truncate text-[11.5px] font-medium text-ink sm:inline md:text-[12px]">
                    {tmpl.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {effectiveView !== "ensemble" && effectiveView !== "design" && (
        <div data-style-selector className="absolute bottom-2.5 left-1/2 z-20 flex w-max max-w-[95%] -translate-x-1/2 items-center justify-center gap-2 border border-ink/15 bg-white/95 p-2 shadow-sm backdrop-blur-sm md:bottom-16">
          <div role="group" aria-label={`${PIECE_TITLE[effectiveView]} styles`} className="no-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto">
            {activePieceOptions.map((opt) => {
              const isSel = styles[effectiveView] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSel}
                  title={`${opt.name} — ${opt.detail}`}
                  onClick={() => onSelectStyle?.(effectiveView, opt.id)}
                  className={`flex h-[78px] w-[70px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 border px-1 py-1 text-center transition-colors lg:w-[144px] lg:flex-row lg:gap-2 lg:px-2 lg:py-2 ${
                    isSel ? "border-ink bg-ink/[0.05]" : "border-ink/12 bg-white hover:border-ink/45"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={opt.image}
                    alt=""
                    loading="lazy"
                    className="h-10 w-8 shrink-0 bg-[#f7f7f7] object-contain lg:h-[60px] lg:w-12"
                  />
                  <span className="flex h-6 min-w-0 w-full items-center justify-center break-words text-[10px] font-medium leading-3 text-ink lg:h-auto lg:w-[70px] lg:text-xs lg:leading-4">{opt.name}</span>
                </button>
              );
            })}
          </div>

          {onTogglePiece && (
            <button
              type="button"
              aria-pressed={pieces[effectiveView]}
              onClick={() => onTogglePiece(effectiveView)}
              title={`${pieces[effectiveView] ? "Remove" : "Include"} ${PIECE_TITLE[effectiveView].toLowerCase()} in suit`}
              className={`flex h-11 w-24 shrink-0 cursor-pointer items-center justify-center border px-2 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors lg:w-[116px] lg:text-xs ${
                pieces[effectiveView]
                  ? "border-ink bg-ink text-ivory hover:bg-transparent hover:text-ink"
                  : "border-ink/35 bg-white text-ink hover:border-ink hover:bg-ink hover:text-ivory"
              }`}
            >
              {pieces[effectiveView] ? "✓ In suit" : "+ Include"}
            </button>
          )}
        </div>
      )}

      {/* Bottom-left editorial caption & CC BY 2.0 sample photo attribution */}
      <div
        className={`absolute bottom-2.5 left-3 z-10 md:bottom-6 md:left-6 ${
          effectiveView === "ensemble" ? "hidden" : "hidden lg:block lg:max-w-[26%]"
        }`}
        aria-live="polite"
      >
        <p className="pointer-events-none label-micro text-slate">
          {fabric.category} · {effectiveView === "ensemble" ? "Ensemble" : focusedTemplate.name}
        </p>
        <p className="pointer-events-none mt-0.5 truncate text-[14px] font-medium text-ink md:mt-1 md:text-[16px]">
          {fabric.name}
        </p>
        <p className="pointer-events-none mt-0.5 hidden truncate text-sm text-slate xl:block">
          {PIECE_TITLE[focusedTemplate.piece]} · {focusedTemplate.detail}
        </p>
        {effectiveView === "design" && focusedTemplate.sampleAttribution && (
          <p className="mt-1 hidden text-xs text-slate xl:block">
            Sample:{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Man%27s_suit_jacket.jpg"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-ink"
            >
              R. Sheie
            </a>{" "}
            (
            <a
              href="https://creativecommons.org/licenses/by/2.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-ink"
            >
              CC BY 2.0
            </a>
            )
          </p>
        )}
      </div>
    </div>
  );
}

