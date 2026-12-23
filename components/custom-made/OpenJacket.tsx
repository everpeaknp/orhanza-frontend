"use client";

/** Illustrated jacket laid open: chosen cloth outside and on the facings, chosen lining inside. */
import { useId } from "react";
import type { Fabric } from "@/lib/custom-made";
import { LINING_TILE, type Lining } from "@/lib/linings";
import type { TailoringDetails } from "@/lib/garments";

const SLEEVES = "M128 52C92 62 66 72 56 96 40 150 28 270 22 418L70 428C82 340 92 250 108 180ZM302 52C338 62 364 72 374 96 390 150 402 270 408 418L360 428C348 340 338 250 322 180Z";
const BODY = "M160 34Q215 16 270 34L330 62Q352 76 348 110L336 250 350 466Q290 486 215 478 140 486 80 466L94 250 82 110Q78 76 100 62Z";
/** Left front, turned outwards: cloth facing from the collar down to the rounded hem. */
const FACING = "M160 34L100 62Q78 76 82 110L94 250 80 466Q102 473 126 475 154 468 152 440 128 330 134 240 142 140 182 62Z";
const LINING_EDGE = "M182 62Q142 140 134 240 128 330 152 440 154 468 126 475";
const LAPEL = "M162 34L188 70Q158 116 143 184L98 122 118 116 102 90Z";

export function OpenJacket({ fabric, lining, details, className }: {
  fabric: Fabric;
  lining: Lining;
  details: TailoringDetails;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const cloth = `url(#${uid}c)`;
  const silk = `url(#${uid}l)`;
  const size = 120 * (details.repeatValue / 28);

  const front = (
    <g>
      <path d={FACING} fill={cloth} />
      <path d={FACING} fill={`url(#${uid}side)`} stroke="#000" strokeOpacity=".4" strokeWidth="1.5" />
      <path d={LINING_EDGE} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="7" />
      <path d={LINING_EDGE} fill="none" stroke={lining.accent} strokeWidth="2.5" />
      <path d={LAPEL} fill="#000" opacity=".35" transform="translate(-2 4)" />
      <path d={LAPEL} fill={details.contrastLapel ? "#17171a" : cloth} />
      <path d={LAPEL} fill="none" stroke="#000" strokeOpacity=".35" />
    </g>
  );

  return (
    <svg viewBox="0 0 430 500" role="img" aria-label={`Open jacket in ${fabric.name} with ${lining.name} lining`} className={className}>
      <defs>
        <pattern id={`${uid}c`} patternUnits="userSpaceOnUse" width={size} height={size} patternTransform={`rotate(${details.patternAngle})`}>
          <rect width={size} height={size} fill={fabric.hex} />
          <image href={fabric.image || fabric.thumb} width={size} height={size} preserveAspectRatio="xMidYMid slice" />
        </pattern>
        <pattern id={`${uid}l`} patternUnits="userSpaceOnUse" width={LINING_TILE} height={LINING_TILE} patternTransform="scale(.72)">
          <g dangerouslySetInnerHTML={{ __html: lining.tile }} />
        </pattern>
        {/* Satin sheen and soft folds over the lining. */}
        <linearGradient id={`${uid}sheen`} x1="0" x2="1" y1="0" y2="0">
          {([[0, "#000", 0.5], [0.18, "#000", 0.05], [0.3, "#fff", 0.16], [0.42, "#000", 0.12], [0.5, "#000", 0.38], [0.58, "#000", 0.08], [0.72, "#fff", 0.14], [0.84, "#000", 0.06], [1, "#000", 0.5]] as const).map(([offset, colour, opacity]) => (
            <stop key={offset} offset={offset} stopColor={colour} stopOpacity={opacity} />
          ))}
        </linearGradient>
        <linearGradient id={`${uid}drop`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".45" />
          <stop offset=".2" stopColor="#000" stopOpacity="0" />
          <stop offset=".8" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".35" />
        </linearGradient>
        <linearGradient id={`${uid}side`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity=".35" />
          <stop offset=".4" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#000" stopOpacity=".12" />
        </linearGradient>
      </defs>

      <ellipse cx="215" cy="482" rx="170" ry="10" fill="#000" opacity=".08" />
      <path d={SLEEVES} fill={cloth} />
      <path d={SLEEVES} fill="#000" opacity=".22" />

      <path d={BODY} fill={silk} />
      <path d={BODY} fill={`url(#${uid}sheen)`} />
      <path d={BODY} fill={`url(#${uid}drop)`} />
      {/* Centre-back pleat, side seams and armholes. */}
      <path d="M215 70Q211 270 215 476" fill="none" stroke="#000" strokeOpacity=".3" strokeWidth="2" />
      <path d="M148 70Q122 110 96 122M282 70Q308 110 334 122M118 170Q126 320 112 466M312 170Q304 320 318 466" fill="none" stroke="#000" strokeOpacity=".25" />

      {/* Inside pockets, piped in the lining's accent colour. */}
      {[[118, 196], [262, 196], [266, 330]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="50" height="7" rx="1.5" fill="#000" opacity=".5" />
          <rect x={x} y={y} width="50" height="7" rx="1.5" fill="none" stroke={lining.accent} strokeWidth="1.6" />
        </g>
      ))}

      {front}
      <g transform="translate(430 0) scale(-1 1)">{front}</g>

      {/* Back collar and maker's label. */}
      <path d="M160 34Q215 16 270 34L248 68Q215 56 182 68Z" fill={cloth} />
      <path d="M160 34Q215 16 270 34L248 68Q215 56 182 68Z" fill="#000" opacity=".25" />
      <rect x="189" y="80" width="52" height="18" fill="#f1ece0" />
      <text x="215" y="92" textAnchor="middle" fontSize="7.5" letterSpacing="1.6" fill="#1b1b1d">ORHANZA</text>
      <path d={BODY} fill="none" stroke="#000" strokeOpacity=".2" />
    </svg>
  );
}
