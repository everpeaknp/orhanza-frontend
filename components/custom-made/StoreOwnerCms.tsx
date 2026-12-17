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
import { useEffect, useRef } from "react";
import { DesignLibrary } from "./DesignLibrary";
import { ProductTemplates, SilhouetteControls } from "./ProductTemplates";
import type { Fabric, Gender, PieceKey } from "@/lib/custom-made";
import {
  REGION_COLOURS,
  PIECE_TITLE,
  type GarmentTemplate,
  type RegionKind,
  type TailoringDetails,
} from "@/lib/garments";
import type { DraftDesign } from "./StudioEditorCanvas";

export type CmsSection = "designs" | "templates" | "fabrics";

export type UploadedFabricDraft = {
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  category: string;
  priceNpr: number;
};

export function StoreOwnerCms({
  gender,
  onGender,
  section,
  onSectionChange,
  editing,
  draft,
  dirty,
  saving,
  photoReady,
  brushActive,
  drawingOutline,
  regionKind,
  regionNameInput,
  selectedRegionId,
  designError,
  uploadingPhoto,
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
  onStartSeparateArea,
  onSelectRegion,
  onChangeSelectedRegionAngle,
  onRemoveSelectedRegion,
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
  currentFabric,
  onChangeColour,
  livePreview,
  onToggleLivePreview,
}: {
  gender: Gender;
  onGender: (gender: Gender) => void;
  section: CmsSection;
  onSectionChange: (s: CmsSection) => void;
  editing: boolean;
  draft: DraftDesign | null;
  dirty: boolean;
  saving: boolean;
  photoReady: boolean;
  brushActive: boolean;
  drawingOutline: boolean;
  regionKind: RegionKind;
  regionNameInput: string;
  selectedRegionId: string | null;
  designError: string;
  uploadingPhoto: boolean;
  savedDesigns: GarmentTemplate[];
  activeTemplateId: string;
  onAddDesign: () => void;
  onEditDesign: (template: GarmentTemplate) => void;
  onPreviewDesign: (template: GarmentTemplate) => void;
  onDeleteDesign: (template: GarmentTemplate) => Promise<void>;
  onBackToDesigns: () => void;
  onChangeDraft: (patch: Partial<DraftDesign>) => void;
  onUploadDesignPhoto: (file: File) => void;
  onUseSampleTemplate: () => void;
  onRegionKindChange: (kind: RegionKind) => void;
  onRegionNameInputChange: (val: string) => void;
  onStartSeparateArea: () => void;
  onSelectRegion: (id: string) => void;
  onChangeSelectedRegionAngle: (angle: number) => void;
  onRemoveSelectedRegion: () => void;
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
  currentFabric: Fabric;
  onChangeColour: (hex: string) => void;
  livePreview: boolean;
  onToggleLivePreview: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const fabricFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [section, editing]);

  const selectedRegion = draft?.regions.find((r) => r.id === selectedRegionId) ?? null;
  const label = "text-xs font-medium uppercase tracking-[0.18em] text-slate";

  return (
    <div ref={scroller} data-lenis-prevent className="relative min-w-0 bg-white text-ink md:h-full md:overflow-y-auto md:overscroll-contain">
      <div className="px-4 pb-24 md:px-5 md:pb-12">
        {editing && <input ref={designFileInputRef} type="file" hidden
          accept="image/jpeg,image/png,image/webp" disabled={saving || drawingOutline || brushActive}
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) onUploadDesignPhoto(file);
            e.target.value = "";
          }}
        />}
        {/* Sub-tabs: Design templates | Fabrics */}
        <nav aria-label="Manage catalogue" className="flex border-b border-ink/15 bg-white pt-2 [&>button]:flex-1">
          <button
            type="button"
            aria-pressed={section === "designs"}
            onClick={() => onSectionChange("designs")}
            className={`min-h-12 cursor-pointer border-b-2 text-sm font-medium transition-colors ${
              section === "designs" ? "border-ink text-ink" : "border-transparent text-slate hover:text-ink"
            }`}
          >
            {editing ? "Edit design" : `Designs (${savedDesigns.length})`}
          </button>
          {!editing && <button type="button" aria-pressed={section === "templates"}
            className="min-h-12 cursor-pointer border-b-2 border-transparent text-sm font-medium text-slate hover:text-ink aria-pressed:border-ink aria-pressed:text-ink"
            onClick={() => onSectionChange("templates")}>Templates</button>}
          <button
            type="button"
            disabled={saving || brushActive || (editing && !photoReady)}
            aria-pressed={section === "fabrics"}
            onClick={() => onSectionChange("fabrics")}
            className={`min-h-12 cursor-pointer border-b-2 text-sm font-medium transition-colors ${
              section === "fabrics" ? "border-ink text-ink" : "border-transparent text-slate hover:text-ink"
            }`}
          >
            Fabrics ({savedFabrics.length})
          </button>
        </nav>

        {section === "designs" && !editing && (
          <DesignLibrary gender={gender} onTemplates={() => onSectionChange("templates")} designs={savedDesigns} activeId={activeTemplateId}
            onAdd={onAddDesign} onEdit={onEditDesign} onPreview={onPreviewDesign} onDelete={onDeleteDesign} />
        )}

        {section === "templates" && !editing && (
          <ProductTemplates gender={gender} onGender={onGender} activeId={activeTemplateId}
            onPreview={onPreviewDesign} onEdit={onEditDesign} />
        )}

        {/* ── SUB-TAB 1B: INTERACTIVE DESIGN TEMPLATE EDITOR FORM ── */}
        {section === "designs" && editing && draft && (
          <form onSubmit={onSaveDesign} noValidate className="cm-fade">
            <div data-save-bar className={`sticky z-20 border-b border-ink/10 bg-white py-2 md:top-0 md:py-3 ${draft.silhouette && livePreview ? "top-[calc(3.5rem+max(36svh,14rem))]" : "top-14"}`}>
              <div className="flex items-center justify-between gap-2">
                <button type="button" disabled={saving || brushActive} onClick={onBackToDesigns}
                  className="min-h-10 cursor-pointer text-sm text-slate hover:text-ink">← Designs</button>
                <span className="text-center text-xs text-slate">{dirty ? "Unsaved changes" : draft.id ? "Saved" : "New design"}</span>
                <button type="submit" disabled={saving || drawingOutline || brushActive || (!dirty && !!draft.id)}
                  className="min-h-11 shrink-0 cursor-pointer bg-ink px-2 text-sm font-medium text-white hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-45 sm:px-4">
                  {uploadingPhoto ? "Loading photo…" : saving ? "Saving…" : draft.id ? "Save changes" : "Save design"}
                </button>
              </div>
              {designError && <p role="alert" className="mt-2 text-sm text-[#993c31]">{designError}</p>}
            </div>
            <fieldset disabled={saving || brushActive} className="min-w-0">
            <div className="mt-4 grid gap-3 xl:grid-cols-[1.3fr_1fr]">
              <label className="min-w-0 text-sm font-medium">Design name
                <input value={draft.name} maxLength={90} onChange={e => onChangeDraft({ name: e.target.value })}
                  placeholder="e.g. Linen jacket" required
                  className="mt-1.5 block h-11 w-full border border-ink/20 bg-white px-3 font-normal outline-none focus:border-ink" />
              </label>
              {draft.silhouette && draft.piece !== "custom" ? (
                <div className="text-sm font-medium">Placement
                  <p className="mt-1.5 flex h-11 items-center text-sm font-normal">{PIECE_TITLE[draft.piece]}</p>
                </div>
              ) : <label className="min-w-0 text-sm font-medium">Placement
                <select value={draft.piece} onChange={e => onChangeDraft({ piece: e.target.value as PieceKey | "custom" })}
                  className="mt-1.5 block h-11 w-full border border-ink/20 bg-white px-3 font-normal outline-none focus:border-ink">
                  <option value="custom">Standalone design</option>
                  <option value="jacket">Jacket</option>
                  <option value="trousers">Trousers</option>
                  <option value="waistcoat">Waistcoat</option>
                  <option value="shirt">Shirt</option>
                </select>
              </label>}
            </div>

            {draft.silhouette && livePreview && (
              <SilhouetteControls silhouette={draft.silhouette} gender={gender} onGender={onGender}
                onChange={silhouette => onChangeDraft({ silhouette })} />
            )}
            {/* Garment photograph upload area */}
            {!draft.silhouette && <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-ink/10 pb-4">
              {draft.imageUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={draft.imageUrl} alt="" className="h-12 w-10 object-contain" />
                  <span className="flex-1 text-xs text-slate">{draft.width} × {draft.height} px</span>
                </>
              ) : <p className="w-full text-sm text-slate">Choose a JPG, PNG or WebP up to 20 MB.</p>}
              <button type="button" disabled={drawingOutline} onClick={() => designFileInputRef.current?.click()}
                className="min-h-10 cursor-pointer border border-ink/20 px-3 text-sm hover:border-ink disabled:opacity-40">
                {draft.imageUrl ? "Replace photo" : "Upload photo"}
              </button>
              {!draft.imageUrl && <button type="button" onClick={onUseSampleTemplate}
                className="min-h-10 cursor-pointer text-sm underline underline-offset-4">Use sample</button>}
            </div>}

            {/* Paint / Outline the fabric areas */}
            {photoReady && !livePreview && <fieldset className="mt-5 min-w-0">
              <div className="flex items-baseline justify-between">
                <h4 className={label}>Mark fabric areas</h4>
                <span className="text-sm text-slate">
                  {draft.regions.length} area{draft.regions.length === 1 ? "" : "s"}
                </span>
              </div>

              <p className="mt-2 text-sm leading-5 text-slate">
                {selectedRegion
                  ? "Select an area to refine it, or start a separate one."
                  : "Choose what to mark, then brush over the photo to create an area."}
              </p>
              <div role="radiogroup" aria-label="What to paint" className="mt-2.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    { kind: "fabric", title: "Main fabric" },
                    { kind: "lapel", title: "Lapel" },
                    { kind: "exclude", title: "Keep original" },
                    { kind: "button", title: "Buttons" },
                  ] as const
                ).map((item) => {
                  const active = regionKind === item.kind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={drawingOutline || brushActive}
                      onClick={() => onRegionKindChange(item.kind)}
                      className={`flex cursor-pointer items-center gap-2 border px-2.5 py-2 text-left text-sm transition-colors disabled:opacity-45 ${
                        active
                          ? "border-ink bg-ink text-ivory font-medium"
                          : "border-ink/15 bg-white text-ink hover:border-ink/40"
                      }`}
                    >
                      <span
                        aria-hidden
                        className="h-2.5 w-2.5 shrink-0"
                        style={{ backgroundColor: REGION_COLOURS[item.kind] }}
                      />
                      <span className="truncate">{item.title}</span>
                    </button>
                  );
                })}
              </div>

              {selectedRegion ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <button type="button" onClick={onStartSeparateArea} className="min-h-10 cursor-pointer font-medium hover:underline">
                    + New area
                  </button>
                  <button type="button" onClick={onRemoveSelectedRegion}
                    className="min-h-10 cursor-pointer text-[#993c31] hover:underline">
                    Remove selected area
                  </button>
                </div>
              ) : (
                <input value={regionNameInput} maxLength={60}
                  onChange={e => onRegionNameInputChange(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
                  aria-label="New area name" placeholder="New area name (optional)"
                  className="mt-3 h-10 w-full border border-ink/20 bg-white px-3 text-sm text-ink outline-none focus:border-ink" />
              )}

              {/* Region list */}
              {draft.regions.length > 0 && (
                <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto border border-ink/12 p-2">
                  {draft.regions.map((r) => {
                    const isSel = r.id === selectedRegionId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={drawingOutline}
                        aria-pressed={isSel}
                        onClick={() => onSelectRegion(r.id)}
                        className={`flex w-full cursor-pointer items-center gap-2.5 border px-3 py-2 text-left text-sm transition-colors ${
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
                        <small className="ml-auto shrink-0 text-xs uppercase tracking-[0.12em] text-slate">
                          {r.kind === "exclude" ? "Keep original" : r.kind}
                        </small>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Selected region controls */}
              {selectedRegion && (selectedRegion.kind === "lapel" || selectedRegion.kind === "fabric") && (
                <label className="mt-3 block text-sm text-slate">
                  <span className="flex items-center justify-between">
                        <span>Fabric angle</span>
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
            </fieldset>}

            {/* Collapsible Advanced Shading */}
            {photoReady && <details className="mt-5 border-t border-ink/12 pt-4">
              <summary className="cursor-pointer text-sm font-medium uppercase tracking-[0.18em] text-slate hover:text-ink">
                Advanced shading & brightness
              </summary>
              <div className="mt-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate">Original fabric brightness</span>
                  <div className="flex items-center gap-3">
                    <output className="text-sm font-medium text-ink">{draft.baseLuminance}</output>
                    <button
                      type="button"
                      disabled={!photoReady}
                      onClick={onAutoCalibrate}
                      className="cursor-pointer text-xs font-medium uppercase tracking-[0.14em] text-ink underline underline-offset-4 hover:text-gold disabled:opacity-40"
                    >
                      Auto calibrate
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={draft.silhouette ? 8 : 30}
                  max={250}
                  value={draft.baseLuminance}
                  onChange={(e) => onChangeDraft({ baseLuminance: Number(e.target.value) })}
                  className="mt-1.5 block w-full accent-[#1B1B1D]"
                />
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={draft.protectWhite}
                    onChange={(e) => onChangeDraft({ protectWhite: e.target.checked })}
                    className="accent-[#1B1B1D]"
                  />
                  <span>Keep very light background pixels unchanged</span>
                </label>
              </div>
            </details>}
            {photoReady && !livePreview && <details className="mt-4 hidden border-t border-ink/10 pt-4 text-sm md:block">
              <summary className="cursor-pointer font-medium">Keyboard shortcuts</summary>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-2 text-slate">
                <dt>Manual paint / erase</dt><dd>B / E</dd>
                <dt>Smaller / larger brush</dt><dd>[ / ]</dd>
                <dt>Undo</dt><dd>Ctrl or ⌘ + Z</dd>
                <dt>Redo</dt><dd>Ctrl or ⌘ + Shift + Z</dd>
                <dt>Finish / cancel outline</dt><dd>Enter / Esc</dd>
              </dl>
            </details>}
            </fieldset>
          </form>
        )}

        {section !== "templates" && (!editing || photoReady || section === "fabrics") && <form key={currentFabric.hex} className="mt-6 border-b border-ink/12 pb-5" onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem("owner-colour") as HTMLInputElement;
          const value = input.value.trim();
          const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value);
          let hex = value.replace(/^#/, "");
          if (rgb && rgb.slice(1).every(channel => Number(channel) <= 255)) {
            hex = rgb.slice(1).map(channel => Number(channel).toString(16).padStart(2, "0")).join("");
          }
          if (/^[\da-f]{3}$/i.test(hex)) hex = [...hex].map(digit => digit + digit).join("");
          if (!/^[\da-f]{6}$/i.test(hex)) {
            input.setCustomValidity("Use #000, #000000 or rgb(0, 0, 0).");
            input.reportValidity();
            return;
          }
          onChangeColour(`#${hex}`);
        }}>
          <fieldset disabled={saving} className="min-w-0">
            <label htmlFor="owner-colour" className="text-base font-medium">Garment colour</label>
            <p className="mt-1 text-sm text-slate">Apply a solid colour, or upload a fabric swatch for texture.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input type="color" aria-label="Choose garment colour" value={currentFabric.hex} onChange={event => onChangeColour(event.target.value)} className="h-11 w-12 cursor-pointer border border-ink/20 bg-white p-1" />
              <input id="owner-colour" name="owner-colour" defaultValue={currentFabric.hex} placeholder="#000000 or rgb(0, 0, 0)" onInput={event => event.currentTarget.setCustomValidity("")} className="h-11 min-w-0 flex-1 border border-ink/20 px-3 text-base" />
              <button type="submit" className="h-11 bg-ink px-4 text-sm text-white max-sm:w-full">Apply colour</button>
            </div>
            {editing && !draft?.silhouette && <button type="button" disabled={!photoReady || drawingOutline || brushActive} aria-pressed={livePreview} onClick={onToggleLivePreview} className="mt-3 min-h-11 text-sm underline underline-offset-4 disabled:opacity-40">{livePreview ? "Return to marking areas" : "Preview colour on design"}</button>}
          </fieldset>
        </form>}

        {/* ── SUB-TAB 2: FABRICS CATALOGUE & UPLOADER ── */}
        {section === "fabrics" && (
          <div className="cm-fade mt-6 border-t border-ink/12 pt-5">
            <form onSubmit={onSaveFabric} noValidate>
              <fieldset disabled={saving} className="min-w-0">
              <h3 className={label}>Add a fabric</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate">Choose a photo of your fabric, enter its name and price, then select Save fabric. Use a clear, close-up photo so the weave or pattern is visible.</p>
              {editing && <p className="mt-2 text-sm text-slate">Upload a swatch to preview it on your design. Save the fabric and design separately as you work.</p>}

              <div className="mt-2.5 flex flex-col justify-between gap-4 border border-dashed border-ink/25 bg-ink/[0.02] p-3.5 sm:max-md:flex-row sm:max-md:items-center xl:flex-row xl:items-center">
                <div className="flex items-center gap-3">
                  {uploadedFabricDraft && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={uploadedFabricDraft.imageUrl}
                      alt="New fabric swatch"
                      className="h-12 w-12 shrink-0 border border-ink/15 object-cover"
                    />
                  )}
                  <div>
                    <strong className="block text-sm font-medium text-ink">
                      {uploadedFabricDraft ? "Swatch ready" : "Upload fabric swatch"}
                    </strong>
                    <p className="text-sm text-slate">Choose a JPG, PNG or WebP photo from your phone or computer.</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => fabricFileRef.current?.click()}
                  className="min-h-11 shrink-0 cursor-pointer border border-ink bg-white px-3.5 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-ink hover:text-ivory disabled:opacity-45"
                >
                  {uploadedFabricDraft ? "Replace fabric" : "Upload fabric"}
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
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-[1.4fr_1fr]">
                <label className="block">
                  <span className="block text-sm font-medium uppercase tracking-[0.16em] text-slate">
                    Fabric name
                  </span>
                  <input
                    value={uploadedFabricDraft?.name ?? ""}
                    maxLength={90}
                    onChange={(e) => onChangeUploadedFabricDraft({ name: e.target.value })}
                    placeholder="e.g. Forest green wool"
                    className="mt-1 h-10 w-full border border-ink/25 bg-white px-3 text-sm text-ink outline-none focus:border-ink"
                  />
                </label>

                <label className="block">
                  <span className="block text-sm font-medium uppercase tracking-[0.16em] text-slate">
                    Price (NPR)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={uploadedFabricDraft?.priceNpr ?? 38000}
                    onChange={(e) => onChangeUploadedFabricDraft({ priceNpr: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 h-10 w-full border border-ink/25 bg-white px-3 text-sm text-ink outline-none focus:border-ink"
                  />
                </label>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-4">
                <label className="block text-sm text-slate">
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

                <label className="block text-sm text-slate">
                  <span className="flex items-center justify-between">
                    <span>Angle</span>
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

              {fabricError && (
                <div role="alert" className="mt-3 border border-[#ad4a38]/30 bg-[#fff5f3] px-3.5 py-2.5 text-sm text-[#ad4a38]">
                  {fabricError}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="mt-4 h-11 w-full cursor-pointer bg-ink text-sm font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-gold hover:text-ink disabled:opacity-50"
              >
                {saving ? "Saving fabric…" : "Save fabric"}
              </button>
              </fieldset>
            </form>

            <div className="mt-7 border-t border-ink/12 pt-5">
              <div className="flex items-baseline justify-between">
                <h3 className={label}>Saved Fabrics</h3>
                <span className="text-sm text-slate">{savedFabrics.length} saved</span>
              </div>

              <div className="mt-3 space-y-2">
                {savedFabrics.length === 0 ? (
                  <p className="border border-ink/12 bg-ink/[0.015] p-4 text-sm text-slate">
                    No custom fabrics yet. Upload a swatch above to use it across all designs.
                  </p>
                ) : (
                  savedFabrics.map((f) => (
                    <div key={f.slug} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border border-ink/15 bg-white p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={f.thumb}
                        alt={f.name}
                        className="h-12 w-12 shrink-0 border border-ink/10 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{f.name}</p>
                        <p className="mt-0.5 text-sm text-slate">
                          Repeat {f.repeat ?? 28} · {f.rotation ?? 0}°
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-4 max-sm:w-full [&>button]:min-h-11">
                        <button
                          type="button"
                          onClick={() => onPreviewSavedFabric(f)}
                          className="cursor-pointer text-sm font-medium uppercase tracking-[0.12em] text-ink underline underline-offset-4 hover:text-gold"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedFabric(f)}
                          className="cursor-pointer text-sm text-[#a45142] underline underline-offset-4 hover:opacity-75"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

