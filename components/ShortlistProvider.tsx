"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isFitRecommendation, type FitRecommendation } from "@/lib/fit-advisor";

type Ctx = {
  productPreferences: Record<string, string>;
  setProductPreference: (key: string, preference: string) => void;
  items: string[];
  fitProfiles: Record<string, FitRecommendation>;
  pendingFitProfile: FitRecommendation | null;
  has: (key: string) => boolean;
  toggle: (key: string) => void;
  setFitProfile: (key: string, profile: FitRecommendation) => void;
  setPendingFitProfile: (profile: FitRecommendation | null) => void;
  remove: (key: string) => void;
  clear: () => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  /** open the shortlist drawer */
  show: () => void;
};

const ShortlistContext = createContext<Ctx | null>(null);
const KEY = "orhanza-shortlist";
const FIT_PROFILES_KEY = "orhanza-fit-profiles";
const PREFERENCES_KEY = "orhanza-product-preferences";
const OLD_FAV_KEY = "orhanza-favourites"; // retired — anything saved there is folded into the shortlist

export function ShortlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<string[]>([]);
  const [fitProfiles, setFitProfiles] = useState<Record<string, FitRecommendation>>({});
  const [pendingFitProfile, setPendingFitProfile] = useState<FitRecommendation | null>(null);
  const [open, setOpen] = useState(false);
  const [productPreferences, setProductPreferences] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? "{}");
      if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        setProductPreferences(Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length <= 80)));
      }
    } catch {}
    try {
      const list: string[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      const old: string[] = JSON.parse(localStorage.getItem(OLD_FAV_KEY) ?? "[]");
      const merged = Array.from(new Set([...list, ...old]));
      setItems(merged);
      if (old.length) {
        localStorage.setItem(KEY, JSON.stringify(merged));
        localStorage.removeItem(OLD_FAV_KEY);
      }
    } catch {}
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(FIT_PROFILES_KEY) ?? "{}");
      if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        setFitProfiles(
          Object.fromEntries(
            Object.entries(stored).filter((entry): entry is [string, FitRecommendation] =>
              isFitRecommendation(entry[1]),
            ),
          ),
        );
      }
    } catch {}
  }, []);

  const setProductPreference = useCallback((key: string, preference: string) => {
    const next = { ...productPreferences, [key]: preference };
    setProductPreferences(next);
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(next)); } catch {}
  }, [productPreferences]);

  const persist = useCallback((next: string[]) => {
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const persistFitProfiles = useCallback((next: Record<string, FitRecommendation>) => {
    setFitProfiles(next);
    try {
      localStorage.setItem(FIT_PROFILES_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const toggle = useCallback((key: string) => {
    const removing = items.includes(key);
    persist(removing ? items.filter((item) => item !== key) : [...items, key]);
    if (removing && fitProfiles[key]) {
      const next = { ...fitProfiles };
      delete next[key];
      persistFitProfiles(next);
    }
  }, [fitProfiles, items, persist, persistFitProfiles]);

  const remove = useCallback((key: string) => {
    persist(items.filter((item) => item !== key));
    if (fitProfiles[key]) {
      const next = { ...fitProfiles };
      delete next[key];
      persistFitProfiles(next);
    }
  }, [fitProfiles, items, persist, persistFitProfiles]);

  const setFitProfile = useCallback((key: string, profile: FitRecommendation) => {
    persistFitProfiles({ ...fitProfiles, [key]: profile });
  }, [fitProfiles, persistFitProfiles]);

  const clear = useCallback(() => {
    persist([]);
    persistFitProfiles({});
  }, [persist, persistFitProfiles]);

  const value = useMemo<Ctx>(
    () => ({
      productPreferences,
      setProductPreference,
      items,
      fitProfiles,
      pendingFitProfile,
      open,
      setOpen,
      has: (s) => items.includes(s),
      toggle,
      setFitProfile,
      setPendingFitProfile,
      remove,
      clear,
      show: () => setOpen(true),
    }),
    [items, fitProfiles, pendingFitProfile, open, toggle, setFitProfile, remove, clear, productPreferences, setProductPreference],
  );

  return <ShortlistContext.Provider value={value}>{children}</ShortlistContext.Provider>;
}

export const useShortlist = () => {
  const ctx = useContext(ShortlistContext);
  if (!ctx) throw new Error("useShortlist must be used inside <ShortlistProvider>");
  return ctx;
};
