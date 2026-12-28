"use client";

import { AnimatePresence, motion } from "motion/react";
import { Pencil, Ruler, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { genders, occasions, shopProducts, shopTypes, type Gender, type Occasion, type ShopType } from "@/lib/shop";
import { useShortlist } from "@/components/ShortlistProvider";
import { ShopCard } from "./ShopCard";
import { SizeFinder } from "./SizeFinder";

type Props = { initial?: { gender?: string; occasion?: string; type?: string; size?: string } };

const filterOption = (on: boolean) =>
  `min-h-11 border px-3 py-2 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:w-full lg:border-0 lg:border-l-2 lg:text-left ${on ? "border-ink bg-ink/[0.04] text-ink" : "border-ink/15 text-slate hover:border-ink/25 hover:bg-ink/[0.02] hover:text-ink lg:border-transparent"}`;

export function ShopBrowser({ initial }: Props) {
  const [gender, setGender] = useState<Gender | "all">(genders.some((g) => g.slug === initial?.gender) ? (initial!.gender as Gender) : "all");
  const [occasion, setOccasion] = useState<Occasion | "all">(occasions.find((o) => o.toLowerCase() === initial?.occasion?.toLowerCase()) ?? "all");
  const [type, setType] = useState<ShopType | "all">(shopTypes.find((t) => t.toLowerCase() === initial?.type?.toLowerCase()) ?? "all");

  // Every piece is made to order in every size, so "in my size" opens their collection and puts their size on each piece.
  const { sizeProfile } = useShortlist();
  const [sizeOn, setSizeOn] = useState(initial?.size === "mine");
  const [finding, setFinding] = useState(false);
  const inMySize = sizeOn && !!sizeProfile && gender === sizeProfile.gender;

  const list = useMemo(
    () => shopProducts.filter((p) => (gender === "all" || p.gender === gender) && (occasion === "all" || p.occasion === occasion) && (type === "all" || p.type === type)),
    [gender, occasion, type],
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = [gender, occasion, type].filter(value => value !== "all").length;
  const resultCount = `${list.length} ${list.length === 1 ? "piece" : "pieces"}`;

  const sync = (g: string, o: string, t: string, mine = inMySize && g === gender) => {
    const q = new URLSearchParams();
    if (g !== "all") q.set("gender", g);
    if (o !== "all") q.set("occasion", o.toLowerCase());
    if (t !== "all") q.set("type", t.toLowerCase());
    if (mine) q.set("size", "mine");
    window.history.replaceState(null, "", q.size ? `/shop?${q}` : "/shop");
  };
  const pick = {
    gender: (v: Gender | "all") => { setGender(v); setSizeOn(false); sync(v, occasion, type, false); },
    occasion: (v: Occasion | "all") => { setOccasion(v); sync(gender, v, type); },
    type: (v: ShopType | "all") => { setType(v); sync(gender, occasion, v); },
  };
  const reset = () => { setGender("all"); setOccasion("all"); setType("all"); setSizeOn(false); sync("all", "all", "all", false); };
  const showMySize = (on: boolean, mine = sizeProfile?.gender) => {
    const g = on && mine ? mine : gender;
    setGender(g);
    setSizeOn(on);
    sync(g, occasion, type, on);
  };

  return (
    <div className="grid gap-x-12 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-4 lg:col-span-2 lg:pb-6">
        <p className="hidden text-[11px] uppercase tracking-[0.2em] text-slate lg:block">The collection</p>
        <button type="button" aria-expanded={filtersOpen} aria-controls="shop-filters" onClick={() => setFiltersOpen(!filtersOpen)}
          className="flex min-h-11 items-center gap-2 text-sm font-medium lg:hidden">
          <SlidersHorizontal size={16} aria-hidden />
          Filters{filterCount > 0 && ` (${filterCount})`}
        </button>
        {sizeProfile ? (
          <div className="order-last flex w-full items-center justify-between gap-1 sm:order-none sm:ml-auto sm:w-auto">
            <button type="button" role="switch" aria-checked={inMySize} onClick={() => showMySize(!inMySize)}
              className="flex min-h-11 items-center gap-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ink">
              In my size {sizeProfile.size}
              <span aria-hidden className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${inMySize ? "bg-ink" : "bg-ink/20"}`}>
                <span className={`size-4 rounded-full bg-white transition-transform ${inMySize ? "translate-x-4" : ""}`} />
              </span>
            </button>
            <button type="button" aria-haspopup="dialog" aria-label="Edit my size" onClick={() => setFinding(true)} className="grid size-11 place-items-center text-slate hover:text-ink">
              <Pencil size={15} aria-hidden />
            </button>
          </div>
        ) : (
          <button type="button" aria-haspopup="dialog" onClick={() => setFinding(true)} className="order-last flex min-h-11 w-full items-center gap-2 text-sm sm:order-none sm:ml-auto sm:w-auto sm:px-2 underline-offset-4 hover:underline">
            <Ruler size={16} aria-hidden /> Find my size
          </button>
        )}
        <Link href="/custom-made" className="btn btn-outline min-h-11 shrink-0 !px-3 !py-2.5 sm:!px-5 sm:!py-3">Custom made <span aria-hidden>→</span></Link>
      </div>

      <aside id="shop-filters" aria-label="Shop filters" className={`${filtersOpen ? "flex" : "hidden"} flex-col gap-5 border-b border-ink/10 py-5 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-2 lg:mt-6 lg:flex lg:self-start lg:gap-7 lg:border-t lg:border-b-0 lg:py-6`}>
        <h2 className="hidden text-[11px] uppercase tracking-[0.2em] lg:block">Filter by</h2>
        <div role="group" aria-labelledby="shop-collection-label" className="flex flex-wrap gap-1.5 lg:flex-col">
          <span id="shop-collection-label" className="label-micro mb-1 w-full text-slate">Collection</span>
          {([{ slug: "all", label: "All pieces" }, ...genders] as const).map((g) => (
            <button type="button" key={g.slug} aria-pressed={gender === g.slug} onClick={() => pick.gender(g.slug)} className={filterOption(gender === g.slug)}>{g.label}</button>
          ))}
        </div>
        <div role="group" aria-labelledby="shop-occasion-label" className="flex flex-wrap gap-1.5 lg:flex-col">
          <span id="shop-occasion-label" className="label-micro mb-1 w-full text-slate">Occasion</span>
          {(["all", ...occasions] as const).map((o) => (
            <button key={o} onClick={() => pick.occasion(o)} aria-pressed={occasion === o} className={filterOption(occasion === o)}>{o === "all" ? "All" : o}</button>
          ))}
        </div>
        <div role="group" aria-labelledby="shop-type-label" className="flex flex-wrap gap-1.5 lg:flex-col">
          <span id="shop-type-label" className="label-micro mb-1 w-full text-slate">Type</span>
          {(["all", ...shopTypes] as const).map((t) => (
            <button key={t} onClick={() => pick.type(t)} aria-pressed={type === t} className={filterOption(type === t)}>{t === "all" ? "All" : t}</button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 text-sm lg:flex-col lg:items-start lg:border-t lg:border-ink/10 lg:pt-5 lg:text-xs">
          <span aria-live="polite" className="hidden text-slate lg:block">{resultCount}</span>
          <button type="button" onClick={() => setFiltersOpen(false)} className="btn min-h-11 bg-ink text-white lg:!hidden">
            Show <span aria-live="polite">{resultCount}</span>
          </button>
          {filterCount > 0 && <button onClick={reset} className="min-h-11 font-medium text-charcoal underline-offset-4 hover:underline">Clear filters</button>}
        </div>
      </aside>

      <motion.div className="relative mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-10 lg:col-start-2 lg:row-start-2 xl:grid-cols-3">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((p, i) => (
            <motion.div key={p.slug} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
              <ShopCard product={p} priority={i < 4} size={inMySize ? sizeProfile.size : undefined} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
      {finding && (
        <SizeFinder gender={gender === "all" ? sizeProfile?.gender ?? "men" : gender} anyGender onClose={() => setFinding(false)}
          onSelect={(profile) => showMySize(true, profile.gender)} />
      )}
      {list.length === 0 && (
        <p className="my-16 text-center text-slate lg:col-start-2">Nothing matches those filters. <button onClick={reset} className="font-medium text-charcoal underline underline-offset-4">Clear filters</button></p>
      )}
    </div>
  );
}
