"use client";

/** Compact fabric picker: 4-column compact square swatches (photographic, CMS uploaded, procedural stripe/check, and custom solid colour). */
import type { KeyboardEvent } from "react";
import { formatNpr, type Fabric } from "@/lib/custom-made";
import { prepareTexture } from "./GarmentCanvas";

type Swatch = Pick<Fabric, "slug" | "name" | "hex" | "image" | "thumb" | "kind"> & { priceNpr?: number; note?: string };

export function FabricGrid({
  fabrics,
  selected,
  onSelect,
  label = "Fabrics",
}: {
  label?: string;
  fabrics: Swatch[];
  selected: string;
  onSelect: (slug: string) => void;
}) {
  const roving = fabrics.some((f) => f.slug === selected) ? selected : fabrics[0]?.slug;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const cols = getComputedStyle(e.currentTarget).gridTemplateColumns.split(" ").length || 4;
    const step =
      e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" ? -cols : e.key === "ArrowDown" ? cols : 0;
    if (!step) return;
    const tiles = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-tile]"));
    const i = tiles.indexOf(document.activeElement as HTMLButtonElement);
    const next = tiles[i + step];
    if (i < 0 || !next) return;
    e.preventDefault();
    next.focus();
  }

  return (
    <div role="group" aria-label={label} onKeyDown={onKeyDown} className="grid grid-cols-4 gap-x-2 gap-y-3.5">
      {fabrics.map((f, i) => {
        const on = f.slug === selected;
        const note = f.note ?? (f.priceNpr === undefined ? "" : formatNpr(f.priceNpr));
        return (
          <button
            key={f.slug}
            data-tile
            type="button"
            aria-pressed={on}
            aria-label={`${f.name}, ${note}`}
            tabIndex={f.slug === roving ? 0 : -1}
            onClick={() => onSelect(f.slug)}
            onPointerEnter={() => {
              if (f.image) void prepareTexture(f.image);
            }}
            className="group/t cursor-pointer text-left focus-visible:outline-none"
          >
            <span
              className={`relative block aspect-square overflow-hidden bg-[#E7E1D6] outline outline-1 outline-offset-[2px] transition-[outline-color] duration-300 group-focus-visible/t:outline-gold ${
                on ? "outline-ink" : "outline-transparent group-hover/t:outline-ink/35"
              }`}
              style={{ backgroundColor: f.hex }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.thumb}
                alt=""
                width={110}
                height={110}
                loading={i < 8 ? "eager" : "lazy"}
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-500 group-hover/t:scale-[1.05]"
              />
              {f.kind === "upload" && (
                <span className="absolute bottom-0.5 left-0.5 bg-white/90 px-1 py-px text-[8px] font-medium uppercase tracking-[0.1em] text-ink">
                  CMS
                </span>
              )}
              {on && (
                <span aria-hidden className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center bg-ink text-ivory">
                  <svg viewBox="0 0 12 12" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square">
                    <path d="M2.5 6.3 5 8.8l4.5-5.2" />
                  </svg>
                </span>
              )}
            </span>
            <span className="cm-name mt-1.5 block truncate text-[11px] font-medium leading-tight text-ink transition-colors duration-300">
              {f.name}
            </span>
            <span className="mt-0.5 block text-[10px] leading-tight text-slate">{note}</span>
          </button>
        );
      })}
    </div>
  );
}
