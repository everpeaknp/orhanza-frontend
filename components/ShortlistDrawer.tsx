"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { resolveSaved, type Saved } from "@/lib/saved";
import { useLenis } from "@/lib/lenis";
import { useShortlist } from "./ShortlistProvider";

/** One saved list — pieces to talk through at your consultation. */
export function ShortlistDrawer() {
  const { items, fitProfiles, open, setOpen, remove, clear, productPreferences } = useShortlist();
  const lenis = useLenis();

  useEffect(() => {
    if (!open) return;
    if (lenis) {
      lenis.stop();
      return () => lenis.start();
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open, lenis]);

  const products = items.map(resolveSaved).filter(Boolean) as Saved[];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-charcoal/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.aside
            role="dialog"
            aria-label="Your shortlist"
            className="fixed right-0 top-0 z-[61] flex h-dvh w-full max-w-[440px] flex-col bg-white shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 260, damping: 32 }}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-charcoal/10 px-5 py-2 sm:py-4">
              <h2 className="text-2xl font-bold tracking-[-0.03em]">
                Your Shortlist <span className="ml-1 text-sm font-medium text-slate">{products.length}</span>
              </h2>
              <button onClick={() => setOpen(false)} aria-label="Close" className="grid size-11 place-items-center text-xl">✕</button>
            </div>

            <div data-lenis-prevent className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2">
              {products.length === 0 ? (
                <p className="mt-10 text-center text-slate">Your shortlist is empty.<br />Save pieces you’d like to discuss at your consultation.</p>
              ) : (
                <ul className="divide-y divide-charcoal/10">
                  {products.map((p) => (
                    <li key={p.key} className="flex gap-4 py-4">
                      <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-field">
                        <Image
                          src={p.image}
                          alt={p.name}
                          fill
                          sizes="80px"
                          unoptimized={p.image.startsWith("data:") || p.image.startsWith("/api/")}
                          className="object-cover"
                          style={{ objectPosition: p.position }}
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between [overflow-wrap:anywhere]">
                        <div>
                          <Link href={p.href} onClick={() => setOpen(false)} className="font-medium hover:underline">{p.name}</Link>
                          <p className="mt-1 text-sm text-slate">Made to measure</p>
                          {productPreferences[p.key] && <p className="mt-1 text-sm text-slate">{productPreferences[p.key]}</p>}
                          {fitProfiles[p.key] && (
                            <p className="mt-2 text-xs leading-relaxed text-slate">
                              Fit suggestion: <span className="font-medium text-charcoal">{fitProfiles[p.key].baseSize}</span>
                            </p>
                          )}
                        </div>
                        <button onClick={() => remove(p.key)} className="min-h-11 self-start text-sm text-slate underline-offset-4 hover:underline">Remove</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {products.length > 0 && (
              <div className="shrink-0 border-t border-charcoal/10 px-5 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                <Link
                  href="/#book"
                  onClick={() => setOpen(false)}
                  className="block rounded-[10px] bg-charcoal py-3.5 text-center text-sm font-medium text-ivory transition-opacity hover:opacity-90"
                >
                  Book a Consultation
                </Link>
                <button onClick={clear} className="min-h-11 w-full text-sm text-slate hover:underline">Clear shortlist</button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
