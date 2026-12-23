/** Custom Made — typed fabric catalogue (Orhanza swatches + Suit Studio procedural & CMS uploaded swatches), pricing, and URL/shortlist helpers. */
import manifest from "../public/custom-made/manifest.json";
import { isLining } from "./linings";
import { getTie } from "./ties";
import { buttonFinish, DEFAULT_DETAILS, DEFAULT_STYLES, getGarment, PIECE_ORDER, PIECE_TITLE, type GarmentTemplate, type Styles, type TailoringDetails } from "./garments";
import type { StudioFabricRecord } from "./suit-studio-server";

export type FabricKind = "photo" | "upload" | "solid" | "stripe" | "check" | "custom-colour";

export type Fabric = {
  slug: string;
  id?: string;
  name: string;
  category: string;
  hex: string;
  priceNpr: number;
  /** Empty string for procedural / solid-colour swatches (uses `thumb` SVG data URI instead). */
  image: string;
  thumb: string;
  kind?: FabricKind;
  repeat?: number;
  rotation?: number;
  builtin?: boolean;
  revision?: number;
};

export type PieceKey = "jacket" | "trousers" | "waistcoat" | "shirt";
export type Pieces = Record<PieceKey, boolean>;
export type PieceChoices = Record<PieceKey, { slug: string; details: TailoringDetails }>;
export type PieceFabrics = Record<PieceKey, Fabric>;
export type ChoiceParams = Partial<Record<"fabric" | `${PieceKey}Fabric` | `${PieceKey}Details`, string>>;

export function mapPieces<T>(fn: (piece: PieceKey) => T): Record<PieceKey, T> {
  return Object.fromEntries(PIECE_ORDER.map((k) => [k, fn(k)])) as Record<PieceKey, T>;
}
export type Gender = "men" | "women";

/* ── PRICES (NPR) ─────────────────────────────────────────────────────────────────────────────── */
export const FABRIC_PRICE_OVERRIDES: Record<string, number> = {};
export const PRICE_FACTOR = 0.5;
export const PIECE_PRICE: Record<PieceKey, number> = { jacket: 41000, trousers: 4500, waistcoat: 3750, shirt: 3500 };
export const DELIVERY_TEXT = "3–4 weeks delivery";

/** Generates an inline SVG swatch thumbnail data URI for procedural & custom solid-colour fabrics. */
export function proceduralSwatchDataUri(hex: string, kind: FabricKind = "solid"): string {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#344960";
  let overlay = `<line x1="0" y1="64" x2="64" y2="0" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>`;
  if (kind === "stripe") {
    overlay = `<pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${safeHex}"/><rect x="9" width="1" height="10" fill="rgba(210,220,231,0.42)"/></pattern><rect width="64" height="64" fill="url(#p)"/>`;
  } else if (kind === "check") {
    overlay = `<pattern id="c" width="17" height="17" patternUnits="userSpaceOnUse"><rect width="17" height="17" fill="${safeHex}"/><rect x="16" width="1" height="17" fill="rgba(199,186,160,0.42)"/><rect y="16" width="17" height="1" fill="rgba(199,186,160,0.42)"/></pattern><rect width="64" height="64" fill="url(#c)"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${safeHex}"/>${overlay}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const fabrics: Fabric[] = manifest.fabrics.map((f) => ({
  slug: f.slug,
  id: f.slug,
  name: f.name,
  category: f.category,
  hex: f.hex,
  image: f.image,
  thumb: f.thumb,
  kind: "photo" as const,
  builtin: true,
  priceNpr: Math.round((FABRIC_PRICE_OVERRIDES[f.slug] ?? f.priceNpr) * PRICE_FACTOR),
}));

/**
 * Suit Studio's 5 built-in procedural seed fabrics (`public/studio.js` -> `seedFabrics`).
 */
export const STUDIO_SEED_FABRICS: Fabric[] = [
  {
    slug: "studio-midnight-navy",
    id: "navy",
    name: "Midnight navy",
    category: "Studio Samples",
    hex: "#344960",
    priceNpr: 32000,
    image: "",
    thumb: proceduralSwatchDataUri("#344960", "solid"),
    kind: "solid",
    repeat: 28,
    rotation: 0,
    builtin: true,
  },
  {
    slug: "studio-warm-charcoal",
    id: "charcoal",
    name: "Warm charcoal",
    category: "Studio Samples",
    hex: "#62615e",
    priceNpr: 34000,
    image: "",
    thumb: proceduralSwatchDataUri("#62615e", "solid"),
    kind: "solid",
    repeat: 28,
    rotation: 0,
    builtin: true,
  },
  {
    slug: "studio-forest-wool",
    id: "forest",
    name: "Forest wool",
    category: "Studio Samples",
    hex: "#46594c",
    priceNpr: 36000,
    image: "",
    thumb: proceduralSwatchDataUri("#46594c", "solid"),
    kind: "solid",
    repeat: 28,
    rotation: 0,
    builtin: true,
  },
  {
    slug: "studio-navy-pinstripe",
    id: "pinstripe",
    name: "Navy pinstripe (procedural)",
    category: "Studio Samples",
    hex: "#334456",
    priceNpr: 39000,
    image: "",
    thumb: proceduralSwatchDataUri("#334456", "stripe"),
    kind: "stripe",
    repeat: 28,
    rotation: 0,
    builtin: true,
  },
  {
    slug: "studio-brown-windowpane",
    id: "windowpane",
    name: "Brown windowpane",
    category: "Studio Samples",
    hex: "#746558",
    priceNpr: 41000,
    image: "",
    thumb: proceduralSwatchDataUri("#746558", "check"),
    kind: "check",
    repeat: 28,
    rotation: 0,
    builtin: true,
  },
];

export const WHITE_COTTON: Fabric = {
  slug: "white-cotton",
  id: "white-cotton",
  name: "White Cotton",
  category: "Shirting",
  hex: "#ffffff",
  priceNpr: fabrics.find((f) => f.slug === "sky-blue-cotton")!.priceNpr,
  image: "",
  thumb: proceduralSwatchDataUri("#ffffff"),
  kind: "solid",
  builtin: true,
};

export const ALL_BUILTIN_FABRICS: Fabric[] = [...fabrics, ...STUDIO_SEED_FABRICS, WHITE_COTTON];

export function makeCustomColourFabric(hex: string): Fabric {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : "#344960";
  return {
    slug: `custom-colour-${normalized.slice(1)}`,
    id: "custom-colour",
    name: `Custom solid (${normalized.toUpperCase()})`,
    category: "Custom Colour",
    hex: normalized,
    priceNpr: 35000,
    image: "",
    thumb: proceduralSwatchDataUri(normalized, "custom-colour"),
    kind: "custom-colour",
    repeat: 28,
    rotation: 0,
  };
}

export function recordToFabric(record: StudioFabricRecord): Fabric {
  return {
    slug: `saved-${record.id}`,
    id: record.id,
    name: record.name,
    category: record.category || "Saved Swatches",
    hex: record.hex || "#4a5568",
    priceNpr: record.priceNpr ?? 38000,
    image: record.imageUrl,
    thumb: record.imageUrl,
    kind: "upload",
    repeat: record.repeat || 28,
    rotation: record.rotation || 0,
    builtin: false,
    revision: record.revision,
  };
}

export const categories: string[] = Array.from(new Set(ALL_BUILTIN_FABRICS.map((f) => f.category)));
export const ui = manifest.ui;

export const getFabric = (slug: string, extra: Fabric[] = []): Fabric => {
  if (slug.startsWith("custom-colour-")) {
    return makeCustomColourFabric(`#${slug.slice("custom-colour-".length)}`);
  }
  return (
    extra.find((f) => f.slug === slug || f.id === slug) ??
    ALL_BUILTIN_FABRICS.find((f) => f.slug === slug || f.id === slug) ??
    fabrics[0]
  );
};

export const parseGender = (s?: string | null): Gender => (s === "women" ? "women" : "men");
export const genderLabel = (g: Gender) => (g === "women" ? "Women" : "Men");

/** "Rs. 64,000" — en-US grouping so server and client render identically. */
export const formatNpr = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;

export function lineItems(pieces: Pieces, styles: Styles = DEFAULT_STYLES, extraGarments: GarmentTemplate[] = []) {
  const items: { key: PieceKey; label: string; detail: string; price: number }[] = [];
  PIECE_ORDER.forEach((k) => {
    if (!pieces[k]) return;
    const g = getGarment(k, styles[k], extraGarments);
    items.push({
      key: k,
      label: `${PIECE_TITLE[k]} — ${g.name}`,
      detail: g.detail,
      price: PIECE_PRICE[k],
    });
  });
  return items;
}

export const totalNpr = (pieces: Pieces) =>
  PIECE_ORDER.reduce((total, piece) => total + (pieces[piece] ? PIECE_PRICE[piece] : 0), 0);

export const piecesList = (p: Pieces) => PIECE_ORDER.filter((piece) => p[piece]).join(",");

export const parsePieces = (s?: string | null): Pieces => {
  if (s === "none") return mapPieces(() => false);
  if (!s) return { jacket: true, trousers: true, waistcoat: false, shirt: false };
  const l = s.split(",");
  const parsed = { jacket: l.includes("jacket"), trousers: l.includes("trousers"), waistcoat: l.includes("waistcoat"), shirt: l.includes("shirt") };
  return PIECE_ORDER.some((piece) => parsed[piece]) ? parsed : { jacket: true, trousers: true, waistcoat: false, shirt: false };
};

function fabricSlug(value?: string) {
  if (typeof value !== "string") return fabrics[0].slug;
  // Uploaded swatches are resolved when the owner's catalogue has loaded.
  return /^saved-[a-f0-9-]{36}$/.test(value) ? value : getFabric(value).slug;
}

export function parseChoices(params: ChoiceParams): PieceChoices {
  return mapPieces((piece) => {
    const raw = params[`${piece}Details`];
    const [button, lapel, repeat, angle, lining, tie] = typeof raw === "string" ? raw.split(",") : [];
    return {
      slug: fabricSlug(params[`${piece}Fabric`] ?? params.fabric),
      details: {
        buttonFinish: buttonFinish(button).id,
        contrastLapel: lapel === "1",
        repeatValue: Number(repeat) >= 8 && Number(repeat) <= 100 ? Number(repeat) : DEFAULT_DETAILS.repeatValue,
        patternAngle: Number(angle) >= -45 && Number(angle) <= 180 ? Number(angle) : DEFAULT_DETAILS.patternAngle,
        ...(isLining(lining) && { lining }),
        ...(getTie(tie) && { tie }),
      },
    };
  });
}

const detailCode = (d: TailoringDetails) =>
  [d.buttonFinish, Number(d.contrastLapel), d.repeatValue, d.patternAngle, ...(d.lining || d.tie ? [d.lining ?? ""] : []), ...(d.tie ? [d.tie] : [])].join(",");

/** Keep single-cloth links and saved keys compatible. Only included pieces affect the order. */
export function commissionLinks(choices: PieceChoices, pieces: Pieces, gender: Gender, styles: Styles) {
  const selected = PIECE_ORDER.filter((k) => pieces[k]);
  const slug = choices[selected[0] ?? "jacket"].slug;
  const extras = new URLSearchParams();
  for (const k of selected) {
    const choice = choices[k];
    if (styles[k] !== DEFAULT_STYLES[k]) extras.set(k, styles[k]);
    if (choice.slug !== slug) extras.set(`${k}Fabric`, choice.slug);
    if (detailCode(choice.details) !== detailCode(DEFAULT_DETAILS)) extras.set(`${k}Details`, detailCode(choice.details));
  }
  const query = `fabric=${encodeURIComponent(slug)}&pieces=${piecesList(pieces) || "none"}${gender === "women" ? "&gender=women" : ""}`;
  const key = `custom:${slug}:${selected.join("+")}${gender === "women" ? ":women" : ""}`;
  return {
    query: extras.size ? `${query}&${extras}` : query,
    key: extras.size ? `${key}?${extras}` : key,
  };
}

export function parseSavedKey(key: string) {
  const [base, extra] = key.split("?");
  const [tag, slug, pcs, g] = base.split(":");
  if (tag !== "custom" || !slug) return null;
  const pieces = parsePieces(pcs?.replaceAll("+", ","));
  const params = Object.fromEntries(new URLSearchParams(extra));
  const choices = parseChoices({ ...params, fabric: slug });
  const styles = mapPieces((k) => params[k] || DEFAULT_STYLES[k]);
  const { query } = commissionLinks(choices, pieces, parseGender(g), styles);
  return { pieces, choices, query };
}
