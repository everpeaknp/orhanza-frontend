"use client";

/**
 * Suit Studio Store Owner CMS (`#cms-panel` ported from `Suit_Studio_Source/suit-studio/public/index.html` + `studio.js`).
 *
 * Includes:
 *  - Sub-tab 1: `Design templates` — library of built-in & saved templates + full template editor
 *    (name, piece slot, upload garment photograph / use sample template, region kind picker, area name,
 *    outline/separate-area actions, interactive region list, per-region fabric angle, remove/undo region,
 *    auto-calibrate shading, original fabric brightness slider, protect light background toggle, and persistent save).
 *  - Sub-tab 2: `Fabrics` — library of saved swatches + reusable fabric swatch uploader with immediate live preview,
 *    pattern size, pattern angle, and persistent save across all designs.
 */
import Lenis from "lenis";
import { cancelFrame, frame } from "motion";
import { useEffect, useRef } from "react";
import type { Fabric, PieceKey } from "@/lib/custom-made";
import {
  GARMENTS,
  PIECE_TITLE,
  REGION_COLOURS,
  SUIT_STUDIO_SAMPLE,
  type GarmentTemplate,
  type RegionKind,
  type TailoringDetails,
} from "@/lib/garments";
import type { DraftDesign, EditorTool } from "./StudioEditorCanvas";

export type CmsSection = "designs" | "fabrics";

export type UploadedFabricDraft = {
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  category: string;
  priceNpr: number;
};

export function StoreOwnerCms({
  section,
  onSectionChange,
  editing,
  draft,
  dirty,
  saving,
  photoReady,
  brushActive,
  tool,
  drawingOutline,
  historyCount,
  regionKind,
  regionNameInput,
  selectedRegionId,
  designError,
  savedDesigns,
  activeTemplateId,
  onAddDesign,
  onEditDesign,
  onPreviewDesign,
  onDeleteDesign,
  onBackToDesigns,
  onChangeDraft,
  onUploadDesignPhoto,
  onUseSampleTemplate,
  onRegionKindChange,
  onRegionNameInputChange,
  onStartOutline,
  onStartSeparateArea,
  onSelectRegion,
  onChangeSelectedRegionAngle,
  onRemoveSelectedRegion,
  onUndoRegion,
  onAutoCalibrate,
  onSaveDesign,
  designFileInputRef,
  savedFabrics,
  uploadedFabricDraft,
  fabricError,
  details,
  onChangeDetails,
  onChooseFabricFile,
  onChangeUploadedFabricDraft,
  onPreviewSavedFabric,
  onDeleteSavedFabric,
  onSaveFabric,
}: {
  section: CmsSection;
  onSectionChange: (s: CmsSection) => void;
  editing: boolean;
  draft: DraftDesign | null;
  dirty: boolean;
  saving: boolean;
  photoReady: boolean;
  brushActive: boolean;
  tool: EditorTool;
  drawingOutline: boolean;
  historyCount: number;
  regionKind: RegionKind;
  regionNameInput: string;
  selectedRegionId: string | null;
  designError: string;
  savedDesigns: GarmentTemplate[];
  activeTemplateId: string;
  onAddDesign: () => void;
  onEditDesign: (template: GarmentTemplate) => void;
  onPreviewDesign: (template: GarmentTemplate) => void;
  onDeleteDesign: (template: GarmentTemplate) => void;
  onBackToDesigns: () => void;
  onChangeDraft: (patch: Partial<DraftDesign>) => void;
  onUploadDesignPhoto: (file: File) => void;
  onUseSampleTemplate: () => void;
  onRegionKindChange: (kind: RegionKind) => void;
  onRegionNameInputChange: (val: string) => void;
  onStartOutline: () => void;
  onStartSeparateArea: () => void;
  onSelectRegion: (id: string) => void;
  onChangeSelectedRegionAngle: (angle: number) => void;
  onRemoveSelectedRegion: () => void;
  onUndoRegion: () => void;
  onAutoCalibrate: () => void;
  onSaveDesign: (e: React.FormEvent) => void;
  designFileInputRef: React.RefObject<HTMLInputElement | null>;
  savedFabrics: Fabric[];
  uploadedFabricDraft: UploadedFabricDraft | null;
  fabricError: string;
  details: TailoringDetails;
  onChangeDetails: (patch: Partial<TailoringDetails>) => void;
  onChooseFabricFile: (file: File) => void;
  onChangeUploadedFabricDraft: (patch: Partial<UploadedFabricDraft>) => void;
  onPreviewSavedFabric: (fabric: Fabric) => void;
  onDeleteSavedFabric: (fabric: Fabric) => void;
  onSaveFabric: (e: React.FormEvent) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const fabricFileRef = useRef<HTMLInputElement>(null);

  // Scoped Lenis smooth scroll on desktop
  useEffect(() => {
    const wrapper = scroller.current;
    const content = inner.current;
    if (!wrapper || !content) return;
    const desk = window.matchMedia("(min-width: 768px)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let update: ((d: { timestamp: number }) => void) | null = null;
    const stop = () => {
      if (update) cancelFrame(update);
      update = null;
      lenis?.destroy();
      lenis = null;
    };
    const sync = () => {
      stop();
      if (desk.matches) wrapper.setAttribute("data-lenis-prevent", "");
      else wrapper.removeAttribute("data-lenis-prevent");
      if (!desk.matches || calm.matches) return;
      const l = new Lenis({ wrapper, content, lerp: 0.07, wheelMultiplier: 0.85, smoothWheel: true });
      lenis = l;
      update = (d) => l.raf(d.timestamp);
      frame.update(update, true);
    };
    sync();
    desk.addEventListener("change", sync);
    calm.addEventListener("change", sync);
    return () => {
      desk.removeEventListener("change", sync);
      calm.removeEventListener("change", sync);
      stop();
    };
  }, []);

  const selectedRegion = draft?.regions.find((r) => r.id === selectedRegionId) ?? null;
  const label = "text-[10px] font-medium uppercase tracking-[0.24em] text-slate";

  return (
    <div ref={scroller} className="relative bg-white text-ink md:h-full md:overflow-y-auto md:overscroll-contain">
      <div ref={inner} className="px-4 pb-24 pt-5 md:px-5 md:pb-12 md:pt-6">
        <p className={label}>Your Store Workspace</p>
        <h2 className="mt-1.5 text-[22px] font-light leading-tight tracking-[-0.02em] md:text-[24px]">
          Build your catalogue.
        </h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-slate">
          Prepare a photographed garment design once. Reuse the same saved fabric catalogue across all your designs.
        </p>

        {/* Sub-tabs: Design templates | Fabrics */}
        <nav aria-label="Manage catalogue" className="mt-6 grid grid-cols-2 border border-ink/15 bg-ink/[0.03] p-1">
          <button
            type="button"
            aria-pressed={section === "designs"}
            onClick={() => onSectionChange("designs")}
            className={`cursor-pointer py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
              section === "designs" ? "bg-ink text-ivory" : "text-slate hover:text-ink"
            }`}
          >
            Design templates ({1 + savedDesigns.length})
          </button>
          <button
            type="button"
            aria-pressed={section === "fabrics"}
            onClick={() => onSectionChange("fabrics")}
            className={`cursor-pointer py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
              section === "fabrics" ? "bg-ink text-ivory" : "text-slate hover:text-ink"
            }`}
          >
            Fabrics ({savedFabrics.length})
          </button>
        </nav>

        {/* ── SUB-TAB 1: DESIGN TEMPLATES LIBRARY ── */}
        {section === "designs" && !editing && (
          <div className="cm-fade mt-7">
            <div className="flex items-center justify-between gap-4">
              <h3 className={label}>Design Templates</h3>
              <button
                type="button"
                onClick={onAddDesign}
                className="cursor-pointer bg-ink px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-gold hover:text-ink"
              >
                + Add design
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {/* Built-in Suit Studio Sample + Saved CMS Designs */}
              {[SUIT_STUDIO_SAMPLE, ...savedDesigns].map((tmpl) => {
                const isCurrent = activeTemplateId === tmpl.id;
                return (
                  <div
                    key={tmpl.id}
                    className={`flex items-center gap-3.5 border p-3 transition-colors ${
                      isCurrent ? "border-ink bg-ink/[0.02]" : "border-ink/15 bg-white"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={tmpl.image}
                      alt={tmpl.name}
                      className="h-16 w-14 shrink-0 border border-ink/10 bg-[#f6f6f6] object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink">{tmpl.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate">
                        {tmpl.builtin
                          ? "Included Suit Studio sample · ready to customise"
                          : `${tmpl.regions.length} region${tmpl.regions.length === 1 ? "" : "s"} · ${
                              tmpl.standalone ? "Standalone design" : `${PIECE_TITLE[tmpl.piece]} silhouette`
                            }`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditDesign(tmpl)}
                        className="cursor-pointer text-[11px] font-medium uppercase tracking-[0.14em] text-ink underline underline-offset-4 hover:text-gold"
                      >
                        {tmpl.builtin ? "Use as starting point" : "Edit template"}
                      </button>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onPreviewDesign(tmpl)}
                          className="cursor-pointer text-[11px] text-slate underline underline-offset-4 hover:text-ink"
                        >
                          Preview
                        </button>
                        {!tmpl.builtin && (
                          <button
                            type="button"
                            onClick={() => onDeleteDesign(tmpl)}
                            className="cursor-pointer text-[11px] text-[#a45142] underline underline-offset-4 hover:opacity-75"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 border border-ink/15 bg-ink/[0.02] p-4 text-[12px] leading-relaxed text-slate">
              <strong className="block font-medium text-ink">Each design starts with a real photograph.</strong>
              <p className="mt-1">
                Paint where fabric should appear, keep shirt or lining details excluded, calibrate shading, and save. You can edit templates here without changing application code.
              </p>
            </div>

            {/* Orhanza Studio Silhouettes available as starting points */}
            <details className="mt-6 border-t border-ink/12 pt-4">
              <summary className="cursor-pointer text-[11px] font-medium uppercase tracking-[0.18em] text-slate hover:text-ink">
                Orhanza built-in silhouettes ({GARMENTS.length} starting points)
              </summary>
              <div className="mt-3 space-y-2">
                {GARMENTS.map((g) => (
                  <div key={g.id} className="flex items-center gap-3 border border-ink/12 p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={g.image}
                      alt={g.name}
                      className="h-12 w-10 shrink-0 bg-[#f7f7f7] object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">
                        {PIECE_TITLE[g.piece]} — {g.name}
                      </p>
                      <p className="truncate text-[11px] text-slate">{g.detail}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onEditDesign(g)}
                        className="cursor-pointer text-[11px] text-ink underline underline-offset-4 hover:text-gold"
                      >
                        Customise copy
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewDesign(g)}
                        className="cursor-pointer text-[11px] text-slate underline underline-offset-4 hover:text-ink"
                      >
                        Preview
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}

        {/* ── SUB-TAB 1B: INTERACTIVE DESIGN TEMPLATE EDITOR FORM ── */}
        {section === "designs" && editing && draft && (
          <form onSubmit={onSaveDesign} noValidate className="cm-fade mt-6">
            <button
              type="button"
              onClick={onBackToDesigns}
              className="cursor-pointer text-[11px] font-medium uppercase tracking-[0.16em] text-slate underline underline-offset-4 hover:text-ink"
            >
              ← Back to designs
            </button>

            <div className="mt-4 flex items-baseline justify-between gap-4 border-b border-ink/12 pb-3">
              <h3 className="text-[18px] font-normal text-ink">
                {draft.id ? "Edit design template" : "New design template"}
              </h3>
              <span className="text-[11px] uppercase tracking-[0.14em] text-slate">
                {dirty ? "Unsaved changes" : draft.id ? "Saved template" : "Unsaved draft"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[1.4fr_1fr]">
              <label className="block">
                <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-slate">
                  Design name
                </span>
                <input
                  value={draft.name}
                  maxLength={90}
                  onChange={(e) => onChangeDraft({ name: e.target.value })}
                  placeholder="e.g. Double-breasted wedding jacket"
                  required
                  className="mt-1.5 h-10 w-full border border-ink/25 bg-white px-3 text-[13px] text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-slate">
                  Placement in Custom Made
                </span>
                <select
                  value={draft.piece}
                  onChange={(e) => onChangeDraft({ piece: e.target.value as PieceKey | "custom" })}
                  className="mt-1.5 h-10 w-full border border-ink/25 bg-white px-3 text-[13px] text-ink outline-none focus:border-ink"
                >
                  <option value="custom">Standalone design</option>
                  <option value="jacket">Jacket silhouette</option>
                  <option value="trousers">Trousers silhouette</option>
                  <option value="waistcoat">Waistcoat silhouette</option>
                </select>
              </label>
            </div>

            {/* Garment photograph upload area */}
            <div className="mt-5 border border-dashed border-ink/30 bg-ink/[0.02] p-4">
              <strong className="block text-[13px] font-medium text-ink">Garment photograph</strong>
              <p className="mt-1 text-[12px] leading-relaxed text-slate">
                Use a flat, evenly lit photo (JPG, PNG or WebP). A plain neutral fabric gives the best recolouring.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => designFileInputRef.current?.click()}
                  className="cursor-pointer border border-ink bg-white px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-ink hover:text-ivory disabled:opacity-45"
                >
                  Upload photo
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onUseSampleTemplate}
                  className="cursor-pointer text-[12px] text-ink underline underline-offset-4 hover:text-gold disabled:opacity-45"
                >
                  Use sample template
                </button>
              </div>
              <input
                ref={designFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadDesignPhoto(f);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </div>

            {/* Paint / Outline the fabric areas */}
            <div className="mt-6">
              <div className="flex items-baseline justify-between">
                <h4 className={label}>Paint the fabric areas</h4>
                <span className="text-[11px] text-slate">
                  {draft.regions.length} region{draft.regions.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-[12px] text-slate">
                  What to paint
                  <select
                    aria-label="What to paint"
                    value={regionKind}
                    disabled={drawingOutline || brushActive}
                    onChange={(e) => onRegionKindChange(e.target.value as RegionKind)}
                    className="mt-1 block h-10 w-full border border-ink/25 bg-white px-3 text-[13px] text-ink outline-none focus:border-ink"
                  >
                    <option value="fabric">Main fabric</option>
                    <option value="lapel">Lapel fabric</option>
                    <option value="exclude">Exclude / keep original</option>
                    <option value="button">Button</option>
                  </select>
                </label>

                <label className="block text-[12px] text-slate">
                  Area name (optional)
                  <input
                    value={regionNameInput}
                    maxLength={60}
                    onChange={(e) => onRegionNameInputChange(e.target.value)}
                    placeholder="e.g. Left sleeve"
                    className="mt-1 block h-10 w-full border border-ink/25 bg-white px-3 text-[13px] text-ink outline-none focus:border-ink"
                  />
                </label>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                {tool === "outline" ? (
                  <button
                    type="button"
                    disabled={!photoReady || drawingOutline || saving}
                    onClick={onStartOutline}
                    className="w-full cursor-pointer border border-ink bg-white py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-ink hover:text-ivory disabled:opacity-45"
                  >
                    Start an outline
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!photoReady || brushActive || saving}
                    onClick={onStartSeparateArea}
                    className="cursor-pointer text-[12px] text-ink underline underline-offset-4 hover:text-gold disabled:opacity-45"
                  >
                    + Start a separate area
                  </button>
                )}
              </div>

              <p className="mt-2.5 text-[12px] leading-relaxed text-slate">
                {tool === "outline"
                  ? "Click around an area on the stage, then click Finish region (or press Enter). Select a completed outlined area to drag its corner points."
                  : "Brush over the fabric on the photograph. Use Erase to tidy the selected area, choose Exclude / keep original to protect shirt or background details, then Preview fabric and save."}
              </p>

              {/* Region list */}
              {draft.regions.length > 0 && (
                <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto border border-ink/12 p-2">
                  {draft.regions.map((r) => {
                    const isSel = r.id === selectedRegionId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onSelectRegion(r.id)}
                        className={`flex w-full cursor-pointer items-center gap-2.5 border px-3 py-2 text-left text-[12px] transition-colors ${
                          isSel
                            ? "border-ink bg-ink/[0.05] font-medium text-ink"
                            : "border-ink/12 bg-white text-ink/80 hover:border-ink/35"
                        }`}
                      >
                        <span
                          aria-hidden
                          className="h-2.5 w-2.5 shrink-0"
                          style={{ backgroundColor: REGION_COLOURS[r.kind] }}
                        />
                        <span className="truncate">{r.name}</span>
                        <small className="ml-auto shrink-0 text-[10px] uppercase tracking-[0.12em] text-slate">
                          {r.kind === "exclude" ? "Keep original" : r.kind}
                        </small>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Selected region controls */}
              {(selectedRegion || historyCount > 0) && (
                <div className="mt-3 border border-ink/12 bg-ink/[0.015] p-3">
                  {selectedRegion && (
                    <label className="block text-[12px] text-slate">
                      <span className="flex items-center justify-between">
                        <span>Selected region’s fabric angle</span>
                        <strong className="font-medium text-ink">{selectedRegion.rotation || 0}°</strong>
                      </span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        value={selectedRegion.rotation || 0}
                        onChange={(e) => onChangeSelectedRegionAngle(Number(e.target.value))}
                        className="mt-1.5 block w-full accent-[#1B1B1D]"
                      />
                    </label>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      disabled={!selectedRegion}
                      onClick={onRemoveSelectedRegion}
                      className="cursor-pointer text-[12px] text-[#a45142] underline underline-offset-4 hover:opacity-75 disabled:opacity-40"
                    >
                      Remove selected region
                    </button>
                    <button
                      type="button"
                      disabled={historyCount === 0}
                      onClick={onUndoRegion}
                      className="cursor-pointer text-[12px] text-ink underline underline-offset-4 hover:text-gold disabled:opacity-40"
                    >
                      Undo last region change
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Photograph shading calibration */}
            <div className="mt-6 border-t border-ink/12 pt-5">
              <div className="flex items-baseline justify-between">
                <h4 className={label}>Photograph shading</h4>
                <button
                  type="button"
                  disabled={!photoReady}
                  onClick={onAutoCalibrate}
                  className="cursor-pointer text-[11px] font-medium uppercase tracking-[0.14em] text-ink underline underline-offset-4 hover:text-gold disabled:opacity-40"
                >
                  Auto calibrate
                </button>
              </div>

              <label className="mt-3 block text-[12px] text-slate">
                <span className="flex items-center justify-between">
                  <span>Original fabric brightness</span>
                  <output className="font-medium text-ink">{draft.baseLuminance}</output>
                </span>
                <input
                  type="range"
                  min={30}
                  max={250}
                  value={draft.baseLuminance}
                  onChange={(e) => onChangeDraft({ baseLuminance: Number(e.target.value) })}
                  className="mt-1.5 block w-full accent-[#1B1B1D]"
                />
              </label>

              <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 text-[12px] text-ink">
                <input
                  type="checkbox"
                  checked={draft.protectWhite}
                  onChange={(e) => onChangeDraft({ protectWhite: e.target.checked })}
                  className="mt-0.5 accent-[#1B1B1D]"
                />
                <span>Keep very light background pixels unchanged</span>
              </label>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate">
                Leave this off for white garments. Use excluded regions to protect the shirt and background precisely.
              </p>
            </div>

            {designError && (
              <div role="alert" className="mt-4 border border-[#ad4a38]/30 bg-[#fff5f3] px-3.5 py-2.5 text-[12px] text-[#ad4a38]">
                {designError}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="mt-5 h-11 w-full cursor-pointer bg-ink text-[11px] font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-gold hover:text-ink disabled:opacity-50"
            >
              {saving ? "Saving template…" : "Save design template"}
            </button>
            <p className="mt-2.5 text-center text-[11px] text-slate">
              Saved designs and fabrics persist in your catalogue and become immediately selectable in Customer preview.
            </p>
          </form>
        )}

        {/* ── SUB-TAB 2: FABRICS CATALOGUE & UPLOADER ── */}
        {section === "fabrics" && (
          <div className="cm-fade mt-7">
            <div className="flex items-baseline justify-between">
              <h3 className={label}>Saved Fabrics</h3>
              <span className="text-[11px] text-slate">{savedFabrics.length} saved</span>
            </div>

            <div className="mt-3 space-y-2.5">
              {savedFabrics.length === 0 ? (
                <p className="border border-ink/12 bg-ink/[0.015] p-4 text-[12px] leading-relaxed text-slate">
                  Your uploaded fabric swatches will appear here and remain reusable across every design template and Orhanza suit piece.
                </p>
              ) : (
                savedFabrics.map((f) => (
                  <div key={f.slug} className="flex items-center gap-3.5 border border-ink/15 bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={f.thumb}
                      alt={f.name}
                      className="h-14 w-14 shrink-0 border border-ink/10 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink">{f.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate">
                        Reusable across all designs · Repeat {f.repeat ?? 28} · {f.rotation ?? 0}°
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPreviewSavedFabric(f)}
                        className="cursor-pointer text-[11px] font-medium uppercase tracking-[0.14em] text-ink underline underline-offset-4 hover:text-gold"
                      >
                        Preview fabric
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedFabric(f)}
                        className="cursor-pointer text-[11px] text-[#a45142] underline underline-offset-4 hover:opacity-75"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={onSaveFabric} noValidate className="mt-8 border-t border-ink/12 pt-6">
              <h3 className={label}>Add a Fabric</h3>

              <div className="mt-3 border border-dashed border-ink/30 bg-ink/[0.02] p-4">
                <strong className="block text-[13px] font-medium text-ink">One swatch for all designs</strong>
                <p className="mt-1 text-[12px] text-slate">
                  Upload a cropped, evenly lit swatch image (JPG, PNG or WebP) that repeats cleanly.
                </p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => fabricFileRef.current?.click()}
                  className="mt-3 cursor-pointer border border-ink bg-white px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-ink hover:text-ivory disabled:opacity-45"
                >
                  Choose fabric image
                </button>
                <input
                  ref={fabricFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onChooseFabricFile(f);
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
                {uploadedFabricDraft && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={uploadedFabricDraft.imageUrl}
                    alt="New fabric swatch"
                    className="mt-3.5 h-20 w-20 border border-ink/15 object-cover"
                  />
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[1.4fr_1fr]">
                <label className="block">
                  <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-slate">
                    Fabric name
                  </span>
                  <input
                    value={uploadedFabricDraft?.name ?? ""}
                    maxLength={90}
                    onChange={(e) => onChangeUploadedFabricDraft({ name: e.target.value })}
                    placeholder="e.g. Forest green wool"
                    className="mt-1.5 h-10 w-full border border-ink/25 bg-white px-3 text-[13px] text-ink outline-none focus:border-ink"
                  />
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-slate">
                    Cloth reference (NPR)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={uploadedFabricDraft?.priceNpr ?? 38000}
                    onChange={(e) => onChangeUploadedFabricDraft({ priceNpr: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1.5 h-10 w-full border border-ink/25 bg-white px-3 text-[13px] text-ink outline-none focus:border-ink"
                  />
                </label>
              </div>

              <div className="mt-4 space-y-3.5">
                <label className="block text-[12px] text-slate">
                  <span className="flex items-center justify-between">
                    <span>Pattern size</span>
                    <strong className="font-medium text-ink">{details.repeatValue}</strong>
                  </span>
                  <input
                    type="range"
                    min={8}
                    max={100}
                    value={details.repeatValue}
                    onChange={(e) => onChangeDetails({ repeatValue: Number(e.target.value) })}
                    className="mt-1.5 block w-full accent-[#1B1B1D]"
                  />
                </label>

                <label className="block text-[12px] text-slate">
                  <span className="flex items-center justify-between">
                    <span>Pattern angle</span>
                    <strong className="font-medium text-ink">{details.patternAngle}°</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={5}
                    value={Math.max(0, details.patternAngle)}
                    onChange={(e) => onChangeDetails({ patternAngle: Number(e.target.value) })}
                    className="mt-1.5 block w-full accent-[#1B1B1D]"
                  />
                </label>
              </div>

              <p className="mt-3 text-[12px] leading-relaxed text-slate">
                The selected design on the stage previews your uploaded swatch immediately. Save to make it available across your entire catalogue.
              </p>

              {fabricError && (
                <div role="alert" className="mt-3 border border-[#ad4a38]/30 bg-[#fff5f3] px-3.5 py-2.5 text-[12px] text-[#ad4a38]">
                  {fabricError}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="mt-4 h-11 w-full cursor-pointer bg-ink text-[11px] font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-gold hover:text-ink disabled:opacity-50"
              >
                {saving ? "Saving fabric…" : "Save fabric"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
