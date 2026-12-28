export const SIZES = Array.from({ length: 16 }, (_, i) => 25 + i); // 25 → 40
export const FITS = ["Slim", "Regular", "Classic"] as const;
export type Fit = (typeof FITS)[number];

/** -1 slimmer than average, 0 average, 1 fuller */
export type Build = -1 | 0 | 1;
export type SizeAnswers = {
  gender: "men" | "women";
  height: number; // cm
  weight: number; // kg
  chest: Build;
  stomach: Build;
  hips: Build;
  fit: Fit;
};
/** What a visitor told the size finder and the size they chose. Kept on their device only. */
export type SizeProfile = SizeAnswers & { size: number };

const clampSize = (n: number) => Math.min(40, Math.max(25, n));

/*
 * The numbers in this file are rules of thumb, not a tailoring chart: tune them against real fittings.
 * An "average build" anchor per gender (men 175 cm / 70 kg → 32, women 163 cm / 58 kg → 28), then heavier goes up and
 * taller (leaner) goes down. A fuller or slimmer chest, stomach or hips moves that area by SHAPE sizes; the fit adds or
 * removes room everywhere.
 */
const SHAPE = 1.2;
const ROOM: Record<Fit, number> = { Slim: -0.7, Regular: 0, Classic: 0.7 };
const WEIGHTS = { chest: 0.45, stomach: 0.35, hips: 0.2 };

function averageSize(gender: "men" | "women", heightCm: number, weightKg: number) {
  const [base, height, weight, perKg] = gender === "men" ? [32, 175, 70, 0.22] : [28, 163, 58, 0.25];
  return base + (weightKg - weight) * perKg - (heightCm - height) * 0.05;
}

/** Starting-size estimate from height and weight alone. */
export function suggestSize(gender: "men" | "women", heightCm: number, weightKg: number): number {
  return Math.round(clampSize(averageSize(gender, heightCm, weightKg)));
}

/** Best size from all the answers. `exact` can fall between two sizes, or outside the range we offer. */
export function recommendSize(a: SizeAnswers) {
  const shape = SHAPE * (WEIGHTS.chest * a.chest + WEIGHTS.stomach * a.stomach + WEIGHTS.hips * a.hips);
  const exact = averageSize(a.gender, a.height, a.weight) + shape + ROOM[a.fit];
  const size = Math.round(clampSize(exact));
  const off = exact - size;
  return {
    exact,
    size,
    outside: exact < 24.5 || exact > 40.5,
    /** the neighbouring size, when it would fit almost as well */
    between: Math.abs(off) > 0.3 && Math.abs(off) <= 0.5 ? SIZES.find((s) => s === size + Math.sign(off)) ?? null : null,
  };
}

export type FitArea = { area: string; /** in sizes: below 0 is too small, above 0 too big */ off: number; label: string };

/** How one size would sit on this body, area by area, against the fit they asked for. */
export function fitAt(a: SizeAnswers, size: number): { areas: FitArea[]; match: number } {
  const wanted = averageSize(a.gender, a.height, a.weight) + ROOM[a.fit];
  const word = (off: number, [less, more]: [string, string]) => (Math.abs(off) < 1 ? "Ideal" : off < 0 ? less : more);
  const chest = size - wanted - SHAPE * a.chest;
  const stomach = size - wanted - SHAPE * a.stomach;
  const hips = size - wanted - SHAPE * a.hips;
  const length = (size - recommendSize(a).exact) * 0.5;
  const room: [string, string] = ["Snug", "Roomy"];
  const miss = Math.abs(chest) * WEIGHTS.chest + Math.abs(stomach) * WEIGHTS.stomach + Math.abs(hips) * WEIGHTS.hips;
  return {
    areas: [
      { area: a.gender === "men" ? "Chest" : "Bust", off: chest, label: word(chest, room) },
      { area: "Waist", off: stomach, label: word(stomach, room) },
      { area: "Hips", off: hips, label: word(hips, room) },
      { area: "Length", off: length, label: word(length, ["Shorter", "Longer"]) },
    ],
    match: Math.max(5, Math.round(100 - miss * 11)),
  };
}

export function isSizeProfile(value: unknown): value is SizeProfile {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<SizeProfile>;
  const build = (n: unknown) => n === -1 || n === 0 || n === 1;
  return (v.gender === "men" || v.gender === "women") &&
    typeof v.height === "number" && v.height >= 130 && v.height <= 220 &&
    typeof v.weight === "number" && v.weight >= 35 && v.weight <= 160 &&
    build(v.chest) && build(v.stomach) && build(v.hips) &&
    FITS.includes(v.fit as Fit) && SIZES.includes(v.size as number);
}
