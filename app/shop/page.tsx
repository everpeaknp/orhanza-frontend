import type { Metadata } from "next";
import { ShopBrowser } from "@/components/shop/ShopBrowser";

export const metadata: Metadata = {
  title: "Shop — Made-to-Measure Suits, Coats & Blazers for Men and Women",
  description: "Browse Orhanza’s made-to-measure suits, overcoats, blazers and pantsuits for men and women. Filter by occasion and type, then book a fitting in Jhamsikhel, Kathmandu.",
  alternates: { canonical: "/shop" },
};

type Props = { searchParams: Promise<{ gender?: string; occasion?: string; type?: string; size?: string }> };

export default async function ShopPage({ searchParams }: Props) {
  const initial = await searchParams;
  return (
    <section className="container-x pb-14 pt-22 md:pb-24 md:pt-28" aria-labelledby="shop-h">
      <header className="mb-4 border-b border-ink/10 pb-5 md:mb-12 md:pb-10">
        <p className="mb-4 text-[10px] uppercase tracking-[0.22em] text-slate">The Orhanza wardrobe</p>
        <h1 id="shop-h" className="h-soft">Selected pieces</h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-slate">Considered silhouettes, made to your measure. Explore tailoring for every occasion.</p>
      </header>
      <ShopBrowser initial={initial} />
    </section>
  );
}
