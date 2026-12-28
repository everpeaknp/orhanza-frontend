/** Where the fronts of each jacket photo end, and how they move when the jacket hangs open. */
import type { GarmentTemplate } from "./garments";

/** Traced in pixels of the original photograph, as [y, x] pairs from collar to hem. */
type Trace = [y: number, x: number][];

export type Opening = {
  w: number;
  h: number;
  /** Visible front edges; they meet where the jacket is buttoned. */
  left: Trace;
  right: Trace;
  /** Sleeve seam, then side of the body. */
  leftSide: Trace;
  rightSide: Trace;
  /** Lining's upper edge under the collar: [x, y] at the left, middle and right. */
  neck: [number, number][];
  /** Centre-back seam and the back hem. */
  fold: number;
  hem: number;
  /** Closed-front details that move when open: cover with cloth from `dy` below, or re-sew elsewhere. */
  cover: { x: number; y: number; rx: number; ry: number; dy: number }[];
  sew: { x: number; y: number; r: number; at: number[] } | null;
  /** How much of each front stays visible once it swings away from the viewer. */
  show: [left: number, right: number];
  /** Height at which the closed fronts meet. */
  meet: number;
};

const OPENINGS: Record<string, Opening> = {
  havana: {
    w: 1018, h: 1269,
    left: [[112, 361], [150, 361], [190, 364], [240, 372], [300, 382], [370, 397], [450, 417], [530, 438], [600, 456], [640, 449], [690, 441], [760, 443], [830, 452], [890, 459], [950, 451], [1000, 442], [1050, 429], [1085, 416], [1108, 404], [1125, 388], [1138, 368], [1146, 345], [1152, 310]],
    right: [[112, 560], [150, 560], [190, 556], [240, 549], [300, 538], [370, 524], [450, 505], [530, 483], [600, 460], [640, 451], [690, 444], [760, 446], [830, 454], [890, 461], [950, 468], [1000, 475], [1050, 488], [1085, 501], [1108, 513], [1125, 529], [1138, 550], [1146, 572], [1152, 610]],
    leftSide: [[205, 165], [300, 183], [400, 203], [490, 212], [600, 236], [700, 244], [790, 237], [880, 230], [1000, 222], [1140, 213]],
    rightSide: [[205, 755], [300, 737], [400, 717], [490, 708], [600, 684], [700, 676], [790, 682], [880, 690], [1000, 698], [1140, 707]],
    neck: [[361, 113], [460, 102], [561, 115]],
    fold: 460, hem: 1108,
    cover: [{ x: 466, y: 693, rx: 18, ry: 18, dy: 52 }],
    sew: { x: 464.5, y: 693, r: 14, at: [693] },
    show: [0.56, 0.56], meet: 620,
  },
  milano: {
    w: 1152, h: 1297,
    left: [[112, 426], [150, 425], [190, 429], [240, 438], [300, 455], [370, 477], [440, 500], [505, 523], [540, 514], [600, 498], [680, 469], [740, 450], [790, 437], [850, 427], [900, 423], [1000, 422], [1170, 422]],
    right: [[112, 626], [150, 628], [190, 625], [240, 615], [300, 600], [370, 578], [440, 553], [505, 527], [540, 517], [600, 501], [680, 472], [740, 453], [790, 440], [850, 430], [900, 426], [1000, 425], [1170, 425]],
    leftSide: [[212, 231], [300, 247], [400, 266], [500, 278], [600, 294], [700, 300], [790, 299], [890, 293], [1000, 288], [1150, 279]],
    rightSide: [[212, 822], [300, 805], [400, 786], [500, 774], [600, 758], [700, 752], [790, 752], [890, 759], [1000, 764], [1150, 773]],
    neck: [[426, 122], [526, 114], [627, 124]],
    fold: 526, hem: 1150,
    cover: [], sew: null,
    show: [0.68, 0.45], meet: 510,
  },
  roma: {
    w: 946, h: 1209,
    left: [[76, 343], [110, 342], [150, 345], [200, 353], [260, 365], [330, 382], [400, 401], [470, 421], [538, 440], [570, 431], [610, 424], [660, 423], [710, 429], [760, 435], [815, 440], [870, 434], [930, 424], [990, 411], [1040, 399], [1073, 387], [1090, 370], [1102, 350], [1110, 325], [1116, 290]],
    right: [[76, 542], [110, 543], [150, 541], [200, 534], [260, 522], [330, 505], [400, 486], [470, 465], [538, 443], [570, 434], [610, 427], [660, 426], [710, 432], [760, 438], [815, 443], [870, 449], [930, 459], [990, 473], [1040, 486], [1073, 498], [1090, 515], [1102, 536], [1110, 560], [1116, 595]],
    leftSide: [[170, 147], [260, 164], [360, 185], [450, 194], [560, 219], [660, 227], [755, 219], [870, 211], [1000, 203], [1100, 196]],
    rightSide: [[170, 738], [260, 721], [360, 700], [450, 691], [560, 666], [660, 658], [755, 665], [870, 673], [1000, 681], [1100, 689]],
    neck: [[343, 77], [442, 66], [543, 79]],
    fold: 442, hem: 1073,
    cover: [{ x: 451, y: 609, rx: 17, ry: 18, dy: 50 }, { x: 427, y: 767, rx: 18, ry: 19, dy: 48 }],
    sew: { x: 451, y: 609, r: 14.5, at: [609, 767] },
    show: [0.56, 0.56], meet: 540,
  },
};

/** Studio copies of a built-in jacket keep its photograph, so they share its opening. */
export function openingFor(template: Pick<GarmentTemplate, "id" | "silhouette">): Opening | null {
  const id = template.silhouette?.sourceId ?? template.id;
  return Object.hasOwn(OPENINGS, id) ? OPENINGS[id] : null;
}

const ease = (t: number) => {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
};

function read(trace: Trace, y: number) {
  if (y <= trace[0][0]) return trace[0][1];
  for (let i = 1; i < trace.length; i++) {
    const [y1, x1] = trace[i];
    if (y <= y1) {
      const [y0, x0] = trace[i - 1];
      return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
    }
  }
  return trace[trace.length - 1][1];
}

/**
 * SVG paths, in pixels of the photo, for the parts of a closed jacket where its lining shows: the neck above the button and
 * the gap below it. Cutting them out leaves only the fronts, for wearing over other garments.
 */
export function liningGaps(o: Opening): { neck: string; vent: string | null } {
  const ys = o.left.map(([y]) => y);
  const gap = (y: number) => read(o.right, y) - read(o.left, y);
  const outline = (rows: number[], start: string, end = "") => {
    // Go slightly past the traced edge to take the lining's dark rim too, narrowing to nothing where the fronts meet.
    const pad = (y: number) => Math.min(3, Math.max(0, gap(y) - 2) / 6);
    const down = rows.map((y) => `L${(read(o.left, y) - pad(y)).toFixed(1)} ${y}`);
    const up = rows.map((y) => `L${(read(o.right, y) + pad(y)).toFixed(1)} ${y}`).reverse();
    return `${start} ${[...down, end, ...up].join(" ")}Z`;
  };
  const point = (y: number) => `${(read(o.left, y) + gap(y) / 2).toFixed(1)} ${y}`;

  const closed = ys.findIndex((y) => y > o.meet);
  const parts = ys.findIndex((y) => y > o.meet && gap(y) > 4);
  return {
    neck: outline(ys.slice(0, closed), `M${o.right[0][1]} 0 L${o.left[0][1]} 0`, `L${point(ys[closed])}`),
    vent: parts < 0 ? null : outline(ys.slice(parts - 1), `M${point(ys[parts - 1])}`),
  };
}

/** All results are fractions of the photo, so they apply at any render size. */
export function openGarment(o: Opening, open: boolean) {
  const collar = o.left[0][0];
  const shoulder = o.leftSide[0][0];
  // Stay a hair inside the photographed edge, clear of its outline.
  const trim = 1.5;

  const row = (y: number) => {
    const left = read(o.left, y) - trim;
    const right = read(o.right, y) + trim;
    const sideL = read(o.leftSide, y);
    const sideR = read(o.rightSide, y);
    const swing = open ? ease((y - collar) / (o.meet - collar)) : 0;
    // The sides and sleeves fall outwards a little as the fronts part.
    const flare = open ? 0.045 * o.w * ease((y - shoulder) / (o.hem - shoulder)) : 0;
    const showL = 1 - (1 - o.show[0]) * swing;
    const showR = 1 - (1 - o.show[1]) * swing;
    return {
      left, right, sideL, sideR, flare, showL, showR,
      openL: sideL - flare + (left - sideL) * showL,
      openR: sideR + flare - (sideR - right) * showR,
    };
  };

  const [[x0, y0], [x1, y1], [x2, y2]] = o.neck;

  return {
    fold: o.fold / o.w,
    hem: o.hem / o.h,
    /** Upper edge of the lining at x. */
    neck(u: number) {
      const x = u * o.w;
      const t = x < x1 ? (x1 - x) / (x1 - x0) : (x - x1) / (x2 - x1);
      return (y1 + ((x < x1 ? y0 : y2) - y1) * t * t) / o.h;
    },
    /** Edges of the lining in this row; equal where the fronts are closed. */
    edges(v: number): [number, number] {
      const y = v * o.h;
      const r = row(y);
      if (open) return [r.openL / o.w, r.openR / o.w];
      const gap = r.right - r.left > 2 * trim + 3.5;
      return gap ? [(r.left + trim) / o.w, (r.right - trim) / o.w] : [0, 0];
    },
    /** For a point on the open jacket, the point of the photograph shown there. */
    sourceAt(v: number) {
      const y = v * o.h;
      const r = row(y);
      return (u: number): [number, number] => {
        const x = u * o.w;
        const sewn = o.sew;
        if (sewn) {
          for (const by of sewn.at) {
            const dx = x - (row(by).openL - 17), dy = y - by;
            if (dx * dx + dy * dy < sewn.r * sewn.r) return [(sewn.x + dx) / o.w, (sewn.y + dy) / o.h];
          }
        }
        let sx = x;
        // Below the back hem there is nothing behind the fronts.
        const clamp = y < o.hem;
        if (x < r.sideL - r.flare) sx = x + r.flare;
        else if (x > r.sideR + r.flare) sx = x - r.flare;
        else if (x <= (r.openL + r.openR) / 2) {
          sx = r.sideL + (x - r.sideL + r.flare) / r.showL;
          if (clamp) sx = Math.min(r.left, sx);
          else if (sx > (r.left + r.right) / 2) return [0, 0];
        }
        else {
          sx = r.sideR - (r.sideR + r.flare - x) / r.showR;
          if (clamp) sx = Math.max(r.right, sx);
          else if (sx < (r.left + r.right) / 2) return [0, 0];
        }
        // Under the collar nothing moves; keep the inside of the collar as photographed.
        if (y <= collar) sx = x;
        let sy = y;
        for (const c of o.cover) {
          if (((sx - c.x) / c.rx) ** 2 + ((y - c.y) / c.ry) ** 2 < 1) {
            sy = y + c.dy;
            const front = sx <= (r.left + r.right) / 2;
            sx = front ? Math.min(sx, read(o.left, sy) - trim) : Math.max(sx, read(o.right, sy) + trim);
          }
        }
        return [sx / o.w, sy / o.h];
      };
    },
  };
}
