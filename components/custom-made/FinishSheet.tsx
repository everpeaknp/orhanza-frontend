"use client";

/** Summary drawer after "Review & Finish": cloth, selected silhouettes / CMS templates, lapel/button details, total, Save, and Book a fitting. */
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect } from "react";
import { EASE_OUT, KineticNumber } from "@/components/motion";
import { useShortlist } from "@/components/ShortlistProvider";
import { buttonFinish, getGarment, type GarmentTemplate, type Styles } from "@/lib/garments";
import { useLenis } from "@/lib/lenis";
import { getLining } from "@/lib/linings";
import { getTie, tieCollar } from "@/lib/ties";
import { DELIVERY_TEXT, genderLabel, lineItems, type PieceChoices, type PieceFabrics, type Gender, type Pieces } from "@/lib/custom-made";
import type { FitRecommendation } from "@/lib/fit-advisor";

export function FinishSheet({
  open,
  onClose,
  pieceFabrics,
  choices,
  config,
  shortlistKey: key,
  pieces,
  styles,
  gender,
  total,
  reduce,
  recommendation,
  onClearAppliedProfile,
  savedDesigns = [],
  activeStandaloneDesign = null,
}: {
  open: boolean;
  onClose: () => void;
  pieceFabrics: PieceFabrics;
  choices: PieceChoices;
  config: string;
  shortlistKey: string;
  pieces: Pieces;
  styles: Styles;
  gender: Gender;
  total: number;
  reduce: boolean;
  recommendation: FitRecommendation | null;
  onClearAppliedProfile: () => void;
  savedDesigns?: GarmentTemplate[];
  activeStandaloneDesign?: GarmentTemplate | null;
}) {
  const { has, toggle, setFitProfile, setPendingFitProfile } = useShortlist();
  const lenis = useLenis();
  const saved = has(key);
  const items = lineItems(pieces, styles, savedDesigns);

  const toggleSaved = () => {
    if (saved) {
      toggle(key);
      onClearAppliedProfile();
      return;
    }
    toggle(key);
    if (recommendation) setFitProfile(key, recommendation);
  };

  useEffect(() => {
    if (!open) return;
    lenis?.stop();
    return () => {
      lenis?.start();
    };
  }, [open, lenis]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const d = reduce ? 0.15 : 0.55;
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[70] bg-ink/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: d, ease: EASE_OUT }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Your made-to-measure commission"
            className="fixed right-0 top-0 z-[71] flex h-dvh w-full max-w-[440px] flex-col border-l border-ink/12 bg-white text-ink"
            initial={reduce ? { opacity: 0 } : { x: "100%" }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: d, ease: EASE_OUT }}
          >
            <div className="flex items-center justify-between border-b border-ink/12 px-4 py-3 sm:px-6 sm:py-5">
              <h2 className="text-[24px] font-light tracking-[-0.02em] text-ink">Your commission</h2>
              <button
                autoFocus
                onClick={onClose}
                aria-label="Close"
                className="flex h-9 w-9 cursor-pointer items-center justify-center text-lg text-ink hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-gold"
              >
                ✕
              </button>
            </div>

            <div data-lenis-prevent className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <p className="text-sm text-slate">{genderLabel(gender)} · {items.length} {items.length === 1 ? "piece" : "pieces"}</p>
              {activeStandaloneDesign && <p className="mt-1 text-xs text-slate">Design reference: {activeStandaloneDesign.name}</p>}
              <ul className="mt-3 divide-y divide-ink/12 border-y border-ink/12">
                {items.map((i) => {
                  const fabric = pieceFabrics[i.key];
                  const details = choices[i.key].details;
                  const garment = getGarment(i.key, styles[i.key], savedDesigns);
                  const { regions } = garment;
                  const neckwear = i.key === "shirt" && tieCollar(garment) ? getTie(details.tie) : null;
                  const finishes = [
                    regions.some((r) => r.kind === "lapel") && (details.contrastLapel ? "Black satin lapel" : "Matching lapel"),
                    regions.some((r) => r.kind === "button") && `${buttonFinish(details.buttonFinish).name} buttons`,
                    i.key === "jacket" && details.lining && `${getLining(details.lining).name} lining`,
                    neckwear && `${neckwear.tie.name} ${neckwear.cut.kind === "bow" ? "bow tie" : "tie"}, ${neckwear.cut.name.toLowerCase()}`,
                  ].filter(Boolean).join(" · ");
                  return (
                  <li key={i.key} className="flex items-start justify-between gap-4 py-3.5 text-[14px] text-ink">
                    <img src={fabric.thumb} alt="" width={40} height={40} className="size-10 shrink-0 border border-ink/10 object-cover" />
                    <div className="min-w-0 flex-1">
                      <span className="block font-medium">{i.label}</span>
                      <span className="block text-[13px]">{fabric.name}</span>
                      {finishes && <span className="block text-[11px] text-slate">{finishes}</span>}
                      <span className="mt-0.5 block text-[11px] text-slate">{i.detail}</span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-[0.3em] text-slate">
                      <span>Rs.</span>
                      <KineticNumber value={i.price} group play duration={0.9} stagger={0.04} />
                    </span>
                  </li>
                  );
                })}
              </ul>

              <p className="mt-5 flex justify-between text-[17px] font-medium tracking-[-0.01em] text-ink">
                <span>Total</span>
                <span className="inline-flex items-center gap-[0.3em]">
                  <span>Rs.</span>
                  <KineticNumber value={total} group play duration={1.1} stagger={0.05} />
                </span>
              </p>
              <p className="mt-2 text-[12px] text-slate">Estimated delivery: {DELIVERY_TEXT}</p>
              {recommendation && (
                <p className="mt-3 border-l-2 border-gold pl-3 text-xs leading-relaxed text-slate">
                  {recommendation.summary}
                </p>
              )}
            </div>

            <div className="shrink-0 space-y-3 border-t border-ink/12 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 [@media(max-height:480px)]:[&>*]:py-3">
              <Link
                href={`/contact?${config}#book`}
                onClick={() => {
                  if (recommendation) setPendingFitProfile(recommendation);
                  onClose();
                }}
                className="block bg-ink py-4 text-center text-[11px] font-medium uppercase tracking-[0.22em] text-ivory transition-colors duration-300 hover:bg-gold hover:text-ink"
              >
                Book a fitting
              </Link>
              <button
                type="button"
                onClick={toggleSaved}
                aria-pressed={saved}
                className="w-full cursor-pointer border border-ink/40 py-4 text-[11px] font-medium uppercase tracking-[0.22em] text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-ivory"
              >
                {saved ? "Saved ✓" : recommendation ? "Save commission & fit profile" : "Save to shortlist"}
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
