"use client";

/** Loading state: pale silhouette on the left, clean tile grid with a soft shimmer on the right. */
import { motion } from "motion/react";
import { EASE_OUT } from "@/components/motion";
import { ui } from "@/lib/custom-made";

export function Skeleton({ reduce }: { reduce: boolean }) {
  return (
    <motion.div
      aria-hidden
      className="absolute inset-0 z-40 bg-white pt-16 md:grid md:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0.15 : 0.45, ease: EASE_OUT }}
    >
      <div className="flex h-[46svh] items-center justify-center border-b border-ink/10 bg-white md:h-full md:border-b-0 md:border-r">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ui.skeletonSuit} alt="" width={658} height={2226} className="h-[78%] w-auto opacity-15" />
      </div>
      <div className="px-5 pt-8 md:px-10 md:pt-12">
        <div className="cm-shimmer h-9 w-2/3 bg-ink/[0.06]" />
        <div className="mt-7 grid grid-cols-3 gap-x-3 gap-y-6 md:gap-x-4 md:gap-y-7 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i}>
              <div className="cm-shimmer aspect-square bg-ink/[0.06]" />
              <div className="mt-2.5 h-3 w-4/5 bg-ink/[0.05]" />
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
