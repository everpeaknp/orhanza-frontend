"use client";

import Image from "next/image";
import { Bookmark } from "lucide-react";
import Link from "next/link";
import { useShortlist } from "@/components/ShortlistProvider";
import { genderLabel, type ShopProduct } from "@/lib/shop";

export function ShopCard({ product, priority = false, size }: { product: ShopProduct; priority?: boolean; /** the visitor's own size, to show on the card */ size?: number }) {
  const { has, toggle } = useShortlist();
  const saved = has(product.key);
  const href = `/shop/${product.slug}`;

  return (
    <article className="group">
      <div className="relative aspect-[3/4] overflow-hidden bg-[#F4F4F4]">
        <Image src={product.image} alt={product.name} fill priority={priority}
          sizes="(min-width:1280px) 25vw, (min-width:1024px) 35vw, 50vw"
          className="object-contain p-[7%] transition-transform duration-700 ease-out group-hover:scale-[1.06] group-focus-within:scale-[1.06] motion-reduce:transform-none" />
        <Link href={href} aria-label={product.name} className="absolute inset-0 z-10" />
        <button type="button" onClick={() => toggle(product.key)} aria-pressed={saved} aria-label={`Add to shortlist — ${product.name}`}
          className="absolute right-0 top-0 z-20 grid size-11 place-items-center sm:inset-x-3 sm:bottom-3 sm:top-auto sm:w-auto sm:bg-white/95 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-charcoal transition-all duration-500 hover:bg-charcoal hover:text-white md:[@media(hover:hover)]:translate-y-[130%] md:[@media(hover:hover)]:group-hover:translate-y-0 group-focus-within:!translate-y-0">
          <Bookmark aria-hidden size={18} className="sm:hidden" fill={saved ? "currentColor" : "none"} />
          <span className="hidden sm:block">{saved ? "Shortlisted" : "Add to shortlist"}</span>
        </button>
      </div>
      <div className="mt-4">
        <Link href={href} className="block text-[15px] leading-snug hover:underline">{product.name}</Link>
        <p className="mt-1 text-[13px] text-[#666666]">{genderLabel(product.gender)} &middot; {product.type} &middot; {product.occasion}</p>
        {size && <p className="mt-1 flex items-center gap-1.5 text-[13px]"><span aria-hidden className="size-1.5 rounded-full bg-gold" />Made in your size {size}</p>}
      </div>
    </article>
  );
}
