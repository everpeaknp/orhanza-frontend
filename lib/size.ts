export const SIZES = Array.from({ length: 16 }, (_, i) => 25 + i); // 25 → 40

/**
 * Starting-size estimate from height and weight. An "average build" anchor per gender
 * (men 175 cm / 70 kg → 32, women 163 cm / 58 kg → 28), then heavier goes up and taller (leaner) goes down.
 * The numbers are a rule of thumb, not a tailoring chart: tune them against real fittings.
 */
export function suggestSize(gender: "men" | "women", heightCm: number, weightKg: number): number {
  const [base, height, weight, perKg] = gender === "men" ? [32, 175, 70, 0.22] : [28, 163, 58, 0.25];
  const raw = base + (weightKg - weight) * perKg - (heightCm - height) * 0.05;
  return Math.min(40, Math.max(25, Math.round(raw)));
}
