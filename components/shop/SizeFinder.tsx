"use client";

import { useEffect, useRef, useState } from "react";
import { BodyFigure } from "@/components/shop/BodyFigure";
import { cmToFeetInches, kgToLbs } from "@/lib/fit-advisor";
import { useLenis } from "@/lib/lenis";
import { suggestSize } from "@/lib/size";

/** "Find my size": a side panel with height + weight sliders, a figure that follows them, and a suggested size. */
export function SizeFinder({ gender, onSize }: { gender: "men" | "women"; onSize: (size: number) => void }) {
  // a native modal <dialog> gives focus trapping, Escape to close and focus return for free
  const dialog = useRef<HTMLDialogElement>(null);
  const lenis = useLenis();
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState(gender === "men" ? 175 : 163);
  const [weight, setWeight] = useState(gender === "men" ? 70 : 58);
  const size = suggestSize(gender, height, weight);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    lenis?.stop();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { lenis?.start(); document.documentElement.style.overflow = overflow; };
  }, [open, lenis]);

  const close = () => dialog.current?.close();
  const sliders = [
    { label: "Height", value: height, set: setHeight, min: 130, max: 220, text: `${height} cm · ${cmToFeetInches(height)}` },
    { label: "Weight", value: weight, set: setWeight, min: 35, max: 160, text: `${weight} kg · ${kgToLbs(weight)} lb` },
  ];

  return (
    <div>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="btn btn-outline min-h-11 !px-5 !py-3">
        Find my size
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="size-title"
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="size-drawer"
      >
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-charcoal/10 px-5 py-2">
            <h2 id="size-title" className="text-2xl">Find my size</h2>
            <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center text-xl">✕</button>
          </div>

          <div data-lenis-prevent className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 py-4">
            <div className="min-h-56 flex-1 bg-card py-3">
              <BodyFigure gender={gender} heightCm={height} weightKg={weight} />
            </div>

            {sliders.map((s) => (
              <label key={s.label} className="mt-4 block">
                <span className="flex justify-between text-sm"><span>{s.label}</span><span>{s.text}</span></span>
                <input type="range" min={s.min} max={s.max} value={s.value} aria-valuetext={s.text} onChange={(e) => s.set(Number(e.target.value))} className="mt-1 h-11 w-full accent-gold" />
              </label>
            ))}
          </div>

          <div className="shrink-0 border-t border-charcoal/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <p role="status" className="flex items-baseline justify-between"><span className="text-sm text-slate">Suggested size</span><span className="text-3xl">{size}</span></p>
            <button type="button" onClick={() => { onSize(size); close(); }} className="btn mt-2 w-full bg-charcoal text-ivory hover:bg-black">Use size {size}</button>
            <p className="mt-2 text-xs text-slate">An estimate. Your tailor will confirm your measurements.</p>
          </div>
        </div>
      </dialog>
    </div>
  );
}
