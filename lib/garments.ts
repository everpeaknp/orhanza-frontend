/**
 * Suit Studio garment templates & region definitions for Custom Made.
 *
 * Combines:
 *  - Suit Studio's built-in `SAMPLE` template ("Classic patch-pocket jacket" on `/assets/jacket-original.jpg` with its 7 regions)
 *  - Dynamic user-created / edited templates saved via Store Owner CMS (`/api/designs`)
 *  - Built-in silhouettes across Jacket, Trousers, Waistcoat, and Shirt.
 */
import type { PieceKey } from "./custom-made";
import type { StudioDesignRecord } from "./suit-studio-server";

export type RegionKind = "fabric" | "lapel" | "button" | "exclude";

// The four width adjustments follow the landmarks for the source garment.
export type Widths = [number, number, number, number];
export type ProductSilhouette = {
  sourceId: string;
  men: Widths;
  women: Widths;
  listed: boolean;
};

export function newSilhouette(sourceId: string): ProductSilhouette {
  return { sourceId, men: [0, 0, 0, 0], women: [0, 0, 0, 0], listed: false };
}

export type Stroke = {
  points: [number, number][];
  width: number;
  erase: boolean;
};

export type GarmentRegion = {
  id: string;
  name: string;
  kind: RegionKind;
  rotation: number;
  points: [number, number][];
  strokes?: Stroke[];
};

export type GarmentTemplate = {
  id: string;
  piece: PieceKey;
  silhouette?: ProductSilhouette;
  /** Whether this template is a standalone custom design (vs an ensemble slot). */
  standalone?: boolean;
  name: string;
  detail: string;
  image: string;
  w: number;
  h: number;
  /** Default swatch panel width as a fraction of image width (Suit Studio repeat 28 => 28/800 = 0.035..0.62). */
  repeat: number;
  /** Optional luminance range [cutLo, cutHi] for dark studio garment cutouts on white backgrounds. */
  lumCut?: [number, number];
  /** Whether pure white backdrop pixels outside the garment silhouette should become transparent (for side-by-side ensemble view). */
  cutoutWhiteBg?: boolean;
  /** Explicit original-fabric brightness (30..250) calibrated in Suit Studio CMS. Auto-calibrated if omitted. */
  baseLuminance?: number;
  /** Keep very light pixels (>= 230..250 lum) unchanged inside marked fabric/lapel regions. */
  protectWhite?: boolean;
  /** Optional blur radius (px) on the luminance map to strip micro-weave from textured source photos before shading. */
  smoothShade?: number;
  /** SVG line-art silhouette path (viewBox "0 0 48 60") for quick style cards in the configurator panel. */
  silhouetteSvg: string;
  regions: GarmentRegion[];
  builtin?: boolean;
  /** True for the CC BY 2.0 Robert Sheie / Menswear Market sample photograph. */
  sampleAttribution?: boolean;
  revision?: number;
  updatedAt?: string;
  /** Optional cache-busting token for live unsaved CMS draft previews. */
  cacheKey?: string;
};

const FULL_FRAME: [number, number][] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

const normalized800 = (pts: [number, number][]): [number, number][] =>
  pts.map(([x, y]) => [x / 800, y / 800]);

const circle800 = (x: number, y: number, r: number): [number, number][] =>
  Array.from({ length: 18 }, (_, i) => [
    (x + Math.cos((i / 18) * Math.PI * 2) * r) / 800,
    (y + Math.sin((i / 18) * Math.PI * 2) * r) / 800,
  ]);

function buttonCircle(id: string, cx: number, cy: number, rNormW: number, aspect: number): GarmentRegion {
  const rx = rNormW;
  const ry = rNormW * aspect;
  const points: [number, number][] = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
  return { id, name: "Button", kind: "button", rotation: 0, points };
}

export const REGION_COLOURS: Record<RegionKind, string> = {
  fabric: "#319c72",
  lapel: "#c18e35",
  exclude: "#d26762",
  button: "#758bc1",
};

export const BUTTON_FINISHES = [
  { id: "original", name: "Original", hex: null },
  { id: "white", name: "White", hex: "#ffffff" },
  { id: "ivory", name: "Ivory", hex: "#d6c5a0" },
  { id: "horn", name: "Horn brown", hex: "#795038" },
  { id: "navy", name: "Navy", hex: "#182e59" },
  { id: "charcoal", name: "Charcoal", hex: "#293137" },
  { id: "black", name: "Black", hex: "#111111" },
] as const;

export type ButtonFinishId = (typeof BUTTON_FINISHES)[number]["id"] | `#${string}`;

export function buttonFinish(value = ""): { id: ButtonFinishId; name: string; hex: string | null } {
  if (/^#[0-9a-f]{6}$/i.test(value)) {
    const hex = value.toLowerCase() as `#${string}`;
    return { id: hex, name: hex.toUpperCase(), hex };
  }
  return BUTTON_FINISHES.find((b) => b.id === value) ?? BUTTON_FINISHES.find((b) => b.id === DEFAULT_DETAILS.buttonFinish)!;
}

export type TailoringDetails = {
  contrastLapel: boolean;
  buttonFinish: ButtonFinishId;
  /** Suit Studio Pattern size slider (8..100, default 28). Scales template repeat cleanly (repeatValue / 28). */
  repeatValue: number;
  /** Suit Studio Pattern angle slider (0..180 or -45..180, default 0). */
  patternAngle: number;
  /** Jacket lining id from `lib/linings`; unset until the customer picks one. */
  lining?: string;
  /** Tie worn with the shirt, as stored by `lib/ties`. */
  tie?: string;
};

export const DEFAULT_DETAILS: TailoringDetails = {
  contrastLapel: false,
  buttonFinish: "charcoal",
  repeatValue: 28,
  patternAngle: 0,
};

export const DEFAULT_CUSTOM_SVG =
  "M17 7 10 12 7 50 13 50 15 24 15 53 23 53 24 35 25 53 33 53 33 24 35 50 41 50 38 12 31 7 24 27Z";

/**
 * Exact built-in SAMPLE template ported from Suit Studio (`public/studio.js`).
 */
export const SUIT_STUDIO_SAMPLE: GarmentTemplate = {
  id: "sample",
  piece: "jacket",
  standalone: true,
  name: "Classic patch-pocket jacket",
  detail: "Suit Studio sample · single-breasted · notch lapel",
  image: "/assets/jacket-original.jpg",
  w: 1600,
  h: 1600,
  repeat: 0.35,
  cutoutWhiteBg: false,
  baseLuminance: 152,
  protectWhite: true,
  builtin: true,
  revision: 2,
  sampleAttribution: true,
  silhouetteSvg: DEFAULT_CUSTOM_SVG,
  regions: [
    {
      id: "body",
      name: "Jacket and sleeves",
      kind: "fabric",
      rotation: 0,
      points: normalized800([
        [344, 145], [337, 169], [316, 179], [234, 205], [217, 216], [211, 238],
        [197, 310], [191, 391], [188, 470], [191, 562], [195, 645], [196, 699],
        [215, 702], [241, 692], [273, 710], [310, 713], [349, 712], [374, 697],
        [389, 675], [397, 661], [412, 696], [431, 709], [449, 712], [494, 711],
        [533, 690], [552, 699], [586, 693], [587, 653], [591, 516], [589, 403],
        [580, 328], [568, 251], [559, 221], [550, 209], [465, 181], [440, 170],
        [434, 147],
      ]),
    },
    {
      id: "left-lapel",
      name: "Left lapel",
      kind: "lapel",
      rotation: -25,
      points: [
        [0.379, 0.264], [0.402, 0.249], [0.431, 0.228], [0.440, 0.275],
        [0.453, 0.330], [0.466, 0.385], [0.478, 0.435], [0.485, 0.465],
        [0.479, 0.466], [0.459, 0.422], [0.437, 0.378], [0.415, 0.335],
        [0.395, 0.296],
      ],
    },
    {
      id: "right-lapel",
      name: "Right lapel",
      kind: "lapel",
      rotation: 25,
      points: [
        [0.594, 0.264], [0.573, 0.248], [0.550, 0.228], [0.535, 0.278],
        [0.519, 0.330], [0.503, 0.385], [0.489, 0.440], [0.477, 0.490],
        [0.476, 0.518], [0.499, 0.495], [0.519, 0.448], [0.539, 0.400],
        [0.558, 0.352], [0.578, 0.305],
      ],
    },
    {
      id: "shirt",
      name: "Shirt and mannequin",
      kind: "exclude",
      rotation: 0,
      points: normalized800([
        [348, 125], [348, 152], [353, 207], [370, 269], [389, 347], [391, 370],
        [407, 318], [423, 233], [434, 168], [434, 125],
      ]),
    },
    {
      id: "lapel-pin",
      name: "Boutonniere pin",
      kind: "exclude",
      rotation: 0,
      points: Array.from({ length: 16 }, (_, i) => [
        0.572 + Math.cos((i / 16) * Math.PI * 2) * 0.0055,
        0.268 + Math.sin((i / 16) * Math.PI * 2) * 0.0055,
      ]),
    },
    {
      id: "left-gap",
      name: "Gap inside left sleeve",
      kind: "exclude",
      rotation: 0,
      points: normalized800([
        [241, 399], [257, 439], [249, 477], [245, 517], [239, 565], [237, 626],
        [232, 674], [229, 641], [228, 567], [231, 491], [234, 436],
      ]),
    },
    {
      id: "right-gap",
      name: "Gap inside right sleeve",
      kind: "exclude",
      rotation: 0,
      points: normalized800([
        [540, 380], [544, 400], [549, 441], [550, 500], [546, 549], [542, 584],
        [536, 539], [532, 509], [529, 470], [532, 427],
      ]),
    },
    {
      id: "front-button",
      name: "Front button",
      kind: "button",
      rotation: 0,
      points: circle800(394, 435, 8),
    },
  ],
};

const SHIRT_SVG = "M17 7 10 11 6 43 12 44 15 22 15 51Q24 57 33 51L33 22 36 44 42 43 38 11 31 7 24 12ZM17 7l3 9 4-4 4 4 3-9M24 12v41";

function shirtTemplate(
  id: string,
  name: string,
  baseLuminance: number,
  // Source pixels. Buttons seen from the side on the cuffs are narrower.
  buttons: [x: number, y: number, radiusX?: number, radiusY?: number][],
): GarmentTemplate {
  const w = 1122, h = 1402;
  return {
    id, name, w, h, baseLuminance,
    piece: "shirt",
    detail: `${name === "Button-down" ? "Button-down collar" : name} · long sleeves · single cuffs`,
    image: `/custom-made/options/shirt/${id}.webp`,
    repeat: 0.48,
    builtin: true,
    silhouetteSvg: SHIRT_SVG,
    regions: [
      { id: "body", name: "Shirt body, collar & sleeves", kind: "fabric", rotation: 0, points: FULL_FRAME },
      ...buttons.map(([x, y, rx = 10.5, ry = rx], i) =>
        buttonCircle(`btn-${i + 1}`, x / w, y / h, rx / w, (w / h) * (ry / rx))
      ),
    ],
  };
}

// Button faces measured in the 1152 × 1297 Milano photo, excluding the cast shadows.
function milanoButton(id: string, x: number, y: number) {
  return buttonCircle(id, x / 1152, y / 1297, 12 / 1152, 1152 / 1297);
}

export const GARMENTS: GarmentTemplate[] = [
  shirtTemplate("spread-collar", "Spread collar", 112, [
    [563, 194], [563, 301], [564, 450], [563, 604], [564, 759], [564, 915], [564, 1062], [564, 1209],
    [59, 1290, 7, 10], [1061, 1290, 7, 10],
  ]),
  shirtTemplate("button-down", "Button-down", 105, [
    [560, 193], [561, 307], [562, 456], [563, 608], [564, 763], [565, 916], [565, 1067],
    [495, 233, 9], [627, 234, 9], [104, 1275], [1008, 1273],
  ]),
  shirtTemplate("mandarin-collar", "Mandarin collar", 106, [
    [562, 164], [564, 267], [563, 412], [563, 564], [563, 715], [564, 863], [565, 1014], [564, 1159],
    [72, 1290, 8, 10], [1048, 1290, 7, 10],
  ]),
  /* ── JACKETS ─────────────────────────────────────────────────────────────────────────── */
  {
    id: "havana",
    piece: "jacket",
    name: "Havana",
    detail: "Single-breasted · 1 button · peak lapel",
    image: "/custom-made/options/jacket/Havana Jacket.png",
    w: 1018,
    h: 1269,
    repeat: 0.48,
    lumCut: [68, 115],
    cutoutWhiteBg: true,
    builtin: true,
    revision: 2,
    silhouetteSvg: "M17 7 10 12 7 50 13 50 15 24 15 53 23 53 24 33 25 53 33 53 33 24 35 50 41 50 38 12 31 7 24 27Z",
    regions: [
      { id: "body", name: "Jacket body & sleeves", kind: "fabric", rotation: 0, points: FULL_FRAME },
      {
        id: "left-lapel",
        name: "Left peak lapel",
        kind: "lapel",
        rotation: -20,
        points: [
          [0.204, 0.161], [0.289, 0.186], [0.356, 0.148], [0.360, 0.165],
          [0.367, 0.202], [0.377, 0.242], [0.391, 0.290], [0.411, 0.358],
          [0.430, 0.425], [0.447, 0.494], [0.442, 0.504], [0.401, 0.443],
          [0.340, 0.358], [0.280, 0.268], [0.233, 0.205],
        ],
      },
      {
        id: "right-lapel",
        name: "Right peak lapel",
        kind: "lapel",
        rotation: 20,
        points: [
          [0.703, 0.162], [0.620, 0.186], [0.547, 0.141], [0.542, 0.165],
          [0.535, 0.202], [0.527, 0.242], [0.515, 0.290], [0.499, 0.352],
          [0.477, 0.420], [0.454, 0.494], [0.437, 0.522], [0.468, 0.492],
          [0.510, 0.442], [0.554, 0.386], [0.602, 0.320], [0.646, 0.258],
          [0.683, 0.198],
        ],
      },
      buttonCircle("btn-1", 0.456, 0.546, 0.017, 1018 / 1269),
      {
        id: "inner-collar",
        name: "Inner lining",
        kind: "exclude",
        rotation: 0,
        points: [
          [0.358, 0.085], [0.361, 0.165], [0.368, 0.202], [0.378, 0.242],
          [0.392, 0.290], [0.412, 0.358], [0.431, 0.425], [0.448, 0.492],
          [0.476, 0.420], [0.498, 0.352], [0.514, 0.290], [0.526, 0.242],
          [0.534, 0.202], [0.541, 0.165], [0.548, 0.085],
        ],
      },
      {
        id: "bottom-lining",
        name: "Lower inner skirt",
        kind: "exclude",
        rotation: 0,
        points: [[0.439, 0.635], [0.448, 0.72], [0.408, 0.88], [0.494, 0.88], [0.455, 0.72]],
      },
    ],
  },
  {
    id: "milano",
    piece: "jacket",
    name: "Milano",
    detail: "Double-breasted · 6 buttons · peak lapel",
    image: "/custom-made/options/jacket/Milano Jacket.png",
    w: 1152,
    h: 1297,
    repeat: 0.48,
    lumCut: [92, 138],
    cutoutWhiteBg: true,
    builtin: true,
    revision: 3,
    silhouetteSvg: "M17 7 9 12 7 50 13 50 15 24 15 53 33 53 33 24 35 50 41 50 39 12 31 7 24 25ZM19 31h1M29 31h1M20 38h1M28 38h1",
    regions: [
      { id: "body", name: "Jacket body & sleeves", kind: "fabric", rotation: 0, points: FULL_FRAME },
      {
        id: "left-lapel",
        name: "Left peak lapel",
        kind: "lapel",
        rotation: -21,
        points: [
          [0.245, 0.193], [0.320, 0.212], [0.371, 0.136], [0.376, 0.168],
          [0.388, 0.218], [0.406, 0.278], [0.429, 0.342], [0.453, 0.405],
          [0.431, 0.453], [0.394, 0.415], [0.352, 0.358], [0.311, 0.300],
          [0.274, 0.244],
        ],
      },
      {
        id: "right-lapel",
        name: "Right peak lapel",
        kind: "lapel",
        rotation: 22,
        points: [
          [0.674, 0.194], [0.597, 0.212], [0.553, 0.136], [0.544, 0.165],
          [0.526, 0.218], [0.502, 0.285], [0.477, 0.350], [0.453, 0.405],
          [0.427, 0.460], [0.401, 0.516], [0.378, 0.568], [0.362, 0.610],
          [0.388, 0.578], [0.429, 0.532], [0.475, 0.480], [0.522, 0.424],
          [0.568, 0.367], [0.608, 0.313], [0.644, 0.256],
        ],
      },
      milanoButton("btn-l1", 368, 506.5),
      milanoButton("btn-r1", 685, 506.5),
      milanoButton("btn-l2", 405.5, 658.5),
      milanoButton("btn-r2", 646, 657),
      milanoButton("btn-l3", 449, 820),
      milanoButton("btn-r3", 607.5, 818.5),
      {
        id: "inner-collar",
        name: "Inner back lining",
        kind: "exclude",
        rotation: 0,
        points: [
          [0.371, 0.095], [0.384, 0.077], [0.415, 0.072], [0.460, 0.071],
          [0.505, 0.072], [0.537, 0.078], [0.552, 0.096], [0.554, 0.125],
          [0.552, 0.136], [0.543, 0.165], [0.525, 0.218], [0.501, 0.285],
          [0.476, 0.350], [0.458, 0.389], [0.456, 0.394], [0.449, 0.378],
          [0.435, 0.342], [0.4115, 0.278], [0.391, 0.218], [0.377, 0.168], [0.372, 0.136], [0.370, 0.115],
        ],
      },
    ],
  },
  {
    id: "roma",
    piece: "jacket",
    name: "Roma",
    detail: "Single-breasted · 2 buttons · peak lapel",
    image: "/custom-made/options/jacket/Roma Jacket.png",
    w: 946,
    h: 1209,
    repeat: 0.48,
    lumCut: [70, 118],
    cutoutWhiteBg: true,
    builtin: true,
    revision: 2,
    silhouetteSvg: "M17 7 10 12 7 50 13 50 15 24 15 53 22 53 24 38 26 53 33 53 33 24 35 50 41 50 38 12 31 7 24 29ZM24 32v1M24 39v1",
    regions: [
      { id: "body", name: "Jacket body & sleeves", kind: "fabric", rotation: 0, points: FULL_FRAME },
      {
        id: "left-lapel",
        name: "Left peak lapel",
        kind: "lapel",
        rotation: -20,
        points: [
          [0.197, 0.146], [0.287, 0.166], [0.365, 0.125], [0.369, 0.152],
          [0.379, 0.192], [0.391, 0.232], [0.404, 0.275], [0.419, 0.320],
          [0.436, 0.365], [0.452, 0.410], [0.466, 0.456], [0.458, 0.460],
          [0.406, 0.396], [0.348, 0.324], [0.290, 0.254], [0.236, 0.192],
        ],
      },
      {
        id: "right-lapel",
        name: "Right peak lapel",
        kind: "lapel",
        rotation: 20,
        points: [
          [0.731, 0.144], [0.648, 0.166], [0.570, 0.122], [0.564, 0.152],
          [0.554, 0.192], [0.543, 0.232], [0.530, 0.274], [0.515, 0.316],
          [0.499, 0.358], [0.483, 0.400], [0.468, 0.446], [0.460, 0.470],
          [0.504, 0.416], [0.562, 0.348], [0.621, 0.280], [0.680, 0.212],
        ],
      },
      buttonCircle("btn-1", 0.482, 0.501, 0.017, 946 / 1209),
      buttonCircle("btn-2", 0.456, 0.631, 0.017, 946 / 1209),
    ],
  },

  /* ── TROUSERS ────────────────────────────────────────────────────────────────────────── */
  {
    id: "side-adjuster",
    piece: "trousers",
    name: "Side adjuster",
    detail: "Flat front · clean waistband · side adjusters",
    image: "/custom-made/options/trousers/Navy Pure S110's Wool Trowser.png",
    w: 708,
    h: 1195,
    repeat: 0.62,
    lumCut: [58, 105],
    cutoutWhiteBg: true,
    builtin: true,
    silhouetteSvg: "M14 7h20l2 12-2 35h-7l-3-30-3 30h-7l-2-35ZM14 11h20",
    regions: [
      { id: "legs", name: "Trouser legs & waistband", kind: "fabric", rotation: 0, points: FULL_FRAME },
    ],
  },
  {
    id: "belt-loop",
    piece: "trousers",
    name: "Belt loop",
    detail: "Flat front · tailored belt loops · centre crease",
    image: "/custom-made/options/trousers/Dark Brown Pure Tropical Trowser.png",
    w: 838,
    h: 1224,
    repeat: 0.62,
    lumCut: [85, 130],
    cutoutWhiteBg: true,
    builtin: true,
    silhouetteSvg: "M14 7h20l2 12-2 35h-7l-3-30-3 30h-7l-2-35ZM14 11h20M18 7v4M24 7v4M30 7v4",
    regions: [
      { id: "legs", name: "Trouser legs & waistband", kind: "fabric", rotation: 0, points: FULL_FRAME },
    ],
  },
  {
    id: "pleated",
    piece: "trousers",
    name: "Pleated",
    detail: "Double forward pleat · extended button tab",
    image: "/custom-made/options/trousers/Dark Green Pure Wrinkle-free Wool Trowser.png",
    w: 693,
    h: 1221,
    repeat: 0.62,
    lumCut: [75, 120],
    cutoutWhiteBg: true,
    builtin: true,
    silhouetteSvg: "M14 7h20l2 12-2 35h-7l-3-30-3 30h-7l-2-35ZM14 11h20M19 11v12M29 11v12",
    regions: [
      { id: "legs", name: "Trouser legs & pleats", kind: "fabric", rotation: 0, points: FULL_FRAME },
      buttonCircle("tab-btn", 0.391, 0.078, 0.02, 693 / 1221),
    ],
  },

  /* ── WAISTCOATS ──────────────────────────────────────────────────────────────────────── */
  {
    id: "peak-four",
    piece: "waistcoat",
    name: "Peak lapel",
    detail: "Single-breasted · 4 buttons · peak lapel",
    image: "/custom-made/options/waistcoat/Black Pure Wrinkle-Free Wool Waist Coat.png",
    w: 1006,
    h: 1270,
    repeat: 0.50,
    lumCut: [72, 118],
    cutoutWhiteBg: true,
    builtin: true,
    revision: 2,
    silhouetteSvg: "M15 8 10 11l2 15-1 21 9 6 4-6 4 6 9-6-1-21 2-15-5-3-9 20Z",
    regions: [
      { id: "body", name: "Waistcoat body", kind: "fabric", rotation: 0, points: FULL_FRAME },
      {
        id: "left-lapel",
        name: "Left peak lapel",
        kind: "lapel",
        rotation: -19,
        points: [
          [0.236, 0.171], [0.293, 0.175], [0.351, 0.139], [0.356, 0.162],
          [0.366, 0.202], [0.379, 0.242], [0.395, 0.284], [0.413, 0.326],
          [0.434, 0.368], [0.457, 0.410], [0.476, 0.452], [0.471, 0.458],
          [0.430, 0.416], [0.381, 0.360], [0.328, 0.297], [0.275, 0.231],
        ],
      },
      {
        id: "right-lapel",
        name: "Right peak lapel",
        kind: "lapel",
        rotation: 19,
        points: [
          [0.730, 0.171], [0.672, 0.175], [0.612, 0.140], [0.607, 0.162],
          [0.597, 0.202], [0.584, 0.242], [0.570, 0.282], [0.552, 0.324],
          [0.531, 0.366], [0.508, 0.408], [0.489, 0.448], [0.476, 0.468],
          [0.525, 0.426], [0.579, 0.372], [0.633, 0.309], [0.686, 0.236],
        ],
      },
      buttonCircle("btn-1", 0.476, 0.488, 0.016, 1006 / 1270),
      buttonCircle("btn-2", 0.476, 0.566, 0.016, 1006 / 1270),
      buttonCircle("btn-3", 0.475, 0.643, 0.016, 1006 / 1270),
      buttonCircle("btn-4", 0.475, 0.721, 0.016, 1006 / 1270),
    ],
  },
  {
    id: "notch-three",
    piece: "waistcoat",
    name: "Notch lapel",
    detail: "Single-breasted · 3 buttons · notch lapel",
    image: "/custom-made/options/waistcoat/Navy Houndstooth Pure S130'S Wool Waist Coat.png",
    w: 979,
    h: 1257,
    repeat: 0.50,
    lumCut: [92, 136],
    cutoutWhiteBg: true,
    smoothShade: 3,
    builtin: true,
    revision: 2,
    silhouetteSvg: "M15 8 10 11l2 15-1 21 9 6 4-6 4 6 9-6-1-21 2-15-5-3-9 22Z",
    regions: [
      { id: "body", name: "Waistcoat body", kind: "fabric", rotation: 0, points: FULL_FRAME },
      {
        id: "left-lapel",
        name: "Left notch lapel",
        kind: "lapel",
        rotation: -18,
        points: [
          [0.197, 0.165], [0.236, 0.156], [0.303, 0.132], [0.306, 0.168],
          [0.314, 0.204], [0.325, 0.244], [0.338, 0.284], [0.353, 0.324],
          [0.371, 0.364], [0.391, 0.404], [0.413, 0.442], [0.433, 0.480],
          [0.427, 0.483], [0.386, 0.442], [0.332, 0.388], [0.275, 0.320],
          [0.230, 0.255], [0.204, 0.198],
        ],
      },
      {
        id: "right-lapel",
        name: "Right notch lapel",
        kind: "lapel",
        rotation: 18,
        points: [
          [0.668, 0.172], [0.631, 0.158], [0.564, 0.134], [0.557, 0.174],
          [0.549, 0.210], [0.538, 0.250], [0.525, 0.290], [0.510, 0.330],
          [0.492, 0.370], [0.471, 0.410], [0.450, 0.448], [0.433, 0.482],
          [0.441, 0.484], [0.486, 0.440], [0.541, 0.382], [0.595, 0.318],
          [0.637, 0.254], [0.660, 0.198],
        ],
      },
      buttonCircle("btn-1", 0.432, 0.536, 0.016, 979 / 1257),
      buttonCircle("btn-2", 0.435, 0.627, 0.016, 979 / 1257),
      buttonCircle("btn-3", 0.433, 0.707, 0.016, 979 / 1257),
    ],
  },
  {
    id: "double-breasted",
    piece: "waistcoat",
    name: "Double-breasted",
    detail: "Double-breasted · 6 buttons · clean V-neck",
    image: "/custom-made/options/waistcoat/Dark Blue Pure Wrinkle-Free Wool Waist Coat.png",
    w: 942,
    h: 1174,
    repeat: 0.50,
    lumCut: [72, 118],
    cutoutWhiteBg: true,
    builtin: true,
    silhouetteSvg: "M15 8 10 11l2 15-1 23h26l-1-23 2-15-5-3-9 21ZM19 34h1M28 34h1M19 41h1M28 41h1",
    regions: [
      { id: "body", name: "Waistcoat body", kind: "fabric", rotation: 0, points: FULL_FRAME },
      buttonCircle("btn-l1", 0.358, 0.602, 0.016, 942 / 1174),
      buttonCircle("btn-r1", 0.580, 0.601, 0.016, 942 / 1174),
      buttonCircle("btn-l2", 0.380, 0.718, 0.016, 942 / 1174),
      buttonCircle("btn-r2", 0.566, 0.717, 0.016, 942 / 1174),
      buttonCircle("btn-l3", 0.365, 0.845, 0.016, 942 / 1174),
      buttonCircle("btn-r3", 0.548, 0.837, 0.016, 942 / 1174),
    ],
  },
];

const PIECE_SVGS: Record<PieceKey, string> = {
  shirt: SHIRT_SVG,
  jacket: DEFAULT_CUSTOM_SVG,
  trousers: "M14 7h20l2 12-2 35h-7l-3-30-3 30h-7l-2-35ZM14 11h20",
  waistcoat: "M15 8 10 11l2 15-1 21 9 6 4-6 4 6 9-6-1-21 2-15-5-3-9 20Z",
};

/** Drafts and saved styles share the original product's masking and fabric settings. */
export function recordToGarmentTemplate(record: Omit<StudioDesignRecord, "updatedAt"> & { updatedAt?: string }): GarmentTemplate {
  const piece: PieceKey =
    record.piece === "trousers" || record.piece === "waistcoat" || record.piece === "jacket" || record.piece === "shirt"
      ? record.piece
      : "jacket";
  const standalone = !record.piece || record.piece === "custom";
  const source = GARMENTS.find(g => g.id === record.silhouette?.sourceId && g.piece === piece);
  return {
    id: record.id,
    piece,
    standalone,
    name: record.name,
    detail: record.detail || `${record.regions.length} marked region${record.regions.length === 1 ? "" : "s"} · custom template`,
    image: record.imageUrl,
    w: record.width,
    h: record.height,
    silhouette: source ? record.silhouette : undefined,
    repeat: source?.repeat ?? 0.35,
    cutoutWhiteBg: source?.cutoutWhiteBg ?? false,
    lumCut: source?.lumCut,
    smoothShade: source?.smoothShade,
    baseLuminance: record.baseLuminance,
    protectWhite: record.protectWhite,
    silhouetteSvg: source?.silhouetteSvg ?? PIECE_SVGS[piece],
    regions: record.regions,
    builtin: false,
    revision: record.revision,
    updatedAt: record.updatedAt,
  };
}

export type Styles = Record<PieceKey, string>;
export const PIECE_ORDER: PieceKey[] = ["jacket", "trousers", "waistcoat", "shirt"];
export const PIECE_TITLE: Record<PieceKey, string> = { jacket: "Jacket", trousers: "Trousers", waistcoat: "Waistcoat", shirt: "Shirt" };

export const garmentsFor = (piece: PieceKey, extra: GarmentTemplate[] = []) => [
  ...GARMENTS.filter((g) => g.piece === piece),
  ...extra.filter((g) => !g.standalone && g.piece === piece),
];

export const DEFAULT_STYLES: Styles = { jacket: "havana", trousers: "side-adjuster", waistcoat: "peak-four", shirt: "spread-collar" };

export const getGarment = (piece: PieceKey, id?: string | null, extra: GarmentTemplate[] = []): GarmentTemplate =>
  extra.find((g) => g.piece === piece && !g.standalone && g.id === id) ??
  GARMENTS.find((g) => g.piece === piece && g.id === id) ??
  GARMENTS.find((g) => g.piece === piece && g.id === DEFAULT_STYLES[piece])!;

export function parseStyles(sp: Partial<Styles>): Styles {
  const styles = { ...DEFAULT_STYLES };
  for (const piece of PIECE_ORDER) {
    const id = sp[piece];
    // Keep saved template IDs until the client has fetched the owner's catalogue.
    styles[piece] = typeof id === "string" && /^[a-f0-9-]{36}$/.test(id) ? id : getGarment(piece, id).id;
  }
  return styles;
}
