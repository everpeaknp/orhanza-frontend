import type { Gender, PieceKey } from "./custom-made";
import type { GarmentTemplate } from "./garments";

// Measurements on the same 400 × 400 photo grid as the ghost model openings.
// The studio photos have different margins on the two sides of the garment.
const centers: Record<string, number> = {
  havana: 180, milano: 182, roma: 186,
  "peak-four": 193, "notch-three": 173, "double-breasted": 185,
  "side-adjuster": 174, "belt-loop": 181, pleated: 179,
  "spread-collar": 200, "button-down": 200, "mandarin-collar": 200,
};

// Side seam intake at each height, from shoulders to hem (waist to ankle
// for trousers). Negative intake adds room at the hip.
type Profile = [height: number, intake: number][];
const profiles: Record<PieceKey, Profile> = {
  jacket: [[65, 12], [147, 2], [220, 15], [315, -6]],
  waistcoat: [[52, 14], [155, 2], [250, 16], [340, -5]],
  trousers: [[36, 13], [101, -9], [145, -6], [255, 3], [375, 4]],
  shirt: [[65, 15], [160, 4], [235, 16], [330, 0]],
};
const sleeve: Profile = [[65, 14], [155, 10], [220, 9], [325, 5]];

function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

function intakeAt(profile: Profile, y: number) {
  if (y <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    const [end, b] = profile[i];
    if (y <= end) {
      const [start, a] = profile[i - 1];
      return a + (b - a) * ease((y - start) / (end - start));
    }
  }
  return profile[profile.length - 1][1];
}

// Inverse sampling keeps all masks, folds and fastenings together while the
// fabric is rendered in screen coordinates, so checks and stripes stay straight.
export function garmentFit(template: Pick<GarmentTemplate, "id" | "piece" | "builtin" | "silhouette">, gender: Gender) {
  const { piece, silhouette } = template;
  const id = silhouette?.sourceId ?? template.id;
  const widths = silhouette?.[gender];
  const fitted = gender === "women";
  if ((!template.builtin && !silhouette) || !Object.hasOwn(centers, id) || (!fitted && !widths?.some(Boolean))) return null;
  // Trousers have an extra point at the thigh between the hip and knee controls.
  const adjustments = piece === "trousers" && widths
    ? [widths[0], widths[1], widths[1] * 0.7 + widths[2] * 0.3, widths[2], widths[3]]
    : widths;
  const profile: Profile = profiles[piece].map(([height, base], index) =>
    [height, (fitted ? base : 0) - (adjustments?.[index] ?? 0)]
  );
  const center = centers[id];
  const hasSleeves = piece === "jacket" || piece === "shirt";
  const arm = piece === "shirt" ? 125 : id === "milano" ? 93 : 104;
  const inner = piece === "trousers" ? 16 : 44;

  return (normalizedY: number) => {
    const y = normalizedY * 400;
    const intake = intakeAt(profile, y);
    // Carry shoulder changes onto the sleeve, tapering off towards the cuff.
    const shoulder = (widths?.[0] ?? 0) * (1 - ease((y - 65) / 145));
    const armIntake = (hasSleeves && fitted ? intakeAt(sleeve, y) : 0) - shoulder;
    return (normalizedX: number) => {
      const x = normalizedX * 400 - center;
      const distance = Math.abs(x);
      // Leave the placket, neckline and fly in place. Blend out to the
      // sleeve separately so it falls straight past the shaped waist.
      const body = ease((distance - inner) / 46);
      const outer = hasSleeves ? ease((distance - arm + 28) / 45) : 0;
      const shift = intake * body * (1 - outer) + armIntake * outer;
      return normalizedX + Math.sign(x) * shift / 400;
    };
  };
}
