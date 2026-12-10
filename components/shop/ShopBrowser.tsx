"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { genders, occasions, shopProducts, shopTypes, type Gender, type Occasion, type ShopType } from "@/lib/shop";
import { ShopCard } from "./ShopCard";

type Props = { initial?: { gender?: string; occasion?: string; type?: string } };

const filterOption = (on: boolean) =>
  `min-h-11 w-full border-l-2 px-3 py-2 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? "border-ink bg-ink/[0.04] text-ink" : "border-transparent text-slate hover:border-ink/25 hover:bg-ink/[0.02] hover:text-ink"}`;

export function ShopBrowser({ initial }: Props) {
  const [gender, setGender] = useState<Gender | "all">(genders.some((g) => g.slug === initial?.gender) ? (initial!.gender as Gender) : "all");
  const [occasion, setOccasion] = useState<Occasion | "all">(occasions.find((o) => o.toLowerCase() === initial?.occasion?.toLowerCase()) ?? "all");
  const [type, setType] = useState<ShopType | "all">(shopTypes.find((t) => t.toLowerCase() === initial?.type?.toLowerCase()) ?? "all");

  const list = useMemo(
    () => shopProducts.filter((p) => (gender === "all" || p.gender === gender) && (occasion === "all" || p.occasion === occasion) && (type === "all" || p.type === type)),
    [gender, occasion, type],
  );
  const dirty = gender !== "all" || occasion !== "all" || type !== "all";

  const sync = (g: string, o: string, t: string) => {
    const q = new URLSearchParams();
    if (g !== "all") q.set("gender", g);
    if (o !== "all") q.set("occasion", o.toLowerCase());
    if (t !== "all") q.set("type", t.toLowerCase());
    window.history.replaceState(null, "", q.size ? `/shop?${q}` : "/shop");
  };
  const pick = {
    gender: (v: Gender | "all") => { setGender(v); sync(v, occasion, type); },
    occasion: (v: Occasion | "all") => { setOccasion(v); sync(gender, v, type); },
    type: (v: ShopType | "all") => { setType(v); sync(gender, occasion, v); },
  };
  const reset = () => { setGender("all"); setOccasion("all"); setType("all"); sync("all", "all", "all"); };

  return (
    <div className="grid gap-x-12 lg:grid-cols-[220px_minmax(0,1fr)]">
      {/* Men / Women  +  link to the configurator */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:col-span-2 border-b border-black/10 pb-6">
<p className="text-[11px] uppercase tracking-[0.2em] text-slate">The collection</p>
      <Link href="/custom-made" className="btn btn-outline shrink-0 !px-4 !py-2.5 text-xs sm:!px-5 sm:!py-3 sm:text-sm">Custom made <span aria-hidden>→</span></Link>
      </div>

      {/* Responsive filters: left sidebar on desktop, stacked on mobile. */}
      <aside aria-label="Shop filters" className="mt-6 flex flex-col gap-7 border-t border-black/10 py-6 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-2 lg:self-start">
        <h2 className="text-[11px] uppercase tracking-[0.2em]">Filter by</h2>
        <div role="group" aria-labelledby="shop-collection-label" className="flex flex-col gap-1">
          <span id="shop-collection-label" className="label-micro mb-2 text-slate">Collection</span>
          {([{ slug: "all", label: "All pieces" }, ...genders] as const).map((g) => (
            <button type="button" key={g.slug} aria-pressed={gender === g.slug} onClick={() => pick.gender(g.slug)} className={filterOption(gender === g.slug)}>{g.label}</button>
          ))}
        </div>
        <div className="flex flex-col items-stretch gap-1">
          <span className="label-micro mb-2 w-full text-slate">Occasion</span>
          {(["all", ...occasions] as const).map((o) => (
            <button key={o} onClick={() => pick.occasion(o)} aria-pressed={occasion === o} className={filterOption(occasion === o)}>{o === "all" ? "All" : o}</button>
          ))}
        </div>
        <div className="flex flex-col items-stretch gap-1">
          <span className="label-micro mb-2 w-full text-slate">Type</span>
          {(["all", ...shopTypes] as const).map((t) => (
            <button key={t} onClick={() => pick.type(t)} aria-pressed={type === t} className={filterOption(type === t)}>{t === "all" ? "All" : t}</button>
          ))}
        </div>
        <div className="flex flex-col items-start gap-3 border-t border-ink/10 pt-5 text-xs text-slate">
          <span aria-live="polite">{list.length} {list.length === 1 ? "piece" : "pieces"}</span>
          {dirty && <button onClick={reset} className="font-medium text-charcoal underline-offset-4 hover:underline">Clear filters</button>}
        </div>
      </aside>

      <motion.div layout className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-10 lg:col-start-2 lg:row-start-2 xl:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {list.map((p, i) => (
            <motion.div key={p.slug} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
              <ShopCard product={p} priority={i < 4} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
      {list.length === 0 && (
        <p className="my-16 text-center text-slate lg:col-start-2">Nothing matches those filters. <button onClick={reset} className="font-medium text-charcoal underline underline-offset-4">Clear filters</button></p>
      )}
    </div>
  );
}
