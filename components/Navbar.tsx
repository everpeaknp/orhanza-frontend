"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, ShoppingBag, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useShortlist } from "./ShortlistProvider";
import { Wordmark } from "./Wordmark";

const primaryLinks = [
  { label: "Shop", href: "/shop" },
  { label: "Custom Made", href: "/custom-made" },
  { label: "About", href: "/about" },
  { label: "Book a Consultation", href: "/contact" },
];

export function Navbar() {
  const pathname = usePathname();
  const { items, show } = useShortlist();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const updateScroll = () => setScrolled(window.scrollY > 10);
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <>
      <header
        className={`fixed left-0 right-0 top-0 z-50 grid h-14 grid-cols-[1fr_auto_1fr] items-center px-1.5 transition-colors duration-200 sm:px-3 md:px-5 ${
          pathname !== "/" || scrolled
            ? "border-b border-neutral-200 bg-white text-[#1A1A1A]"
            : "border-b border-transparent bg-transparent text-white"
        }`}
      >
        <div className="flex min-w-0 items-center">
          <button
            ref={menuButton}
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="orhanza-navigation-drawer"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex size-11 shrink-0 flex-col items-center justify-center gap-[5px]"
          >
            <span className="h-px w-[18px] bg-current" />
            <span className="h-px w-[18px] bg-current" />
          </button>
          <Link href="/profile" aria-label="User profile" className="grid size-11 place-items-center sm:hidden">
            <UserRound size={18} strokeWidth={1.5} />
          </Link>
        </div>

        <Link
          href="/"
          aria-label="ORHANZA home"
          className="grid min-h-11 place-items-center justify-self-center whitespace-nowrap text-sm font-bold tracking-[0.22em] md:text-base"
        >
          <Wordmark className="h-4 md:h-5" />
        </Link>

        <div className="flex items-center justify-self-end">
          <Link href="/shop" aria-label="Shop" title="Shop" className="grid size-11 place-items-center">
            <ShoppingBag size={18} strokeWidth={1.5} />
          </Link>
          <Link href="/profile" aria-label="User profile" className="hidden size-11 place-items-center sm:grid">
            <UserRound size={18} strokeWidth={1.5} />
          </Link>
          <button
            type="button"
            aria-label={`Open shortlist, ${items.length} items`}
            title="Shortlist"
            onClick={show}
            className="grid size-11 place-items-center"
          >
            <Bookmark size={18} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <div
        className={`fixed inset-0 z-[60] ${
          menuOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        aria-hidden={!menuOpen}
      >
        <button
          type="button"
          tabIndex={menuOpen ? 0 : -1}
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
          className={`absolute inset-0 h-full w-full bg-black/30 transition-opacity duration-300 ${
            menuOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <aside
          data-lenis-prevent
          id="orhanza-navigation-drawer"
          aria-label="Navigation menu"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
          className={`absolute left-0 top-0 flex h-[100dvh] w-[300px] max-w-full flex-col justify-between overflow-y-auto bg-white p-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] text-[#1A1A1A] transition-transform duration-300 sm:w-[340px] ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <button type="button" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} className="grid size-11 place-items-center">
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>

            <nav aria-label="Primary menu" className="mt-8">
              <ul className="space-y-1 text-base font-semibold">
                {primaryLinks.map((link, index) => (
                  <li
                    key={link.label}
                    className={`transition-[opacity,transform] duration-300 ${
                      menuOpen ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0"
                    }`}
                    style={{ transitionDelay: menuOpen ? `${index * 45}ms` : "0ms" }}
                  >
                    <Link
                      href={link.href}
                      aria-current={pathname === link.href ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 origin-left items-center transition-[opacity,transform] duration-300 hover:translate-x-1 hover:scale-[1.05] hover:opacity-60"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="flex gap-4 text-[11px] text-neutral-500">
            <span>Nepal</span>
            <span aria-hidden>|</span>
            <span>English</span>
          </div>
        </aside>
      </div>
    </>
  );
}
