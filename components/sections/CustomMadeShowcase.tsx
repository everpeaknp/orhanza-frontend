"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Maximize2, Minimize2 } from "lucide-react";
import { SectionLabel } from "@/components/SectionLabel";
import type { Gender } from "@/lib/custom-made";
import { fabrics } from "@/public/custom-made/manifest.json";

// These cloths have matching model photographs for both cuts.
const cloths = [
  "navy-pure-wool", "charcoal-chalk-stripe", "olive-herringbone",
  "sand-linen", "sky-blue-cotton", "black-wool",
].map(slug => fabrics.find(fabric => fabric.slug === slug)!);

export function CustomMadeShowcase() {
  const [gender, setGender] = useState<Gender>("men");
  const [cloth, setCloth] = useState(cloths[0]);
  const [fullLength, setFullLength] = useState(false);
  const womenswear = gender === "women";
  const model = `/custom-made/models/${womenswear ? "women/" : ""}suit-${cloth.slug}.webp`;

  return (
    <section id="custom-made" aria-labelledby="custom-made-title"
      className="grid scroll-mt-14 bg-white text-ink md:min-h-[clamp(36rem,49vw,50rem)] md:grid-cols-2">
      <div className="relative h-[clamp(17rem,41svh,25rem)] overflow-hidden bg-white md:h-auto">
        <Image
          src={model}
          alt={`${womenswear ? "Women's" : "Men's"} double-breasted suit in ${cloth.name}`}
          width={658}
          height={2226}
          unoptimized
          className={`absolute left-1/2 top-0 h-full w-auto max-w-none origin-top -translate-x-1/2 motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out ${fullLength ? "" : "scale-[1.85]"}`}
        />
        <button type="button" onClick={() => setFullLength(!fullLength)}
          className="absolute top-3 left-4 inline-flex min-h-11 items-center gap-2 text-xs font-medium hover:underline underline-offset-4 md:top-6 md:left-8">
          {fullLength ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
          {fullLength ? "View details" : "Full look"}
        </button>
      </div>

      <div className="flex items-center px-5 py-8 md:px-[5vw] md:py-14 lg:px-[7vw]">
        <div className="w-full max-w-md">
          <SectionLabel label="The suit studio" />
          <h2 id="custom-made-title" className="t-h2 mt-3 md:mt-5">Custom Made</h2>
          <p className="mt-3 max-w-sm text-base leading-relaxed text-ink/70 md:mt-5 md:text-lg">
            Preview six fabrics, then choose the cut, lapels and buttons for a suit made to your measurements.
          </p>

          <div role="group" aria-label="Choose a cut" className="mt-4 flex gap-7 border-b border-ink/15 md:mt-7">
            {(["men", "women"] as const).map(cut => (
              <button key={cut} type="button" aria-pressed={gender === cut} onClick={() => setGender(cut)}
                className="-mb-px min-h-11 border-b-2 border-transparent text-sm font-medium text-ink/60 transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:text-ink">
                {cut === "men" ? "Menswear" : "Womenswear"}
              </button>
            ))}
          </div>
          <p className="mb-3 mt-5 text-sm md:mt-6" aria-live="polite" aria-atomic="true">
            <span className="label-micro mr-3 text-ink/60">Fabric</span>{cloth.name}
          </p>
          <div role="group" aria-label="Preview a fabric" className="grid max-w-[24rem] grid-cols-6 gap-2 lg:gap-3">
            {cloths.map(option => (
              <button key={option.slug} type="button" aria-pressed={cloth === option} aria-label={option.name}
                title={option.name} onClick={() => setCloth(option)}
                className="group aspect-square min-h-11 w-full min-w-0 overflow-hidden outline-offset-[3px] hover:outline-1 hover:outline-ink/40 aria-pressed:outline-1 aria-pressed:outline-ink focus-visible:ring-2 focus-visible:ring-gold">
                <Image src={option.thumb} alt="" width={64} height={64} unoptimized
                  className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-110" />
              </button>
            ))}
          </div>
          <Link
            href={`/custom-made?gender=${gender}&fabric=${cloth.slug}&jacket=milano&pieces=jacket,trousers`}
            className="btn group mt-7 w-full gap-6 bg-ink text-white hover:bg-burgundy md:mt-10 md:w-auto">
            Design your suit
            <ArrowRight size={17} strokeWidth={1.5} aria-hidden className="motion-safe:transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
