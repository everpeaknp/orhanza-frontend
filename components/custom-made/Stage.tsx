"use client";

import { Brush, Eraser, PenTool, Redo2, Undo2, WandSparkles } from "lucide-react";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Fabric, Gender, PieceKey, Pieces, PieceChoices, PieceFabrics } from "@/lib/custom-made";
import {
  garmentsFor,
  getGarment,
  PIECE_ORDER,
  PIECE_TITLE,
  type GarmentRegion,
  type GarmentTemplate,
  type RegionKind,
  type Styles,
  type TailoringDetails,
} from "@/lib/garments";
import { GarmentCanvas, type GarmentCanvasHandle } from "./GarmentCanvas";
import { GarmentThumbnail } from "./GarmentThumbnail";
import { GhostModel } from "./GhostModel";
import type { DraftDesign, EditorTool, SilhouetteInfo } from "./StudioEditorCanvas";

const StudioEditorCanvas = dynamic(
  () => import("./StudioEditorCanvas").then((module) => module.StudioEditorCanvas),
  { loading: () => <div aria-hidden className="h-full w-full bg-white" /> }
);

export type StageView = "ensemble" | "ghost" | PieceKey | "design";

/** Display order matching user request: Jacket -> Waistcoat -> Trousers */
const ICON_PIECE_ORDER: PieceKey[] = ["jacket", "waistcoat", "trousers", "shirt"];

const SOFT = [0.22, 1, 0.36, 1] as const;

export function Stage({
  gender,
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
  reduce,
  savedDesigns,
  standaloneDesign,
  cataloguePreview = false,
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
  onStartOutline,
  canRedo,
  onRedoStroke,
}: {
  gender: Gender;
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
  reduce: boolean;
  savedDesigns: GarmentTemplate[];
  standaloneDesign: GarmentTemplate;
  cataloguePreview?: boolean;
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
  onStartOutline?: () => void;
  canRedo?: boolean;
  onRedoStroke?: () => void;
}) {
  const [zoom, setZoom] = useState(false);
  const [original, setOriginal] = useState(false);
  const [compare, setCompare] = useState(false);
  const [autoSelectTrigger, setAutoSelectTrigger] = useState(0);
  const [detectedSilhouette, setDetectedSilhouette] = useState<SilhouetteInfo | null>(null);
  const [analysisState, setAnalysisState] = useState<"idle" | "analyzing" | "ready" | "error">("idle");
  const primaryRef = useRef<GarmentCanvasHandle>(null);
  const selectedStyle = useRef<HTMLButtonElement>(null);

  const activePieces = PIECE_ORDER.filter((k) => pieces[k]);
  const effectiveView: StageView = view;

  useEffect(() => {
    setZoom(false);
    setCompare(false);
  }, [effectiveView, standaloneDesign.id, editing]);

  useEffect(() => {
    setOriginal(false);
  }, [effectiveView, standaloneDesign.id, editing, fabric.slug, details.buttonFinish, gender]);

  const focusedTemplate = effectiveView === "design"
    ? standaloneDesign
    : getGarment(currentPiece, styles[currentPiece], savedDesigns);

  useEffect(() => {
    const item = selectedStyle.current;
    const rail = item?.parentElement;
    if (!item || !rail) return;
    const observer = new ResizeObserver(() => {
      if (rail.scrollWidth <= rail.clientWidth) return;
      const offset = item.getBoundingClientRect().left - rail.getBoundingClientRect().left;
      if (offset < 0 || offset + item.offsetWidth > rail.clientWidth) {
        rail.scrollLeft += offset - (rail.clientWidth - item.offsetWidth) / 2;
      }
    });
    observer.observe(rail);
    observer.observe(item);
    return () => observer.disconnect();
  }, [effectiveView, focusedTemplate.id, savedDesigns, editing]);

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


    const area = selectedRegion?.name || kindWord;
    const locked = saving || brushActive || drawingOutline;
    const smartReady = detectedSilhouette?.hasContours;
    const hint = drawingOutline
      ? `Place points around the area, then close the outline (${outlinePoints.length} points).`
      : tool === "outline" ? "Start a new outline or drag the corners of an existing one."
      : tool === "erase" ? selectedRegion ? `Erase only where you brush in “${area}”.` : "Select a marked area to erase."
      : tool === "smart-erase" ? "Brush inside a marked area to remove matching fabric."
      : tool === "smart-paint" ? `Brush inside “${area}” to extend the selection to matching edges.`
      : `Paint “${area}” exactly where you brush.`;
    const action = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 px-2 text-sm font-medium hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-35";
    const tools = [
      { id: "paint", label: "Manual paint", icon: Brush, key: "B" },
      { id: "erase", label: "Manual erase", icon: Eraser, key: "E" },
      { id: "outline", label: "Outline", icon: PenTool, key: "" },
    ] as const;

    return (
      <div className="relative flex h-full min-w-0 flex-col overflow-hidden border-b border-ink/10 bg-[#f5f5f4] select-none md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 border-b border-ink/10 bg-white px-3 py-2 md:px-5">
          <h2 className="truncate text-sm font-medium">{draft.name || "New design"}</h2>
          {photoReady && (
            <div className="flex shrink-0 items-center gap-1">
              {draft.silhouette && livePreview && (
                <button type="button" className={`${action} aria-pressed:underline underline-offset-4`}
                  aria-pressed={compare} onClick={() => setCompare(value => !value)}>Compare</button>
              )}
              {!livePreview && <>
                <button type="button" aria-label="Undo" title="Undo (Ctrl/⌘ Z)" className={action} disabled={!historyCount || locked} onClick={onUndoStroke}>
                  <Undo2 size={16} /><span className="hidden lg:inline">Undo</span>
                </button>
                <button type="button" aria-label="Redo" title="Redo (Ctrl/⌘ Shift Z)" className={action} disabled={!canRedo || locked} onClick={onRedoStroke}>
                  <Redo2 size={16} /><span className="hidden lg:inline">Redo</span>
                </button>
              </>}
              <button type="button" disabled={locked} aria-pressed={livePreview} onClick={onToggleLivePreview}
                className="min-h-10 cursor-pointer border border-ink/25 px-3 text-sm font-medium hover:border-ink disabled:opacity-40">
                {draft.silhouette ? (livePreview ? "Edit fabric areas" : "Silhouette") : (livePreview ? "Return to editor" : "Preview")}
              </button>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 px-3 py-2 md:px-6 md:py-4">
          <StudioEditorCanvas
            gender={gender}
            compare={compare}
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

        {photoReady && !livePreview && (
          <div className="border-t border-ink/10 bg-white px-3 py-3 md:px-5">
            <div role="group" aria-label="Selection tool" className="mx-auto flex max-w-lg gap-1">
              {tools.map(({ id, label, icon: Icon, key }) => (
                <button key={id} type="button" aria-pressed={tool === id}
                  title={key ? `${label} (${key})` : label}
                  disabled={locked || (id === "erase" && !draft.regions.length)}
                  onClick={() => onToolChange?.(id)}
                  className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 border border-ink/15 text-xs font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm">
                  <Icon size={16} className="hidden min-[380px]:block" />{label}
                </button>
              ))}
            </div>
            {tool !== "outline" ? (
              <label className="mx-auto mt-2 flex min-h-9 max-w-lg items-center gap-3 text-sm">
                Brush size
                <input aria-label="Brush size" type="range" min={1} max={160} value={brushSize}
                  disabled={locked} onChange={(e) => onBrushSizeChange?.(Number(e.target.value))}
                  className="h-8 min-w-0 flex-1 cursor-pointer accent-ink" />
                <span className="w-7 text-right tabular-nums">{brushSize}</span>
              </label>
            ) : (
              <div className="mt-1 flex items-center justify-center gap-1">
                {drawingOutline ? <>
                  <button type="button" disabled={outlinePoints.length < 3} onClick={onFinishOutline} className={action}>Finish outline</button>
                  <button type="button" disabled={!outlinePoints.length} onClick={onUndoOutlinePoint} className={action}>Undo point</button>
                  <button type="button" onClick={onCancelOutline} className={action}>Cancel</button>
                </> : <button type="button" onClick={onStartOutline} className={action}>Start outline</button>}
              </div>
            )}
            {tool !== "outline" && (
              <div role="group" aria-label="Automatic selection" className="flex flex-wrap items-center justify-center gap-x-3 text-xs sm:gap-x-5 sm:text-sm">
                <button type="button" disabled={locked || regionKind !== "fabric" || !smartReady || detectedSilhouette?.complexBackground}
                  onClick={() => { onToolChange?.("paint"); setAutoSelectTrigger(n => n + 1); }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1 font-medium hover:underline disabled:cursor-not-allowed disabled:opacity-40">
                  <WandSparkles size={15} /> Select garment
                </button>
                {(["smart-paint", "smart-erase"] as const).map(id => (
                  <button key={id} type="button" aria-pressed={tool === id}
                    disabled={locked || !smartReady || (id === "smart-paint" ? regionKind === "exclude" : !draft.regions.length)}
                    onClick={() => onToolChange?.(id)}
                    className="min-h-10 cursor-pointer text-slate underline-offset-4 hover:text-ink aria-pressed:font-medium aria-pressed:text-ink aria-pressed:underline disabled:cursor-not-allowed disabled:opacity-40">
                    {id === "smart-paint" ? "Smart paint" : "Smart erase"}
                  </button>
                ))}
              </div>
            )}
            <p role="status" className="mx-auto max-w-lg text-center text-xs leading-5 text-slate">
              {hint} {analysisState === "analyzing" ? "Detecting edges…" : analysisState === "error" || !smartReady ? "Smart tools unavailable." : ""}
            </p>
          </div>
        )}
      </div>
    );
  }

  const activePieceOptions =
    effectiveView !== "ensemble" && effectiveView !== "ghost" && effectiveView !== "design"
      ? garmentsFor(effectiveView, savedDesigns)
      : [];

  // ── CUSTOMER PREVIEW STAGE ──
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden border-b border-ink/10 bg-[#F4F4F4] select-none md:border-b-0 md:border-r">
      {/* Keep garment tabs and preview tools in separate rows until the stage has room for both. */}
      <div className="pointer-events-none relative z-20 mx-3 mt-2.5 flex flex-col items-stretch gap-1.5 md:mx-6 md:mt-5 md:gap-3 lg:flex-row lg:items-start lg:justify-between">
        {cataloguePreview ? (
          <h3 className="min-w-0 truncate text-base font-medium md:py-1">{focusedTemplate.name}</h3>
        ) : <div
          role="tablist"
          aria-label="Select garment view"
          className="no-scrollbar pointer-events-auto flex w-full max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto border border-ink/12 bg-white/90 p-0.5 backdrop-blur-sm [&>button]:shrink-0 max-sm:[&>button]:px-1 max-sm:[&>button]:tracking-normal lg:w-auto lg:flex-wrap lg:overflow-visible"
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
                {!pieces[k] && <span className="ml-1 hidden opacity-45 sm:inline">·</span>}
              </button>
            );
          })}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveView === "ghost"}
            onClick={() => onView("ghost")}
            className={pillClass(effectiveView === "ghost")}
          >
            Ghost model
          </button>
        </div>}

        {/* Top-right: Suit Studio inspection tools (View original photo, Zoom details, Download preview) */}
        <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-0.5 border border-ink/12 bg-white/90 p-0.5 backdrop-blur-sm lg:ml-0">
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
              effectiveView === "ghost" ? "orhanza-outfit.png" : `orhanza-${focusedTemplate.id}-${fabric.slug}.png`
            )
          }
          className={pillClass(false)}
          title={effectiveView === "ghost" ? "Download outfit as PNG" : `Download ${focusedTemplate.name} as PNG`}
          disabled={(effectiveView === "ensemble" || effectiveView === "ghost") && !activePieces.length}
        >
          PNG ↓
        </button>
        </div>
      </div>

      {/* Center Canvas Stage */}
      <div
        className={`flex min-h-0 flex-1 items-center justify-center px-3 pt-2 md:px-6 md:pt-4 ${
          effectiveView === "ensemble" || effectiveView === "ghost" || effectiveView === "design" ? "pb-3 md:pb-20" : "pb-28 md:pb-44"
        }`}
      >
        {effectiveView === "ghost" ? (
          <GhostModel
            ref={primaryRef}
            gender={gender}
            pieces={pieces}
            styles={styles}
            savedDesigns={savedDesigns}
            choices={choices}
            fabrics={pieceFabrics}
            currentPiece={currentPiece}
            onTarget={onTarget}
            zoom={zoom}
            original={original}
          />
        ) : effectiveView === "ensemble" ? (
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
                      gender={gender}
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
              gender={gender}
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

      {effectiveView !== "ensemble" && effectiveView !== "ghost" && effectiveView !== "design" && (
        <div data-style-selector className="absolute bottom-2.5 left-1/2 z-20 flex w-max max-w-[95%] -translate-x-1/2 items-center justify-center gap-2 border border-ink/15 bg-white/95 p-2 shadow-sm backdrop-blur-sm md:bottom-16">
          <div role="group" aria-label={`${PIECE_TITLE[effectiveView]} styles`} className="no-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto">
            {activePieceOptions.map((opt) => {
              const isSel = styles[effectiveView] === opt.id;
              return (
                <button
                  key={opt.id}
                  ref={isSel ? selectedStyle : undefined}
                  type="button"
                  aria-pressed={isSel}
                  title={`${opt.name} — ${opt.detail}`}
                  onClick={() => onSelectStyle?.(effectiveView, opt.id)}
                  className={`flex h-[78px] w-[70px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 border px-1 py-1 text-center transition-colors lg:w-[144px] lg:flex-row lg:gap-2 lg:px-2 lg:py-2 ${
                    isSel ? "border-ink bg-ink/[0.05]" : "border-ink/12 bg-white hover:border-ink/45"
                  }`}
                >
                  <GarmentThumbnail
                    template={opt}
                    gender={gender}
                    alt=""
                    className="h-10 w-8 shrink-0 bg-[#f7f7f7] object-contain lg:h-[60px] lg:w-12"
                  />
                  <span className="line-clamp-2 min-w-0 w-full break-words text-[10px] font-medium leading-3 text-ink lg:line-clamp-3 lg:w-[70px] lg:text-xs lg:leading-4">{opt.name}</span>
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
        className={`absolute bottom-3 left-3 z-10 md:left-6 ${
          effectiveView === "ensemble" || effectiveView === "ghost" ? "hidden" : "hidden lg:block lg:max-w-[26%]"
        }`}
        aria-live="polite"
      >
        <p className="pointer-events-none label-micro truncate text-slate">
          {fabric.category} · {effectiveView === "ensemble" ? "Ensemble" : focusedTemplate.name}
        </p>
        <p className="pointer-events-none mt-0.5 truncate text-[14px] font-medium text-ink md:mt-1 md:text-[16px]">
          {fabric.name}
        </p>
        {effectiveView === "design" && <p className="pointer-events-none mt-0.5 hidden truncate text-sm text-slate xl:block">
          {PIECE_TITLE[focusedTemplate.piece]} · {focusedTemplate.detail}
        </p>}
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

