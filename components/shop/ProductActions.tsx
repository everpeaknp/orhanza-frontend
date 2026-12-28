"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { useShortlist } from "@/components/ShortlistProvider";
import { SizeFinder } from "@/components/shop/SizeFinder";
import { FITS, SIZES } from "@/lib/size";

export function ProductActions({ itemKey, gender }: { itemKey: string; gender: "men" | "women" }) {
  const { has, toggle, show, sizeProfile, productPreferences, setProductPreference } = useShortlist();
  const preference = productPreferences[itemKey] ?? "Regular";
  const [fit, sizeLabel] = preference.split(" · ");
  const selectedSize = sizeLabel?.match(/^Size (\d+)$/)?.[1];
  const saved = has(itemKey);
  const [finding, setFinding] = useState(false);
  const mySize = sizeProfile?.gender === gender ? sizeProfile.size : null;
  // phones: once the inline buttons have scrolled away, keep the two actions in a bar pinned to the bottom
  const actions = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const el = actions.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="mt-6 space-y-6">
      <div>
        <p className="eyebrow text-slate">Preferred fit</p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:flex">
          {FITS.map((f) => (
            <button key={f} onClick={() => setProductPreference(itemKey, sizeLabel ? `${f} · ${sizeLabel}` : f)} aria-pressed={fit === f} className={`min-h-11 border px-2 py-2.5 text-sm transition-colors sm:px-5 ${fit === f ? "border-charcoal bg-charcoal text-ivory" : "border-charcoal/20 hover:border-charcoal"}`}>
              {f}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate">Final fit is refined with your measurements and fittings.</p>
      </div>

      <fieldset>
        <legend className="eyebrow text-slate">Preferred size</legend>
        {sizeLabel && !selectedSize && <p className="mt-2 text-sm">Shortlist size · {sizeLabel}</p>}
        <div className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-8">
          {SIZES.map(size => (
            <button key={size} type="button" aria-label={`Size ${size}${size === mySize ? ", your size" : ""}`} aria-pressed={selectedSize === String(size)} onClick={() => setProductPreference(itemKey, `${fit} · Size ${size}`)} className={`relative min-h-11 border py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${selectedSize === String(size) ? "border-charcoal bg-charcoal text-ivory" : "border-charcoal/20 hover:border-charcoal"}`}>
              {size}
              {size === mySize && <span aria-hidden className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-gold" />}
            </button>
          ))}
          <button type="button" aria-pressed={!selectedSize} onClick={() => setProductPreference(itemKey, fit)} className={`col-span-2 min-h-11 border px-3 py-2 text-sm ${!selectedSize ? "border-charcoal bg-charcoal text-ivory" : "border-charcoal/20"}`}>Not sure</button>
        </div>
        <p className="mt-2 text-xs text-slate">Starting size only. Your tailor will confirm your measurements.</p>
      </fieldset>

      <button type="button" aria-haspopup="dialog" onClick={() => setFinding(true)} className="btn btn-outline min-h-11 !px-5 !py-3">
        {mySize ? `Your size is ${mySize} · See the fit` : "Find my size"}
      </button>
      {finding && (
        <SizeFinder gender={gender} onClose={() => setFinding(false)}
          onSelect={(profile) => setProductPreference(itemKey, `${profile.fit} · Size ${profile.size}`)} />
      )}

      <div ref={actions} className="grid gap-3 sm:grid-cols-2">
        <button onClick={() => { toggle(itemKey); if (!saved) show(); }} className="btn min-h-12 bg-charcoal !px-4 text-center leading-relaxed text-ivory hover:bg-black">
          {saved ? "Remove from shortlist" : "Add to shortlist"}
        </button>
        <Link href="/#book" className="btn btn-outline min-h-12 !px-4 text-center leading-relaxed">Book a Consultation</Link>
      </div>

      {mounted && createPortal(
        <div inert={!stuck} aria-hidden={!stuck} className={`fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-black/10 bg-white/95 px-[1.1rem] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-500 ease-out lg:hidden ${stuck ? "translate-y-0" : "translate-y-full"}`}>
          <button onClick={() => { toggle(itemKey); if (!saved) show(); }} className="btn min-h-12 flex-[2] bg-charcoal !px-2 text-ivory">{saved ? "Remove" : "Add to shortlist"}</button>
          <Link href="/#book" className="btn btn-outline h-12 flex-1">Book</Link>
        </div>
      , document.body)}
    </div>
  );
}
