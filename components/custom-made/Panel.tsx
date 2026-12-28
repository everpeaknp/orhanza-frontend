"use client";

import Lenis from "lenis";
import { cancelFrame, frame } from "motion";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { KineticNumber } from "@/components/motion";
import {
  BUTTON_FINISHES,
  buttonFinish,
  type ButtonFinishId,
  DEFAULT_DETAILS,
  garmentsFor,
  getGarment,
  PIECE_ORDER,
  PIECE_TITLE,
  SUIT_STUDIO_SAMPLE,
  type GarmentTemplate,
  type Styles,
  type TailoringDetails,
} from "@/lib/garments";
import {
  DELIVERY_TEXT,
  PIECE_PRICE,
  WHITE_COTTON,
  formatNpr,
  type Fabric,
  type Gender,
  type PieceKey,
  type PieceFabrics,
  type Pieces,
} from "@/lib/custom-made";
import { getLining, LINING_CATEGORIES, LININGS } from "@/lib/linings";
import { getTie, TIE_CATEGORIES, TIE_CUTS, tieCode, tieCollar, TIES } from "@/lib/ties";
import { FabricGrid } from "./FabricGrid";
import { GarmentIcon } from "./GarmentIcons";
import { GarmentThumbnail } from "./GarmentThumbnail";
import type { StageView } from "./Stage";

/** Piece order matching Stage icon selector: Jacket -> Waistcoat -> Trousers */
const PANEL_PIECE_ORDER: PieceKey[] = ["jacket", "waistcoat", "trousers", "shirt"];

const PIECE_COPY: Record<PieceKey, string> = {
  shirt: "Made to your measurements with your choice of collar and button finish.",
  jacket: "Full-canvas or half-canvas construction cut to your posture.",
  waistcoat: "Completes a three-piece suit or stands cleanly under an open jacket.",
  trousers: "Cut in the same cloth with clean drape through the knee.",
};

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden>
    <path d={d} />
  </svg>
);

function ButtonPreview({ colour, custom = false }: { colour: string | null; custom?: boolean }) {
  const id = useId();
  const base = colour ?? "#c7b9a7";
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" aria-hidden="true" className="cm-button-preview" style={{ display: "block", width: 40, height: 40, flexShrink: 0 }}>
      <defs>
        <radialGradient id={id}>
          {custom ? (
            <>
              <stop offset="0" stopColor="#ffd68b" />
              <stop offset="0.45" stopColor="#ed7d96" />
              <stop offset="1" stopColor="#627fca" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor={base} />
              <stop offset="0.8" stopColor={base} />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0.35" />
            </>
          )}
        </radialGradient>
      </defs>
      <circle cx="24" cy="25" r="20" fill="#000" opacity="0.1" />
      <circle cx="24" cy="23" r="20" fill={base} stroke="#000" strokeOpacity="0.25" />
      <circle cx="24" cy="23" r="17" fill={`url(#${id})`} stroke="#000" strokeOpacity="0.18" />
      <path d="M10 19a15 15 0 0 1 27-5" stroke="white" opacity="0.45" fill="none" strokeWidth="1.4" />
      {[[21, 20], [27, 20], [21, 26], [27, 26]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="#161616" stroke="white" strokeOpacity="0.3" strokeWidth="0.5" />
      ))}
    </svg>
  );
}

function ButtonColours({ value, onChange }: {
  value: ButtonFinishId;
  onChange: (colour: ButtonFinishId) => void;
}) {
  const finish = buttonFinish(value);
  const custom = value.startsWith("#");
  const optionStyle: CSSProperties = {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    minHeight: 90,
    padding: "10px 4px",
    gap: 8,
    boxSizing: "border-box",
  };
  const labelStyle: CSSProperties = {
    display: "block",
    width: "100%",
    fontSize: 11,
    lineHeight: "16px",
    textAlign: "center",
    overflowWrap: "anywhere",
  };
  return (
    <div role="group" aria-label="Button colour" className="cm-button-colours">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium">Button colour</span>
        <span className="text-slate" aria-live="polite">{finish.name}</span>
      </div>
      <div className="cm-button-options" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, marginTop: 12 }}>
        {BUTTON_FINISHES.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-label={`${b.name} buttons`}
            aria-pressed={value === b.id}
            onClick={() => onChange(b.id)}
            className="cm-button-option"
            style={optionStyle}
          >
            <ButtonPreview colour={b.hex} />
            <span style={labelStyle}>{b.name}</span>
          </button>
        ))}
        <label
          className="cm-button-option cm-custom-button-option"
          data-selected={custom}
          style={optionStyle}
        >
          <ButtonPreview colour={custom ? value : null} custom={!custom} />
          <span style={labelStyle}>Custom</span>
          <input
            aria-label="Custom button colour"
            type="color"
            value={finish.hex ?? "#ffffff"}
            onChange={(event) => onChange(buttonFinish(event.target.value).id)}
            className="cm-button-colour-input"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }}
          />
        </label>
      </div>
    </div>
  );
}

const LINING_SWATCHES = LININGS.map((l) => ({ slug: l.id, name: l.name, hex: l.hex, image: l.image, thumb: l.image, note: l.category }));

const TIE_SWATCHES = TIES.map((t) => ({ slug: t.id, name: t.name, hex: t.hex, image: t.image, thumb: t.thumb, note: t.category }));

function CategoryFilter({ label, options, value, onChange }: {
  label: string;
  options: string[];
  value: string | null;
  onChange: (category: string | null) => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1.5" role="group" aria-label={label}>
      {[null, ...options].map((c) => (
        <button
          key={c ?? "all"}
          type="button"
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={`cursor-pointer border-b pb-0.5 text-[11px] transition-colors duration-300 max-md:min-h-10 max-md:text-xs ${
            value === c ? "border-ink text-ink" : "border-transparent text-slate hover:text-ink"
          }`}
        >
          {c ?? "All"}
        </button>
      ))}
    </div>
  );
}

export function Panel(props: {
  activeStep: 1 | 2 | 3 | 4;
  setActiveStep: (step: 1 | 2 | 3 | 4) => void;
  pieceFabrics: PieceFabrics;
  currentPiece: PieceKey;
  onTarget: (piece: PieceKey) => void;
  onMatchFabric: () => void;
  fabrics: Fabric[];
  allCategories: string[];
  currentFabric: Fabric;
  total: number;
  selected: string;
  onSelect: (slug: string) => void;
  onPickSolidColour: (hex: string) => void;
  gender: Gender;
  onGender: (g: Gender) => void;
  query: string;
  setQuery: (q: string) => void;
  category: string | null;
  setCategory: (c: string | null) => void;
  pieces: Pieces;
  onTogglePiece: (k: PieceKey) => void;
  styles: Styles;
  onSelectStyle: (piece: PieceKey, styleId: string) => void;
  details: TailoringDetails;
  onChangeDetails: (patch: Partial<TailoringDetails>) => void;
  view: StageView;
  onFocusPiece: (view: StageView) => void;
  savedDesigns: GarmentTemplate[];
  standaloneDesign: GarmentTemplate;
  onSelectStandaloneDesign: (template: GarmentTemplate) => void;
  onOpenCms: () => void;
  onFinish: () => void;
}) {
  const {
    activeStep, setActiveStep, pieceFabrics, currentPiece, onTarget, onMatchFabric,
    fabrics,
    allCategories,
    currentFabric,
    total,
    selected,
    onSelect,
    onPickSolidColour,
    gender,
    onGender,
    query,
    setQuery,
    category,
    setCategory,
    pieces,
    onTogglePiece,
    styles,
    onSelectStyle,
    details,
    onChangeDetails,
    view,
    onFocusPiece,
    savedDesigns,
    standaloneDesign,
    onSelectStandaloneDesign,
    onOpenCms,
    onFinish,
  } = props;

  const scroller = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  useEffect(() => {
    const panel = scroller.current;
    if (!panel) return;
    if (window.matchMedia("(min-width: 768px)").matches) {
      panel.scrollTo({ top: 0 });
    } else if (panel.getBoundingClientRect().top < parseFloat(getComputedStyle(panel).scrollMarginTop)) {
      panel.scrollIntoView({ block: "start" });
    }
  }, [activeStep]);
  const [liningCategory, setLiningCategory] = useState<string | null>(null);
  const [tieCategory, setTieCategory] = useState<string | null>(null);
  const neckwear = getTie(details.tie);
  const tieCut = neckwear?.cut ?? TIE_CUTS[0];
  const [finishError, setFinishError] = useState(false);

  const standaloneDesigns = [SUIT_STUDIO_SAMPLE, ...savedDesigns.filter((d) => d.standalone)];
  const accessoryView = view === "lining" || view === "tie";
  const outfitView = view === "ensemble" || view === "ghost";
  const activePieces = PIECE_ORDER.filter((k) => pieces[k]);
  const inspectedTemplate = view === "design" ? standaloneDesign : getGarment(currentPiece, styles[currentPiece], savedDesigns);

  const hasLapelRegion = inspectedTemplate.regions.some((r) => r.kind === "lapel");
  const hasButtonRegion = inspectedTemplate.regions.some((r) => r.kind === "button");
  const buttonName = buttonFinish(details.buttonFinish).name;

  const finish = () => {
    if (!Object.values(pieces).some(Boolean)) {
      setFinishError(true);
      return;
    }
    setFinishError(false);
    onFinish();
  };

  const togglePiece = (piece: PieceKey) => {
    onTogglePiece(piece);
    setFinishError(false);
  };

  // Scoped Lenis on desktop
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

  const label = "text-[11px] font-semibold uppercase tracking-[0.2em] text-slate";
  const iconBtn =
    "flex size-11 cursor-pointer items-center justify-center text-ink transition-colors duration-300 hover:bg-ink/5 aria-pressed:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:size-8";

  return (
    <div ref={scroller} className="relative min-w-0 scroll-mt-[var(--steps-top)] bg-white text-ink md:h-full md:overflow-y-auto md:overscroll-contain">
      <div ref={inner}>
        <div className="px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-5 md:pb-10 md:pt-6">
          {/* Commission block: Men / Women */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 max-[360px]:[&>span]:sr-only md:mb-4 md:border-b md:border-ink/12 md:pb-3">
            <span className={label}>Commission</span>
            <div role="group" aria-label="Commission cut" className="flex gap-4 max-[360px]:w-full max-[360px]:justify-evenly">
              {(["men", "women"] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gender === g}
                  onClick={() => onGender(g)}
                  className={`cursor-pointer border-b pb-0.5 text-[10px] font-medium uppercase tracking-[0.2em] transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold max-md:min-h-11 ${
                    gender === g ? "border-ink text-ink" : "border-transparent text-slate hover:text-ink"
                  }`}
                >
                  {g === "men" ? "Menswear" : "Womenswear"}
                </button>
              ))}
            </div>
          </div>

          {/* Step-by-step progress bar */}
          <nav aria-label="Customisation steps" className="sticky top-[var(--steps-top)] z-20 mb-2 grid grid-cols-4 border border-ink/15 bg-[#f7f7f7] p-1 shadow-[0_4px_12px_-8px_rgba(0,0,0,0.2)] md:top-0 md:mb-5">
            {(
              [
                { step: 1, num: "01", title: "Cloth" },
                { step: 2, num: "02", title: "Pieces" },
                { step: 3, num: "03", title: "Outfit" },
                { step: 4, num: "04", title: "Details" },
              ] as const
            ).map((s) => {
              const current = activeStep === s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  aria-current={current ? "step" : undefined}
                  onClick={() => setActiveStep(s.step)}
                  className={`min-h-11 cursor-pointer py-2 text-center transition-colors ${
                    current ? "bg-ink text-ivory" : "text-slate hover:text-ink"
                  }`}
                >
                  <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] opacity-75 md:block">
                    {s.num}
                  </span>
                  <span className="block text-sm font-medium tracking-[0.04em] md:text-xs">{s.title}</span>
                </button>
              );
            })}
          </nav>

          {view === "lining" && (
            <section aria-labelledby="cm-lining-h" className="cm-fade">
              <h2 id="cm-lining-h" className={label}>Lining ({LININGS.length})</h2>
              <p className="mt-1.5 truncate text-[20px] font-light leading-tight tracking-[-0.02em] md:text-[22px]" aria-live="polite">
                {getLining(details.lining).name}
              </p>
              <p className="mt-1 text-[13px] text-slate">{getLining(details.lining).category} · inside your {currentFabric.name} jacket</p>
              <CategoryFilter label="Lining category" options={LINING_CATEGORIES} value={liningCategory} onChange={setLiningCategory} />
              <div key={liningCategory} className="cm-fade mt-4">
                <FabricGrid
                  label="Linings"
                  fabrics={LINING_SWATCHES.filter((l) => !liningCategory || l.note === liningCategory)}
                  selected={getLining(details.lining).id}
                  onSelect={(lining) => onChangeDetails({ lining })}
                />
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => onFocusPiece("jacket")}
                  className="cursor-pointer border border-ink bg-ink px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-gold hover:border-gold hover:text-ink"
                >
                  See jacket closed →
                </button>
              </div>
            </section>
          )}

          {view === "tie" && (
            <section aria-labelledby="cm-tie-h" className="cm-fade">
              <div className="flex items-start justify-between gap-2">
                <h2 id="cm-tie-h" className={label}>Tie ({TIES.length})</h2>
                {neckwear && (
                  <button type="button" onClick={() => onChangeDetails({ tie: undefined })}
                    className="cursor-pointer text-xs underline underline-offset-2 max-md:min-h-10">
                    No tie
                  </button>
                )}
              </div>
              <p className="mt-1.5 truncate text-[20px] font-light leading-tight tracking-[-0.02em] md:text-[22px]" aria-live="polite">
                {neckwear?.tie.name ?? "No tie"}
              </p>
              <p className="mt-1 text-[13px] text-slate">
                {neckwear ? `${neckwear.tie.category} · with your ${currentFabric.name} shirt` : "Choose a design to add one"}
              </p>
              <div role="group" aria-label="Tie style" className="mt-4 grid grid-cols-2 border border-ink/18">
                {([["long", "Long tie"], ["bow", "Bow tie"]] as const).map(([kind, name]) => (
                  <button key={kind} type="button" aria-pressed={!!neckwear && tieCut.kind === kind}
                    onClick={() => {
                      if (neckwear && tieCut.kind === kind) return;
                      onChangeDetails({ tie: tieCode(neckwear?.tie ?? TIES[0], TIE_CUTS.find((c) => c.kind === kind)!) });
                    }}
                    className={`min-h-10 cursor-pointer text-[12px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                      neckwear && tieCut.kind === kind ? "bg-ink text-ivory" : "bg-white text-slate hover:text-ink"
                    }`}>
                    {name}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Tie cut" className={`mt-2 grid gap-2 ${tieCut.kind === "bow" ? "grid-cols-2" : "grid-cols-3"}`}>
                {TIE_CUTS.filter((cut) => cut.kind === tieCut.kind).map((cut) => {
                  const on = !!neckwear && tieCut === cut;
                  return (
                    <button key={cut.id} type="button" aria-pressed={on}
                      onClick={() => onChangeDetails({ tie: tieCode(neckwear?.tie ?? TIES[0], cut) })}
                      className={`cursor-pointer border px-2.5 py-2 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                        on ? "border-ink bg-ink/[0.03]" : "border-ink/18 bg-white hover:border-ink/45"
                      }`}>
                      <span className="block text-[11px] font-medium text-ink">{cut.name}</span>
                      <span className="mt-0.5 block text-[10px] text-slate">{cut.detail}</span>
                    </button>
                  );
                })}
              </div>
              <CategoryFilter label="Tie category" options={TIE_CATEGORIES} value={tieCategory} onChange={setTieCategory} />
              <div key={tieCategory} className="cm-fade mt-4">
                <FabricGrid
                  label="Ties"
                  fabrics={TIE_SWATCHES.filter((t) => !tieCategory || t.note === tieCategory)}
                  selected={neckwear?.tie.id ?? ""}
                  onSelect={(id) => onChangeDetails({ tie: tieCode(getTie(id)!.tie, tieCut) })}
                />
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => onFocusPiece("ghost")}
                  className="cursor-pointer border border-ink bg-ink px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-gold hover:border-gold hover:text-ink"
                >
                  See full outfit →
                </button>
              </div>
            </section>
          )}

          {!accessoryView && (activeStep === 1 || activeStep === 4) && (
            <div className="mb-3 border-b border-ink/10 pb-2 md:mb-4 md:pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium text-ink ${outfitView && activePieces.length > 1 ? "max-md:sr-only" : ""}`}>
                  Editing {view === "design" && standaloneDesign.standalone ? standaloneDesign.name : PIECE_TITLE[currentPiece]}
                </span>
                {activeStep === 1 && outfitView && activePieces.some((k) => pieceFabrics[k].slug !== selected) && (
                  <button type="button" onClick={onMatchFabric} className="cursor-pointer text-xs underline underline-offset-2 max-md:ml-auto max-md:min-h-10">
                    Apply cloth to all
                  </button>
                )}
              </div>
              {outfitView && activePieces.length > 1 && (
                <div role="group" aria-label="Choose garment to edit" className={`flex md:mt-2 ${activePieces.length > 2 ? "max-md:[&_svg]:hidden" : ""}`}>
                  {activePieces.map((key) => (
                    <button key={key} type="button" aria-pressed={currentPiece === key} onClick={() => onTarget(key)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 py-1.5 text-xs text-slate underline-offset-4 transition-colors hover:text-ink focus-visible:underline aria-pressed:font-medium aria-pressed:text-ink aria-pressed:underline max-md:min-h-11 md:flex-col md:text-[11px]">
                      <GarmentIcon piece={key} gender={gender} size={24} />
                      <span>{PIECE_TITLE[key]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 01 — Cloth / Compact Fabric Selection */}
          {!accessoryView && activeStep === 1 && (
          <section aria-labelledby="cm-fabric-h" className="cm-fade">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 id="cm-fabric-h" className={label}>
                  01 · Cloth ({fabrics.length})
                </h2>
                <p className="mt-1.5 truncate text-[20px] font-light leading-tight tracking-[-0.02em] md:text-[22px]" aria-live="polite">
                  {currentFabric.name}
                </p>
                <p className="mt-1 text-[13px] text-slate">
                  {currentFabric.kind === "upload"
                    ? "Saved swatch · reused across designs"
                    : currentFabric.slug !== WHITE_COTTON.slug && currentFabric.kind && currentFabric.kind !== "photo"
                    ? "Suit Studio illustrative sample"
                    : `${currentFabric.category} · ${formatNpr(currentFabric.priceNpr)}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label="Search fabrics"
                  aria-pressed={showSearch}
                  onClick={() => setShowSearch((v) => !v)}
                  className={iconBtn}
                >
                  <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4" />
                </button>
                <button
                  type="button"
                  aria-label="Filter fabrics by category"
                  aria-pressed={showFilter}
                  onClick={() => setShowFilter((v) => !v)}
                  className={iconBtn}
                >
                  <Icon d="M4 7h16M7 12h10M10 17h4" />
                </button>
              </div>
            </div>

            {showSearch && (
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search fabrics"
                aria-label="Search fabrics"
                className="cm-fade mt-3 h-9 w-full border-0 border-b border-ink/25 bg-transparent px-0 text-base text-ink outline-none transition-colors placeholder:text-ink/35 focus:border-ink md:text-[13px]"
              />
            )}
            {showFilter && (
              <div className="cm-fade mt-3 flex flex-wrap gap-x-3.5 gap-y-1.5" role="group" aria-label="Category">
                {[null, ...allCategories].map((c) => (
                  <button
                    key={c ?? "all"}
                    type="button"
                    aria-pressed={category === c}
                    onClick={() => setCategory(c)}
                    className={`cursor-pointer border-b pb-0.5 text-[11px] transition-colors duration-300 max-md:min-h-10 max-md:text-xs ${
                      category === c ? "border-ink text-ink" : "border-transparent text-slate hover:text-ink"
                    }`}
                  >
                    {c ?? "All"}
                  </button>
                ))}
              </div>
            )}

            <div key={`${category}|${query}`} className="cm-fade mt-4">
              {fabrics.length ? (
                <FabricGrid fabrics={fabrics} selected={selected} onSelect={onSelect} />
              ) : (
                <p className="py-10 text-center text-[12px] text-slate">No fabrics match. Try another word or category.</p>
              )}
            </div>

            {hasButtonRegion && currentPiece !== "trousers" && (
              <ButtonColours value={details.buttonFinish} onChange={(buttonFinish) => onChangeDetails({ buttonFinish })} />
            )}

            {/* Pattern size & angle */}
            <div className="mt-5 space-y-2.5 border border-ink/12 bg-ink/[0.015] p-3">
              <label className="block text-[11px] text-slate">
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
                  className="mt-1 block w-full accent-[#1B1B1D]"
                />
              </label>

              <label className="block text-[11px] text-slate">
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
                  className="mt-1 block w-full accent-[#1B1B1D]"
                />
              </label>

              {(details.repeatValue !== DEFAULT_DETAILS.repeatValue ||
                details.patternAngle !== DEFAULT_DETAILS.patternAngle) && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeDetails({
                      repeatValue: DEFAULT_DETAILS.repeatValue,
                      patternAngle: DEFAULT_DETAILS.patternAngle,
                    })
                  }
                  className="tap-44 cursor-pointer text-[10px] uppercase tracking-[0.15em] text-ink underline"
                >
                  Reset pattern
                </button>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveStep(2)}
                className="cursor-pointer border border-ink bg-ink px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-gold hover:border-gold hover:text-ink"
              >
                Next: Pieces →
              </button>
            </div>
          </section>
          )}

          {/* 02 — Silhouettes & Pieces (with garment icons & real studio photos) */}
          {!accessoryView && activeStep === 2 && (
          <section aria-labelledby="cm-pieces-h" className="cm-fade">
            <div className="flex items-center justify-between">
              <h2 id="cm-pieces-h" className={label}>
                02 · Silhouettes &amp; Pieces
              </h2>
              <button
                type="button"
                onClick={() => onFocusPiece("ensemble")}
                className="tap-44 inline-flex cursor-pointer items-center gap-1 text-[10px] uppercase tracking-[0.15em] text-slate underline-offset-4 hover:text-ink hover:underline"
              >
                <GarmentIcon piece="ensemble" gender={gender} size={16} />
                <span>All</span>
              </button>
            </div>

            <div className="mt-3 divide-y divide-ink/12 border-y border-ink/12">
              {PANEL_PIECE_ORDER.map((pieceKey) => {
                const enabled = pieces[pieceKey];
                const options = garmentsFor(pieceKey, savedDesigns);
                const activeGarment = getGarment(pieceKey, styles[pieceKey], savedDesigns);

                return (
                  <div key={pieceKey} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onFocusPiece(pieceKey)}
                            className="inline-flex cursor-pointer items-center gap-1.5 text-left text-[14px] font-medium text-ink hover:text-gold"
                          >
                            <GarmentIcon piece={pieceKey} gender={gender} />
                            <span>{PIECE_TITLE[pieceKey]}</span>
                          </button>
                          <span className="truncate text-[11px] text-slate">· {activeGarment.name}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate">{enabled ? pieceFabrics[pieceKey].name : PIECE_COPY[pieceKey]}</p>
                        <p className="mt-1 text-[11px] font-medium text-ink/80">Making {formatNpr(PIECE_PRICE[pieceKey])}</p>
                      </div>

                      <button
                        type="button"
                        aria-pressed={enabled}
                        aria-label={`${enabled ? "Remove" : "Add"} ${PIECE_TITLE[pieceKey].toLowerCase()}`}
                        onClick={() => togglePiece(pieceKey)}
                        className={`h-11 shrink-0 cursor-pointer border px-2.5 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:h-8 ${
                          enabled
                            ? "border-ink bg-ink text-ivory hover:bg-transparent hover:text-ink"
                            : "border-ink/35 text-ink hover:border-ink hover:bg-ink hover:text-ivory"
                        }`}
                      >
                        {enabled ? "✓ In suit" : "+ Add"}
                      </button>
                    </div>

                    {/* Studio photograph cards for every Jacket, Waistcoat & Trouser style */}
                    <div
                      role="radiogroup"
                      aria-label={`${PIECE_TITLE[pieceKey]} silhouette`}
                      className={`mt-3 grid grid-cols-3 gap-2 transition-opacity duration-300 ${
                        enabled ? "opacity-100" : "opacity-70 hover:opacity-100"
                      }`}
                    >
                      {options.map((opt) => {
                        const isSelected = styles[pieceKey] === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => {
                              onSelectStyle(pieceKey, opt.id);
                              setFinishError(false);
                            }}
                            className={`group flex cursor-pointer flex-col items-start border p-2 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                              isSelected && enabled
                                ? "border-ink bg-ink/[0.04]"
                                : isSelected
                                ? "border-ink/50 bg-ink/[0.02]"
                                : "border-ink/15 bg-white hover:border-ink/45"
                            }`}
                          >
                            <GarmentThumbnail
                              template={opt}
                              gender={gender}
                              alt={`${opt.name} ${PIECE_TITLE[pieceKey].toLowerCase()}`}
                              className="mb-2 h-16 w-full bg-[#f7f7f7] object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                            <span className="w-full truncate text-[11px] font-medium text-ink">{opt.name}</span>
                            <span className="mt-0.5 line-clamp-2 text-[9.5px] leading-tight text-slate">{opt.detail}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer text-xs font-medium text-slate">Standalone designs</summary>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {standaloneDesigns.map((d) => {
                  const isSelected = view === "design" && standaloneDesign.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectStandaloneDesign(d)}
                      className={`group flex cursor-pointer flex-col border p-2 text-left transition-colors ${
                        isSelected
                          ? "border-ink bg-ink/[0.04]"
                          : "border-ink/15 bg-white hover:border-ink/45"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={d.image}
                        alt={d.name}
                        loading="lazy"
                        className="h-16 w-full bg-[#f7f7f7] object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="mt-1.5 text-[9px] uppercase tracking-[0.12em] text-slate">
                        {PIECE_TITLE[d.piece]}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-[10.5px] font-medium text-ink">
                        {d.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </details>
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveStep(1)}
                className="cursor-pointer border border-ink/25 bg-white px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ink transition-colors hover:border-ink"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => setActiveStep(3)}
                className="cursor-pointer border border-ink bg-ink px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-gold hover:border-gold hover:text-ink"
              >
                Next: Outfit →
              </button>
            </div>
          </section>
          )}

          {!accessoryView && activeStep === 3 && (
          <section aria-labelledby="cm-outfit-h" className="cm-fade">
            <h2 id="cm-outfit-h" className={label}>03 · Ghost model</h2>
            <p className="mt-2 text-xs leading-5 text-slate">
              Select a label on the model to edit its fabric. Add or remove pieces to see each layer.
            </p>
            <div className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
              {PANEL_PIECE_ORDER.map((piece) => {
                const included = pieces[piece];
                const title = PIECE_TITLE[piece];
                const cloth = pieceFabrics[piece];
                return (
                  <div key={piece} className="flex items-center gap-3 py-3">
                    <GarmentIcon piece={piece} gender={gender} size={24} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{title}</div>
                      {included && (
                        <>
                          <select
                            aria-label={`${title} style`}
                            value={getGarment(piece, styles[piece], savedDesigns).id}
                            onChange={(e) => onSelectStyle(piece, e.target.value)}
                            className="mt-1 block max-w-full cursor-pointer truncate bg-transparent text-xs max-md:mt-0 max-md:min-h-9"
                          >
                            {garmentsFor(piece, savedDesigns).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                          </select>
                          <button type="button" onClick={() => { onTarget(piece); setActiveStep(1); }}
                            className="mt-1 flex max-w-full cursor-pointer items-center gap-1.5 text-xs text-slate hover:underline max-md:mt-0 max-md:min-h-9">
                            <span aria-hidden className="size-3 shrink-0 border border-ink/10 bg-cover" style={{ backgroundColor: cloth.hex, backgroundImage: `url("${cloth.thumb}")` }} />
                            <span className="truncate">{cloth.name}</span>
                          </button>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-pressed={included}
                      aria-label={`${included ? "Remove" : "Add"} ${title.toLowerCase()}`}
                      onClick={() => togglePiece(piece)}
                      className={`h-11 w-20 shrink-0 cursor-pointer border text-[10px] font-semibold uppercase tracking-wider md:h-9 ${included ? "border-ink bg-ink text-ivory" : "border-ink/30 hover:border-ink"}`}
                    >
                      {included ? "✓ In suit" : "+ Add"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveStep(2)}
                className="cursor-pointer border border-ink/25 bg-white px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ink transition-colors hover:border-ink"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => setActiveStep(4)}
                className="cursor-pointer border border-ink bg-ink px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-gold hover:border-gold hover:text-ink"
              >
                Next: Details →
              </button>
            </div>
          </section>
          )}

          {/* 04 — Tailoring Details */}
          {!accessoryView && activeStep === 4 && (
          <section aria-labelledby="cm-details-h" className="cm-fade">
            <h2 id="cm-details-h" className={label}>
              04 · Tailoring Details
            </h2>

            {/* Lapel finish */}
            {hasLapelRegion && <div className="mt-3.5">
              <p className="text-[12px] font-medium text-ink">Lapel finish</p>
              <p className="mt-0.5 text-[11px] text-slate">
                Applies to marked lapel regions.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  { id: false, title: "Matching cloth", sub: "Selected fabric" },
                  { id: true, title: "Black satin", sub: "Contrast facing" },
                ].map((opt) => {
                  const on = details.contrastLapel === opt.id;
                  const disabled = opt.id === true && !hasLapelRegion;
                  return (
                    <button
                      key={String(opt.id)}
                      type="button"
                      disabled={disabled}
                      aria-pressed={on}
                      onClick={() => onChangeDetails({ contrastLapel: opt.id })}
                      className={`cursor-pointer border px-2.5 py-2 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-45 ${
                        on ? "border-ink bg-ink/[0.03]" : "border-ink/18 bg-white hover:border-ink/45"
                      }`}
                    >
                      <span className="block text-[11px] font-medium text-ink">{opt.title}</span>
                      <span className="mt-0.5 block text-[10px] text-slate">{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>}

            {currentPiece === "jacket" && view !== "design" && (
              <button type="button" onClick={() => onFocusPiece("lining")}
                className="mt-3.5 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border border-ink/18 p-2 text-left hover:border-ink">
                <span aria-hidden className="size-10 shrink-0 bg-[length:40px_40px]" style={{ backgroundImage: `url("${getLining(details.lining).image}")` }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium text-ink">Jacket lining</span>
                  <span className="block truncate text-[11px] text-slate">{details.lining ? getLining(details.lining).name : "Choose a design"}</span>
                </span>
                <span aria-hidden>→</span>
              </button>
            )}

            {currentPiece === "shirt" && view !== "design" && tieCollar(inspectedTemplate) && (
              <button type="button" onClick={() => onFocusPiece("tie")}
                className="mt-3.5 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border border-ink/18 p-2 text-left hover:border-ink">
                <span aria-hidden className="size-10 shrink-0 bg-cover" style={{ backgroundImage: `url("${(neckwear?.tie ?? TIES[0]).thumb}")` }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium text-ink">Tie</span>
                  <span className="block truncate text-[11px] text-slate">{neckwear?.tie.name ?? "Choose a design"}</span>
                </span>
                <span aria-hidden>→</span>
              </button>
            )}

            {/* Summary & About the preview */}
            <div className="mt-6 border border-ink/15 bg-ink/[0.02] p-3">
              <strong className="block truncate text-[12px] font-medium text-ink">
                {inspectedTemplate.name} · {currentFabric.name}
              </strong>
              <span className="mt-0.5 block text-[11px] text-slate">
                {details.contrastLapel && hasLapelRegion ? "Black satin lapel" : "Matching fabric"}{hasButtonRegion && ` · ${buttonName} buttons`}
              </span>
            </div>

            <details className="mt-4 border-t border-ink/12 pt-3 text-[11px] text-slate">
              <summary className="cursor-pointer font-medium text-ink">About the preview</summary>
              <p className="mt-1.5 leading-relaxed">
                Fabric and colour are shown on a studio image of your chosen style.
              </p>
              <p className="mt-1.5 text-[10px]">
                Included sample:{" "}
                <a
                  href="https://commons.wikimedia.org/wiki/File:Man%27s_suit_jacket.jpg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-ink"
                >
                  Robert Sheie / Menswear Market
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
                ).
              </p>
            </details>
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveStep(3)}
                className="cursor-pointer border border-ink/25 bg-white px-4 py-2 text-[10px] max-md:min-h-11 font-semibold uppercase tracking-[0.18em] text-ink transition-colors hover:border-ink"
              >
                ← Back
              </button>
            </div>
          </section>
          )}
        </div>

        {/* Compact Sticky Total + Finish bar */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/12 bg-white px-4 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-2.5 md:sticky md:inset-x-auto md:px-5 md:pb-4 md:pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate">Total making</p>
              <p className="mt-0.5 flex items-center gap-[0.25em] text-[16px] font-medium tracking-[-0.01em]">
                <span className="text-slate">Rs.</span>
                <KineticNumber value={total} group play duration={0.8} stagger={0.04} />
              </p>
              <p className="hidden text-[11.5px] text-slate md:block">{DELIVERY_TEXT}</p>
            </div>
            <div className="min-w-0 text-right">
              {finishError && (
                <p role="alert" className="mb-1 text-[11.5px] text-slate">
                  Select at least one piece.
                </p>
              )}
              <button
                type="button"
                onClick={finish}
                className="min-h-11 cursor-pointer bg-ink px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory transition-colors duration-300 hover:bg-gold hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:min-h-10 md:px-5 md:tracking-[0.18em]"
              >
                Review &amp; Finish
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
